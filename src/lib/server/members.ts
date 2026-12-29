import { randomBytes } from 'node:crypto'
import { z } from 'zod'
import { audit, requireThat, sha, type Actor } from './access'
import { change, rows, type DB } from './db'
import { id } from './school'

const name = z.string().trim().min(1).max(150)
export const staffRole = z.enum(['TEACHER', 'REGISTRAR', 'GUARDIAN', 'ADMIN'])
const request = z.discriminatedUnion('action', [
  z.object({ action: z.literal('list') }),
  z.object({ action: z.literal('history') }),
  z.object({
    action: z.literal('create'),
    login: z
      .string()
      .trim()
      .toLowerCase()
      .regex(/^[a-z0-9_@-]{1,100}$/),
    name,
    role: staffRole,
  }),
  z.object({ action: z.literal('rename'), id, name }),
  z.object({ action: z.literal('invite'), id }),
  z.object({ action: z.literal('status'), id, active: z.boolean() }),
  z.object({ action: z.literal('addRole'), id, role: staffRole }),
])
export async function invalidateInvites(c: DB, user: string) {
  await change(
    c,
    'UPDATE invite i JOIN school_member m ON m.id=i.member_id SET i.used_at=UTC_TIMESTAMP() WHERE m.user_id=? AND i.used_at IS NULL',
    [user],
  )
}
export async function issue(c: DB, a: Actor, member: string) {
  const [m] = await rows(
    c,
    `SELECT m.user_id,u.status FROM school_member m JOIN user_account u ON u.id=m.user_id WHERE m.id=? AND m.school_id=? AND m.active FOR UPDATE`,
    [member, a.school_id],
  )
  requireThat(m && ['INVITED', 'ACTIVE'].includes(m.status), 409, 'บัญชีนี้ไม่พร้อมรับรหัส')
  const accounts = await rows(c, 'SELECT id FROM school_member WHERE user_id=? FOR UPDATE', [m.user_id])
  requireThat(accounts.length === 1, 409, 'บัญชีหลายบทบาทต้องกู้คืนโดยผู้ดูแลระบบส่วนกลาง')
  const [count] = await rows(
    c,
    'SELECT COUNT(*) n FROM invite WHERE member_id=? AND expires_at>UTC_TIMESTAMP()+INTERVAL 20 MINUTE',
    [member],
  )
  requireThat(count.n < 5, 429, 'กรุณารอ 10 นาทีก่อนออกรหัสใหม่')
  await invalidateInvites(c, m.user_id)
  const token = randomBytes(24).toString('hex')
  await change(
    c,
    'INSERT INTO invite(school_id,member_id,digest,expires_at) VALUES(?,?,?,UTC_TIMESTAMP()+INTERVAL 30 MINUTE)',
    [a.school_id, member, sha(token)],
  )
  await audit(c, a, m.status === 'ACTIVE' ? 'member.recover' : 'member.invite', member)
  return { id: member, token }
}
export async function attachRole(c: DB, a: Actor, user: string, role: string, display: string) {
  const [account] = await rows(
    c,
    "SELECT id FROM user_account WHERE id=? AND status='ACTIVE' FOR UPDATE",
    [user],
  )
  requireThat(account, 409, 'เปิดใช้บัญชีก่อนเพิ่มบทบาท')
  const newId = String(
    (
      await change(c, 'INSERT INTO school_member(school_id,user_id,role,display_name) VALUES(?,?,?,?)', [
        a.school_id,
        user,
        role,
        display,
      ])
    ).insertId,
  )
  await invalidateInvites(c, user)
  await change(
    c,
    'UPDATE session SET revoked_at=UTC_TIMESTAMP() WHERE user_id=? AND revoked_at IS NULL',
    [user],
  )
  await audit(c, a, 'member.add.' + role, newId)
  return { id: newId }
}
export async function members(c: DB, a: Actor, data: unknown) {
  requireThat(a.role === 'ADMIN')
  const d = request.parse(data),
    school = a.school_id
  if (d.action === 'list')
    return rows(
      c,
      `SELECT m.id,m.display_name,m.role,m.active,m.student_code,u.login,u.status,
 (SELECT COUNT(*) FROM school_member x WHERE x.user_id=u.id)>1 shared
 FROM school_member m JOIN user_account u ON u.id=m.user_id WHERE m.school_id=? ORDER BY m.id DESC`,
      [school],
    )
  if (d.action === 'history')
    return rows(
      c,
      `SELECT e.id,m.display_name,e.action,e.object_key,DATE_FORMAT(e.created_at,'%Y-%m-%d %H:%i:%s') stamp FROM audit_event e JOIN school_member m ON e.member_id=m.id WHERE e.school_id=? ORDER BY e.id DESC LIMIT 500`,
      [school],
    )
  await rows(c, 'SELECT id FROM school WHERE id=? FOR UPDATE', [school])
  if (d.action === 'create') {
    const uid = (await change(c, 'INSERT INTO user_account(login) VALUES(?)', [d.login])).insertId
    const mid = String(
      (
        await change(
          c,
          'INSERT INTO school_member(school_id,user_id,role,display_name) VALUES(?,?,?,?)',
          [school, uid, d.role, d.name],
        )
      ).insertId,
    )
    await audit(c, a, 'member.create.' + d.role, mid)
    return issue(c, a, mid)
  }
  const [m] = await rows(c, 'SELECT * FROM school_member WHERE school_id=? AND id=? FOR UPDATE', [
    school,
    d.id,
  ])
  requireThat(m)
  if (d.action === 'invite') return issue(c, a, d.id)
  if (d.action === 'addRole') {
    requireThat(m.active && m.role !== 'STUDENT')
    return attachRole(c, a, m.user_id, d.role, m.display_name)
  }
  if (d.action === 'rename') {
    await change(c, 'UPDATE school_member SET display_name=? WHERE id=?', [d.name, d.id])
    await audit(c, a, 'member.rename', d.id)
  } else {
    if (!d.active && m.role === 'ADMIN') {
      const remaining = await rows(
        c,
        "SELECT m.id FROM school_member m JOIN user_account u ON u.id=m.user_id WHERE school_id=? AND role='ADMIN' AND active AND m.id<>? AND u.status='ACTIVE' FOR UPDATE",
        [school, d.id],
      )
      requireThat(remaining.length, 409, 'ต้องมีผู้ดูแลที่เข้าใช้งานได้อย่างน้อยหนึ่งคน')
    }
    requireThat(d.id !== a.id, 409, 'เปลี่ยนสถานะของตนเองไม่ได้')
    if (!d.active) await change(c, 'DELETE FROM school_consent WHERE source_id=?', [d.id])
    await change(c, 'UPDATE school_member SET active=? WHERE id=?', [d.active, d.id])
    await change(
      c,
      'UPDATE session SET revoked_at=UTC_TIMESTAMP() WHERE member_id=? AND revoked_at IS NULL',
      [d.id],
    )
    await change(c, 'UPDATE invite SET used_at=UTC_TIMESTAMP() WHERE member_id=? AND used_at IS NULL', [
      d.id,
    ])
    await audit(c, a, d.active ? 'member.restore' : 'member.suspend', d.id)
  }
  await change(c, 'UPDATE school SET revision=revision+1 WHERE id=?', [school])
  return { id: d.id }
}
