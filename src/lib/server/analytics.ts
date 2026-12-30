import type { Paper } from '../design'
import type { Answer, DecisionKind, ExamSummary } from '../exam'
import type { Context } from './lesson'
import { current } from './decisions'
import { positions } from './order'
import { rows } from './db'
import { requireThat } from './access'
import type { Attempt, Grading } from './attempt'

// Roll up the latest attempt only. Both axes refer to the original, pinned version.
export async function analytics(ctx: Context, paper: Paper, locked: boolean) {
  requireThat(ctx.teacher)
  const { c, run, a, members, s } = ctx
  const args = [a.school_id, run]
  const lock = locked ? ' FOR UPDATE' : ''
  const attempts = await rows<Attempt & { member_id: string }>(
    c,
    `SELECT a.*,e.member_id FROM run_enrollment e JOIN quiz_attempt a ON a.enrollment_id=e.id AND a.school_id=e.school_id WHERE e.school_id=? AND e.run_id=?` +
      lock,
    args,
  )
  const decisions = await rows<{ member_id: string; kind: DecisionKind }>(
    c,
    `SELECT e.member_id,d.kind FROM run_enrollment e JOIN quiz_decision d ON d.enrollment_id=e.id AND d.school_id=e.school_id WHERE e.school_id=? AND e.run_id=? ORDER BY d.id` +
      lock,
    args,
  )
  const byMember = new Map(attempts.map((r) => [r.member_id, r]))
  const history = Map.groupBy(decisions, (d) => d.member_id)
  const summary: ExamSummary = {
    maximum: paper.questions
      .slice(0, paper.draw ?? paper.questions.length)
      .reduce((n, q) => n + q.points, 0),
    average: null,
    checked: 0,
    expired: 0,
    people: [],
    questions: paper.questions.map((q) => ({
      prompt: q.prompt,
      seen: 0,
      blank: 0,
      checked: 0,
      points: 0,
      maximum: q.points,
      choices: (q.kind === 'choice' ? q.options : q.kind === 'boolean' ? ['ถูก', 'ผิด'] : []).map(
        (title) => ({ title, count: 0 }),
      ),
    })),
  }
  let sum = 0
  for (const m of members) {
    const row = byMember.get(m.id)
    const person: ExamSummary['people'][number] = {
      id: m.id,
      name: m.display_name,
      code: m.student_code,
      status: row ? 'active' : 'ready',
      round: s.people[m.id]?.quiz?.round ?? 1,
      score: null,
      ...current(history.get(m.id) ?? []),
    }
    summary.people.push(person)
    if (!row?.closed_ms) continue
    if (row.closed_ms === row.ends_ms) summary.expired++
    const { marks }: Grading = JSON.parse(row.grading!)
    const answers: Answer[] = JSON.parse(row.responses)
    person.status = row.released_ms ? 'released' : marks.includes(null) ? 'pending' : 'graded'
    if (person.status !== 'pending') {
      person.score = marks.reduce((n, item) => n + item!.points, 0)
      sum += person.score
      summary.checked++
    }
    positions(paper, row.question_order).forEach(({ source, options }, i) => {
      const stat = summary.questions[source],
        mark = marks[i],
        answer = answers[i]
      stat.seen++
      if (answer === null) stat.blank++
      if (typeof answer === 'number') stat.choices[options?.[answer] ?? answer].count++
      if (typeof answer === 'boolean') stat.choices[answer ? 0 : 1].count++
      if (mark) {
        stat.checked++
        stat.points += mark.points
      }
    })
  }
  if (summary.checked) summary.average = Number((sum / summary.checked).toFixed(2))
  return summary
}
