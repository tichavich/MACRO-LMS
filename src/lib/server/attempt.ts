import { ordered } from './order.ts'
// Shared by the web transaction and the background worker. Lock unit_run before any write.
import type { Paper } from '../design.ts'
import type { Answer, Mark } from '../exam.ts'
import type { Lesson, Student } from '../lesson.ts'
import { rows, change, type DB } from './db.ts'

export type Attempt = {
  started_ms: string
  question_order: string | null
  enrollment_id: string
  ends_ms: string
  closed_ms: string | null
  released_ms: string | null
  revision: number
  responses: string
  grading: string | null
}
export type Grading = {
  marks: (Mark | null)[]
  teacher?: string
  checkedAt?: number
  releasedBy?: string
}
export async function attempt(c: DB, run: string, id: string, lock = false) {
  const [row] = await rows<Attempt>(
    c,
    `SELECT a.* FROM quiz_attempt a
 JOIN run_enrollment e ON e.id=a.enrollment_id AND e.school_id=a.school_id
 WHERE e.run_id=? AND e.member_id=?` + (lock ? ' FOR UPDATE' : ''),
    [run, id],
  )
  return row
}
export async function close(c: DB, p: Student, paper: Paper, row: Attempt, now: number) {
  if (!p.quiz || row.closed_ms) throw Error('Attempt state mismatch')
  const answers: Answer[] = JSON.parse(row.responses)
  const grading: Grading = {
    marks: ordered(paper, row.question_order).questions.map((q, i) =>
      q.kind === 'short' ? null : { points: q.key === answers[i] ? q.points : 0 },
    ),
  }
  const release = paper.release === 'graded' && !grading.marks.includes(null)
  const closed = Math.min(now, Number(row.ends_ms))
  await change(
    c,
    'UPDATE quiz_attempt SET closed_ms=?,grading=?,released_ms=?,revision=revision+1 WHERE enrollment_id=? AND closed_ms IS NULL',
    [closed, JSON.stringify(grading), release ? now : null, row.enrollment_id],
  )
  p.quiz.done = true
}
export function due(s: Lesson, now: number) {
  return Object.values(s.people).some((p) => p.quiz && !p.quiz.done && p.quiz.end <= now)
}
export async function expire(c: DB, run: string, s: Lesson, paper: Paper, now: number) {
  let changed = false
  for (const [id, p] of Object.entries(s.people)) {
    if (!p.quiz || p.quiz.done || p.quiz.end > now) continue
    const row = await attempt(c, run, id, true)
    if (row && !row.closed_ms && Number(row.ends_ms) <= now) {
      await close(c, p, paper, row, now)
      changed = true
    }
  }
  if (changed)
    await change(c, 'UPDATE unit_run SET state=?,revision=revision+1 WHERE id=?', [
      JSON.stringify(s),
      run,
    ])
  return changed
}
