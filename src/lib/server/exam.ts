import { decisionView } from './decisions'
import { ordered, selectOrder } from './order'
import { z } from 'zod'
import { publicQuestions, type Paper } from '../design'
import type { Answer, Exam } from '../exam'
import { change } from './db'
import { requireThat } from './access'
import { attempt, close, type Grading } from './attempt'
import type { Context, Data } from './lesson'
export async function examView(ctx: Context, id: string, paper: Paper, locked: boolean): Promise<Exam> {
  const { c, run, teacher, s } = ctx
  const view: Exam = {
    minutes: paper.minutes,
    count: paper.draw ?? paper.questions.length,
    maximum: paper.questions
      .slice(0, paper.draw ?? paper.questions.length)
      .reduce((n, q) => n + q.points, 0),
    status: 'ready',
    now: Date.now(),
  }
  if (!s.people[id]?.quiz) return view
  const row = await attempt(c, run, id, locked)
  requireThat(row, 409)
  Object.assign(view, await decisionView(ctx, row, paper, locked))
  view.round = s.people[id].quiz?.round ?? 1
  paper = ordered(paper, row.question_order)
  view.end = Number(row.ends_ms)
  view.revision = row.revision
  view.status = 'active'
  if (teacher && !row.closed_ms) return view
  view.questions = publicQuestions(paper)
  view.answers = JSON.parse(row.responses)
  if (!row.closed_ms) return view
  view.expired = Number(row.closed_ms) === view.end
  const grading: Grading = JSON.parse(row.grading!)
  view.status = row.released_ms ? 'released' : grading.marks.includes(null) ? 'pending' : 'graded'
  if (teacher || row.released_ms) {
    view.marks = grading.marks
    view.keys = paper.questions.map((q) => (q.kind === 'short' ? null : q.key))
    if (view.status !== 'pending') view.total = grading.marks.reduce((n, m) => n + m!.points, 0)
  }
  if (teacher) view.rubrics = paper.questions.map((q) => (q.kind === 'short' ? q.rubric : null))
  return view
}
export async function examAction(ctx: Context, id: string, action: string, d: Data) {
  const { a, c, design, run, s, teacher } = ctx
  const p = s.people[id]
  let paper = design.paper
  requireThat(p && paper && design.quiz)
  const row = await attempt(c, run, id, true)
  const now = Date.now()
  if (action === 'start') {
    requireThat(!p.quiz?.done, 409)
    if (row) {
      requireThat(!row.closed_ms && now < Number(row.ends_ms), 409)
      return
    }
    const order = selectOrder(paper)
    const end = now + 60000 * paper.minutes
    await change(
      c,
      `INSERT INTO quiz_attempt(enrollment_id,school_id,started_ms,ends_ms,responses,question_order)
  SELECT id,school_id,?,?,?,? FROM run_enrollment WHERE run_id=? AND member_id=? AND school_id=?`,
      [now, end, JSON.stringify(order.map(() => null)), JSON.stringify(order), run, id, a.school_id],
    )
    p.quiz = { end, answer: '' }
    return
  }
  requireThat(row && p.quiz, 409, 'ยังไม่ได้เริ่มสอบ')
  requireThat(row.revision === d.revision, 409, 'มีการบันทึกจากหน้าต่างอื่น โปรดตรวจคำตอบล่าสุด')
  if (action === 'finish' && !teacher) {
    requireThat(!row.closed_ms, 409)
    return close(c, p, paper, row, now)
  }
  paper = ordered(paper, row.question_order)
  if (!teacher) {
    requireThat(!row.closed_ms, 409, 'ส่งข้อสอบแล้ว')

    requireThat(action === 'answer' && now < Number(row.ends_ms), 409, 'หมดเวลาสอบแล้ว')
    const index = z
      .number()
      .int()
      .min(0)
      .max(paper.questions.length - 1)
      .parse(d.index)
    const q = paper.questions[index]
    const answers: Answer[] = JSON.parse(row.responses)
    answers[index] = (
      q.kind === 'boolean'
        ? z.boolean()
        : q.kind === 'short'
          ? z.string().trim().min(1).max(3000)
          : z
              .number()
              .int()
              .min(0)
              .max(q.options.length - 1)
    ).parse(d.answer)
    await change(c, 'UPDATE quiz_attempt SET responses=?,revision=revision+1 WHERE enrollment_id=?', [
      JSON.stringify(answers),
      row.enrollment_id,
    ])
    return
  }
  requireThat(row.closed_ms && !row.released_ms, 409, 'ตรวจสถานะการส่งและการเปิดผล')
  const grade: Grading = JSON.parse(row.grading!)
  if (action === 'markQuiz') {
    requireThat(grade.marks.includes(null), 409, 'ตรวจครบแล้ว')
    const marks = z
      .array(
        z.object({
          points: z.number().int().nonnegative(),
          feedback: z.string().trim().min(1).max(2000),
        }),
      )
      .length(paper.questions.filter((q) => q.kind === 'short').length)
      .parse(d.marks)
    let n = 0
    paper.questions.forEach((q, i) => {
      if (q.kind === 'short') {
        const m = marks[n++]
        requireThat(m.points <= q.points, 422, 'คะแนนเกินคะแนนเต็ม')
        grade.marks[i] = m
      }
    })
    grade.teacher = a.id
    grade.checkedAt = now
  } else {
    requireThat(action === 'releaseQuiz' && !grade.marks.includes(null), 409, 'ครูต้องตรวจให้ครบก่อน')
    grade.releasedBy = a.id
  }
  await change(
    c,
    'UPDATE quiz_attempt SET grading=?,released_ms=?,revision=revision+1 WHERE enrollment_id=?',
    [
      JSON.stringify(grade),
      paper.release === 'graded' || action === 'releaseQuiz' ? now : null,
      row.enrollment_id,
    ],
  )
}
