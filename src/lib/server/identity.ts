import { randomBytes } from 'node:crypto'
import { z } from 'zod'
import { audit, requireThat, sha, type Actor } from './access'
import { rows, change, type DB } from './db'
import { staffRole, attachRole } from './members'
import { code } from './school'
export function choices(c: DB, user: string) {
  return rows(
    c,
    `SELECT m.id,m.role,s.code,s.name FROM school_member m JOIN school s ON s.id=m.school_id WHERE m.user_id=? AND m.active ORDER BY m.id LOCK IN SHARE MODE`,
    [user],
  )
}
export async function consent(c: DB, a: Actor, data: unknown) {
  requireThat(a.role !== 'STUDENT')
  const d = z.object({ code, role: staffRole }).parse(data)
  const [school] = await rows(c, 'SELECT id FROM school WHERE code=? AND id<>?', [d.code, a.school_id])
  requireThat(school, 422, 'ตรวจสอบรหัสโรงเรียนปลายทาง')
  const token = randomBytes(24).toString('hex')
  await change(
    c,
    `INSERT INTO school_consent(source_id,target_id,role,digest,expires_at) VALUES(?,?,?,?,UTC_TIMESTAMP()+INTERVAL 10 MINUTE)
ON DUPLICATE KEY UPDATE target_id=VALUES(target_id),role=VALUES(role),digest=VALUES(digest),expires_at=VALUES(expires_at)`,
    [a.id, school.id, d.role, sha(token)],
  )
  await audit(c, a, 'consent.issue', a.id)
  return { token }
}
export async function accept(c: DB, a: Actor, data: unknown) {
  requireThat(a.role === 'ADMIN')
  const d = z
    .object({ token: z.string().length(48), login: z.string().trim().min(1).max(191), role: staffRole })
    .parse(data)
  const [m] = await rows(
    c,
    `SELECT m.id,m.user_id,m.display_name FROM school_consent x JOIN school_member m ON m.id=x.source_id JOIN user_account u ON m.user_id=u.id WHERE x.digest=? AND x.target_id=? AND x.role=? AND x.expires_at>UTC_TIMESTAMP() AND m.active AND m.role<>'STUDENT' AND u.login=? FOR UPDATE`,
    [sha(d.token), a.school_id, d.role, d.login],
  )
  requireThat(m, 422, 'ตรวจสอบบัญชี บทบาทและรหัสยินยอม')
  await change(c, 'DELETE FROM school_consent WHERE source_id=?', [m.id])
  return attachRole(c, a, m.user_id, d.role, m.display_name)
}
