import { expire } from '../lib/server/attempt.ts'
import { progress, type Lesson, type Student } from '../lib/lesson.ts'
import type { Design } from '../lib/design.ts'
import { rows, change, type DB } from '../lib/server/db.ts'
export function actionable(id: string, p: Student, s: Lesson, d: Design) {
  const { phase, missing } = progress(p, s, d)
  switch (phase) {
    case 'M': {
      const asked = s.questions.some((q) => q.author === id)
      const count = [p.read, asked, p.k && p.w, p.vote !== undefined || p.makeup].filter(Boolean).length
      return (
        count < 2 &&
        !(s.closed && !p.makeup && p.vote === undefined) &&
        !(s.topics && !asked && !p.makeup)
      )
    }
    case 'A2':
      return missing.length >= 2
    case 'C':
      return !p.submitted && !p.learned
    case 'R':
      return !p.presentation
    case 'O':
      return !p.evidence?.some((e) => ['WAITING', 'PASSED'].includes(e.status))
    default:
      return false
  }
}
export async function checkRun(c: DB, run: string, at: Date) {
  const [r] = await rows(
    c,
    'SELECT r.school_id,r.state,v.design,s.timezone,r.class_id FROM unit_run r JOIN school s ON s.id=r.school_id JOIN unit_version v ON v.id=r.version_id WHERE r.id=?',
    [run],
  )
  if (!r) return
  const day = new Intl.DateTimeFormat('sv-SE', { timeZone: r.timezone }).format(at)
  const weekend = [0, 6].includes(new Date(day).getUTCDay())
  const holiday =
    weekend ||
    (await rows(c, 'SELECT id FROM school_closure WHERE school_id=? AND day_off=?', [r.school_id, day]))
      .length
  const members = await rows(
    c,
    'SELECT m.id FROM run_enrollment e JOIN school_member m ON m.id=e.member_id JOIN class_member cm ON cm.member_id=m.id WHERE cm.class_id=? AND e.run_id=? AND cm.active AND m.active',
    [r.class_id, run],
  )
  const s: Lesson = r.state ? JSON.parse(r.state) : { people: {}, questions: [] }
  const design: Design = JSON.parse(r.design)
  if (design.paper) await expire(c, run, s, design.paper, Date.now())
  for (const { id } of members) {
    const p = s.people[id] ?? { quests: {}, hints: {} }
    const { phase } = progress(p, s, design)
    const eligible = actionable(id, p, s, design)
    await change(
      c,
      'UPDATE teacher_alert SET resolved_at=UTC_TIMESTAMP() WHERE run_id=? AND member_id=? AND resolved_at IS NULL AND (phase<>? OR ?=0)',
      [run, id, phase, eligible],
    )
    if (!eligible || holiday) continue
    const params = [r.school_id, run, id, phase]
    await change(
      c,
      'INSERT INTO study_day(school_id,run_id,member_id,phase,study_date) VALUES (?,?,?,?,?) ON DUPLICATE KEY UPDATE id=id',
      [...params, day],
    )
    await change(
      c,
      'INSERT INTO teacher_alert(school_id,run_id,member_id,phase) SELECT ?,?,?,? FROM study_day WHERE run_id=? AND member_id=? AND phase=? HAVING COUNT(*)>5 ON DUPLICATE KEY UPDATE resolved_at=NULL',
      [...params, run, id, phase],
    )
  }
}
