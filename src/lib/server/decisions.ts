import { z } from 'zod'
import { publicQuestions, type Paper } from '../design'
import type { Decision, DecisionKind, Mark } from '../exam'
import type { Context, Data } from './lesson'
import { attempt, type Attempt } from './attempt'
import { rows, change, type DB } from './db'
import { requireThat } from './access'
import { ordered, selectOrder } from './order'

type Entry = {
  round_no: number
  kind: DecisionKind
  at_ms: string
  reason: string
  display_name: string
  previous_attempt: string | null
}
async function events(c: DB, enrollment: string, lock: boolean) {
  return rows<Entry>(
    c,
    `SELECT d.round_no,d.kind,d.at_ms,d.reason,m.display_name,d.previous_attempt
 FROM quiz_decision d JOIN school_member m ON m.id=d.actor_id AND m.school_id=d.school_id
 WHERE d.enrollment_id=? ORDER BY d.id` + (lock ? ' FOR UPDATE' : ''),
    [enrollment],
  )
}
export function current(entries: Pick<Entry, 'kind'>[]) {
  const canRetake =
    entries.findLast((e) => ['grant', 'cancel', 'retake'].includes(e.kind))?.kind === 'grant'
  const incident =
    entries.findLast((e) => ['incident', 'resolve', 'grant', 'retake'].includes(e.kind))?.kind ===
    'incident'
  return { canRetake, incident }
}
export async function decisionView(ctx: Context, row: Attempt, paper: Paper, locked: boolean) {
  const entries = await events(ctx.c, row.enrollment_id, locked)
  const decisions = entries.map((e): Decision => {
    const event: Decision = { round: e.round_no, kind: e.kind, time: Number(e.at_ms) }
    if (ctx.teacher || e.kind === 'incident') event.reason = e.reason
    if (ctx.teacher) event.actor = e.display_name
    if (e.previous_attempt) {
      const past: Attempt = JSON.parse(e.previous_attempt)
      const marks: Mark[] = JSON.parse(past.grading!).marks
      event.previous = {
        total: marks.reduce((n, m) => n + m.points, 0),
        closed: Number(past.closed_ms),
        questions: publicQuestions(ordered(paper, past.question_order)),
        answers: JSON.parse(past.responses),
        marks,
      }
    }
    return event
  })
  return { ...current(entries), canDecide: ctx.teacher && !!ctx.grant.can_confirm, decisions }
}
// Each write already holds the run lock. Keep one monotonic revision across rounds
// so a delayed save from an older tab cannot be accepted in a new round.
export async function decide(ctx: Context, id: string, kind: DecisionKind, d: Data) {
  const { a, c, teacher, grant, run, s, design } = ctx
  const paper = design.paper,
    p = s.people[id]
  requireThat(paper && p?.quiz)
  if (teacher)
    requireThat(d.student === id && grant.can_confirm && ['grant', 'resolve', 'cancel'].includes(kind))
  else requireThat(kind === 'incident' || kind === 'retake')
  const row = await attempt(c, run, id, true)
  requireThat(row && row.revision === d.revision, 409, 'สถานะการสอบเปลี่ยนแล้ว กรุณาตรวจอีกครั้ง')
  const { canRetake, incident } = current(await events(c, row.enrollment_id, true))
  const round = p.quiz.round ?? 1
  const now = Date.now()
  const reason = kind === 'retake' ? '' : z.string().trim().min(1).max(1000).parse(d.reason)
  if (kind === 'incident') requireThat(!incident && !canRetake, 409, 'มีเรื่องรอพิจารณาหรือได้รับสิทธิ์แล้ว')
  if (kind === 'resolve') requireThat(incident, 409, 'ไม่มีเรื่องรอพิจารณา')
  if (kind === 'grant') requireThat(row.released_ms && !canRetake, 409, 'ต้องเปิดผลก่อนและไม่มีสิทธิ์ค้าง')
  if (kind === 'cancel' || kind === 'retake')
    requireThat(row.released_ms && canRetake, 409, 'ไม่มีสิทธิ์สอบซ่อมค้างอยู่')
  await change(
    c,
    `INSERT INTO quiz_decision(school_id,enrollment_id,actor_id,round_no,kind,reason,at_ms,previous_attempt)
 VALUES (?,?,?,?,?,?,?,?)`,
    [
      a.school_id,
      row.enrollment_id,
      a.id,
      round,
      kind,
      reason,
      now,
      kind === 'retake' ? JSON.stringify(row) : null,
    ],
  )
  if (kind === 'retake') {
    const order = selectOrder(paper),
      end = now + paper.minutes * 60000
    await change(
      c,
      `UPDATE quiz_attempt SET started_ms=?,ends_ms=?,closed_ms=NULL,revision=revision+1,
 responses=?,grading=NULL,released_ms=NULL,question_order=? WHERE enrollment_id=?`,
      [now, end, JSON.stringify(order.map(() => null)), JSON.stringify(order), row.enrollment_id],
    )
    p.quiz = { round: round + 1, end, answer: '' }
  } else
    await change(c, 'UPDATE quiz_attempt SET revision=revision+1 WHERE enrollment_id=?', [
      row.enrollment_id,
    ])
}
