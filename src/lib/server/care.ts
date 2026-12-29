import { z } from 'zod'
import { audit, requireThat, type Actor } from './access'
import { rows, change, type DB } from './db'
import { id } from './school'

const family = z.discriminatedUnion('action', [
  z.object({ action: z.literal('list') }),
  z.object({ action: z.literal('link'), guardian: id, student: id, verified: z.literal(true) }),
  z.object({ action: z.literal('unlink'), id }),
])
export async function families(c: DB, a: Actor, data: unknown) {
  requireThat(a.role === 'ADMIN')
  const d = family.parse(data),
    school = a.school_id
  if (d.action === 'list')
    return {
      people: await rows(
        c,
        `SELECT m.id,m.role,m.display_name,COALESCE(m.student_code,u.login) code FROM school_member m JOIN user_account u ON u.id=m.user_id WHERE m.school_id=? AND m.active AND (m.role='STUDENT' OR (m.role='GUARDIAN' AND u.status='ACTIVE')) ORDER BY m.display_name`,
        [school],
      ),
      links: await rows(
        c,
        `SELECT g.id,u.login,p.display_name guardian,s.display_name student,s.student_code FROM guardian_link g JOIN school_member p ON g.guardian_id=p.id JOIN user_account u ON p.user_id=u.id JOIN school_member s ON g.student_id=s.id WHERE g.school_id=? AND g.active ORDER BY g.id DESC`,
        [school],
      ),
    }
  let guardian: string, student: string
  if (d.action === 'link') {
    guardian = d.guardian
    student = d.student
    const people = await rows(
      c,
      `SELECT m.id FROM school_member m JOIN user_account u ON u.id=m.user_id WHERE m.school_id=? AND m.active AND ((m.id=? AND m.role='GUARDIAN' AND u.status='ACTIVE') OR (m.id=? AND m.role='STUDENT')) FOR UPDATE`,
      [school, guardian, student],
    )
    requireThat(people.length === 2)
    const [existing] = await rows(
      c,
      'SELECT id,active FROM guardian_link WHERE school_id=? AND guardian_id=? AND student_id=? FOR UPDATE',
      [school, guardian, student],
    )
    requireThat(!existing?.active, 409, 'มีความสัมพันธ์นี้แล้ว')
    if (existing) await change(c, 'UPDATE guardian_link SET active=1 WHERE id=?', [existing.id])
    else
      await change(c, 'INSERT INTO guardian_link(school_id,guardian_id,student_id) VALUES(?,?,?)', [
        school,
        guardian,
        student,
      ])
  } else {
    const [link] = await rows(
      c,
      'SELECT guardian_id,student_id FROM guardian_link WHERE school_id=? AND id=? AND active FOR UPDATE',
      [school, d.id],
    )
    requireThat(link)
    guardian = link.guardian_id
    student = link.student_id
    await change(c, 'UPDATE guardian_link SET active=0 WHERE id=?', [d.id])
    await change(
      c,
      'UPDATE session SET revoked_at=UTC_TIMESTAMP() WHERE member_id=? AND revoked_at IS NULL',
      [guardian],
    )
  }
  await audit(
    c,
    a,
    d.action === 'link' ? 'guardian.verified' : 'guardian.unlink',
    guardian + '/' + student,
  )
  return { ok: true }
}

const dates = z.discriminatedUnion('action', [
  z.object({ action: z.literal('list') }),
  z.object({
    action: z.literal('close'),
    day: z.iso
      .date()
      .min(10)
      .refine((x) => x >= '1000-01-01'),
    reason: z.string().trim().min(1).max(150),
  }),
  z.object({ action: z.literal('remove'), id }),
])
export async function calendar(c: DB, a: Actor, data: unknown) {
  requireThat(a.role === 'ADMIN')
  const d = dates.parse(data),
    school = a.school_id
  if (d.action === 'list')
    return rows(
      c,
      "SELECT id,DATE_FORMAT(day_off,'%Y-%m-%d') day,reason FROM school_closure WHERE school_id=? ORDER BY day_off DESC",
      [school],
    )
  let day: string
  if (d.action === 'close') {
    day = d.day
    const [counted] = await rows(
      c,
      'SELECT id FROM study_day WHERE school_id=? AND study_date=? LIMIT 1',
      [school, day],
    )
    requireThat(!counted, 409, 'นับวันเรียนนี้แล้ว กรุณาตรวจสอบผลกับครู')
    await change(c, 'INSERT INTO school_closure(school_id,day_off,reason) VALUES(?,?,?)', [
      school,
      day,
      d.reason,
    ])
  } else {
    const [item] = await rows(
      c,
      "SELECT DATE_FORMAT(day_off,'%Y-%m-%d') day FROM school_closure WHERE school_id=? AND id=? FOR UPDATE",
      [school, d.id],
    )
    requireThat(item)
    day = item.day
    await change(c, 'DELETE FROM school_closure WHERE id=?', [d.id])
  }
  await audit(c, a, 'calendar.' + d.action, day)
  return { ok: true }
}
