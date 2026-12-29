import { z } from 'zod'
import { audit, requireThat, type Actor } from './access'
import { rows, change, type DB } from './db'
import { id } from './school'

const pair = { teacher: id, room: id }
const request = z.discriminatedUnion('action', [
  z.object({ action: z.literal('list') }),
  z.object({
    action: z.literal('assign'),
    ...pair,
    lead: z.boolean(),
    confirm: z.boolean(),
    export: z.boolean(),
  }),
  z.object({ action: z.literal('revoke'), ...pair }),
])
export async function teaching(c: DB, a: Actor, data: unknown) {
  requireThat(a.role === 'ADMIN')
  const d = request.parse(data),
    school = a.school_id
  if (d.action === 'list')
    return {
      teachers: await rows(
        c,
        "SELECT m.id,m.display_name,u.login FROM school_member m JOIN user_account u ON m.user_id=u.id WHERE m.school_id=? AND m.role='TEACHER' AND m.active AND u.status='ACTIVE' ORDER BY m.display_name",
        [school],
      ),
      grants: await rows(
        c,
        `SELECT cm.class_id room,cm.member_id teacher,m.display_name,u.login,m.active,cm.is_lead,cm.can_confirm,cm.can_export FROM class_member cm JOIN school_member m ON cm.member_id=m.id JOIN user_account u ON u.id=m.user_id WHERE cm.school_id=? AND cm.active AND m.role='TEACHER' ORDER BY cm.class_id,cm.is_lead DESC`,
        [school],
      ),
    }
  const [r] = await rows(c, 'SELECT id FROM course_class WHERE school_id=? AND id=? FOR UPDATE', [
    school,
    d.room,
  ])
  const [m] = await rows(
    c,
    "SELECT m.active,u.status FROM school_member m JOIN user_account u ON m.user_id=u.id WHERE m.school_id=? AND m.id=? AND m.role='TEACHER' FOR UPDATE",
    [school, d.teacher],
  )
  requireThat(r && m)
  const [old] = await rows(
    c,
    'SELECT id,active FROM class_member WHERE class_id=? AND member_id=? FOR UPDATE',
    [d.room, d.teacher],
  )
  const assign = d.action === 'assign'
  if (assign) requireThat(m.active && m.status === 'ACTIVE', 409, 'กรุณาเปิดใช้บัญชีครูก่อน')
  else requireThat(old?.active, 409, 'ถอนสิทธิ์แล้ว')
  const flags = assign ? [d.lead, d.confirm, d.export] : [false, false, false]
  if (old)
    await change(c, 'UPDATE class_member SET is_lead=?,can_confirm=?,can_export=?,active=? WHERE id=?', [
      ...flags,
      assign,
      old.id,
    ])
  else
    await change(
      c,
      'INSERT INTO class_member(school_id,class_id,member_id,is_lead,can_confirm,can_export) VALUES (?,?,?,?,?,?)',
      [school, d.room, d.teacher, ...flags],
    )
  if (old?.active)
    await change(
      c,
      'UPDATE session SET revoked_at=UTC_TIMESTAMP() WHERE member_id=? AND revoked_at IS NULL',
      [d.teacher],
    )
  await change(c, 'UPDATE school SET revision=revision+1 WHERE id=?', [school])
  await audit(c, a, 'teaching.' + d.action, [d.room, d.teacher, ...flags.map(Number)].join('/'))
  return { ok: true }
}
