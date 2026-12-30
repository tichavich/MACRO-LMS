import { z } from 'zod'
import { requireThat, type Actor } from './access'
import { rows, type DB } from './db'
import { id } from './school'
import { progress, type Lesson } from '../lesson'
import { guidance, type MyUnit, type Overview } from '../learning/summary'
import type { Design } from '../design'

export async function summary(c: DB, a: Actor, op: 'myProgress' | 'childProgress', data: unknown) {
  const family = op === 'childProgress'
  requireThat(a.role === (family ? 'GUARDIAN' : 'STUDENT'))
  const student = family ? z.object({ id }).strict().parse(data).id : a.id
  if (!family) z.object({}).strict().parse(data)
  if (family) {
    const [link] = await rows(
      c,
      `SELECT g.id FROM guardian_link g
 JOIN school_member m ON m.id=g.student_id AND m.school_id=g.school_id
 WHERE g.school_id=? AND g.guardian_id=? AND g.student_id=? AND g.active AND m.active AND m.role='STUDENT' LOCK IN SHARE MODE`,
      [a.school_id, a.id, student],
    )
    requireThat(link)
  }
  const enrolled = await rows(
    c,
    `SELECT r.id,r.state,v.design,DATE_FORMAT(r.due,'%Y-%m-%d') due,
 cr.class_code,cr.term_code,COALESCE(subject.name,cr.offering_code) subject
 FROM run_enrollment e JOIN unit_run r ON r.id=e.run_id AND r.school_id=e.school_id
 JOIN unit_version v ON v.id=r.version_id AND v.school_id=r.school_id
 JOIN class_member cm ON cm.class_id=r.class_id AND cm.school_id=e.school_id AND cm.member_id=e.member_id AND cm.active
 JOIN course_class cr ON cr.id=cm.class_id AND cr.school_id=cm.school_id
 LEFT JOIN academic_item subject ON subject.school_id=cr.school_id AND subject.kind='SUBJECT' AND subject.code=cr.offering_code
 WHERE e.school_id=? AND e.member_id=? ORDER BY r.due,r.id`,
    [a.school_id, student],
  )
  return enrolled.map((row): Overview | MyUnit => {
    const lesson: Lesson = row.state ? JSON.parse(row.state) : { people: {}, questions: [] }
    const design: Design = JSON.parse(row.design)
    const p = lesson.people[student] ?? { quests: {}, hints: {} }
    const state = progress(p, lesson, design)
    const reviews = lesson.reviews ?? []
    const copy = p.submitted ? lesson.reviewCopies?.[p.submitted] : undefined
    const { next, status } = guidance({
      ...state,
      p,
      design,
      asked: lesson.questions.some((q) => q.author === student),
      voting: !!lesson.topics,
      closed: !!lesson.closed,
      review: {
        copy,
        approved: copy?.status === 'APPROVED' || reviews.some((r) => r.version === p.submitted),
        tasks: reviews.filter((r) => r.reviewer === student),
      },
    })
    // Explicit allowlist: never return the raw lesson, design, people or review payload.
    const common = {
      subject: row.subject,
      title: design.title,
      due: row.due,
      phase: state.phase,
      status,
    }
    if (family) return common
    return {
      ...common,
      run: row.id,
      room: row.class_code,
      term: row.term_code,
      next,
      questPercent: state.phase === 'A2' ? state.percent : null,
    }
  })
}
