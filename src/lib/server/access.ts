import { createHash } from 'node:crypto'
import { error } from '@sveltejs/kit'
import { rows, change, type DB } from './db'
export type Actor = {
  id: string
  school_id: string
  user_id: string
  role: string
  code: string
  display_name: string
}
export const sha = (s: string) => createHash('sha256').update(s).digest()
export function requireThat(ok: unknown, status = 403, message = 'ไม่มีสิทธิ์เข้าถึงข้อมูลนี้'): asserts ok {
  if (!ok) error(status, message)
}
export async function actor(c: DB, token: string | undefined) {
  const [a] = await rows<Actor>(
    c,
    `SELECT m.id,m.user_id,m.school_id,m.role,m.display_name,s.code FROM session t
 JOIN user_account u ON u.id=t.user_id JOIN school_member m ON m.user_id=u.id AND m.id=t.member_id
 JOIN school s ON s.id=m.school_id WHERE t.token_hash=? AND t.revoked_at IS NULL AND t.expires_at>UTC_TIMESTAMP() AND m.active AND u.status='ACTIVE' LOCK IN SHARE MODE`,
    [sha(token ?? '')],
  )
  requireThat(a, 401, 'กรุณาเข้าสู่ระบบ')
  return a
}
export async function room(c: DB, a: Actor, id: string) {
  const [r] = await rows(
    c,
    'SELECT * FROM class_member WHERE school_id=? AND member_id=? AND class_id=? AND active LOCK IN SHARE MODE',
    [a.school_id, a.id, id],
  )
  requireThat(r)
  return r
}
export async function audit(c: DB, a: Actor, action: string, id: string) {
  await change(c, 'INSERT INTO audit_event(school_id,member_id,action,object_key) VALUES (?,?,?,?)', [
    a.school_id,
    a.id,
    action,
    id,
  ])
}
