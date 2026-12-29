import { z } from 'zod'
import { audit, requireThat, type Actor } from './access'
import { rows, change, type DB } from './db'

export const code = z.string().regex(/^[A-Za-z0-9_-]{1,64}$/)
export const id = z.string().regex(/^[1-9]\d{0,18}$/)
const name = z.string().trim().min(1).max(150)

// Existing classrooms and demonstration data predate academic_item.
async function directory(c: DB, school: string) {
  const items = await rows(
    c,
    `SELECT kind,code,name,school_year FROM academic_item WHERE school_id=?
 UNION ALL SELECT DISTINCT 'TERM',term_code,term_code,NULL FROM course_class r WHERE school_id=?
 AND NOT EXISTS (SELECT 1 FROM academic_item x WHERE x.school_id=r.school_id AND x.kind='TERM' AND x.code=r.term_code)
 UNION ALL SELECT DISTINCT 'SUBJECT',offering_code,offering_code,NULL FROM course_class r WHERE school_id=?
 AND NOT EXISTS (SELECT 1 FROM academic_item x WHERE x.school_id=r.school_id AND x.kind='SUBJECT' AND x.code=r.offering_code)
 ORDER BY kind,code`,
    [school, school, school],
  )
  const rooms = await rows(
    c,
    'SELECT id,term_code,offering_code,class_code FROM course_class WHERE school_id=? ORDER BY id',
    [school],
  )
  return { items, rooms }
}
const request = z.discriminatedUnion('action', [
  z.object({ action: z.literal('read') }),
  z.object({ action: z.literal('rename'), name: z.string().trim().min(1).max(160) }),
  z.object({ action: z.literal('term'), code, name, year: z.number().int().min(1000).max(9999) }),
  z.object({ action: z.literal('subject'), code, name }),
  z.object({ action: z.literal('room'), term: code, subject: code, code }),
  z.object({ action: z.literal('removeRoom'), id }),
])
export async function schoolAdmin(c: DB, a: Actor, data: unknown) {
  requireThat(a.role === 'ADMIN')
  const d = request.parse(data),
    school = a.school_id
  const [info] = await rows(
    c,
    'SELECT code,name FROM school WHERE id=?' + (d.action === 'read' ? '' : ' FOR UPDATE'),
    [school],
  )
  if (d.action === 'read') return { ...info, ...(await directory(c, school)) }
  let key = school
  if (d.action === 'rename') await change(c, 'UPDATE school SET name=? WHERE id=?', [d.name, school])
  else if (d.action === 'room') {
    const { items } = await directory(c, school)
    requireThat(
      items.some((x) => x.kind === 'TERM' && x.code === d.term) &&
        items.some((x) => x.kind === 'SUBJECT' && x.code === d.subject),
      422,
      'เลือกภาคเรียนและวิชาของโรงเรียนนี้',
    )
    key = String(
      (
        await change(
          c,
          'INSERT INTO course_class(school_id,term_code,offering_code,class_code) VALUES(?,?,?,?)',
          [school, d.term, d.subject, d.code],
        )
      ).insertId,
    )
  } else if (d.action === 'removeRoom') {
    key = d.id
    const result = await change(
      c,
      `DELETE FROM course_class WHERE id=? AND school_id=? AND NOT EXISTS(SELECT 1 FROM class_member WHERE class_id=?) AND NOT EXISTS(SELECT 1 FROM unit_run WHERE class_id=?)`,
      [key, school, key, key],
    )
    requireThat(result.affectedRows, 409, 'ลบได้เฉพาะห้องว่างที่ยังไม่เคยใช้งาน')
  } else {
    key = d.code
    await change(
      c,
      `INSERT INTO academic_item(school_id,kind,code,name,school_year) VALUES (?,?,?,?,?) ON DUPLICATE KEY UPDATE name=VALUES(name), school_year=VALUES(school_year)`,
      [
        school,
        d.action === 'term' ? 'TERM' : 'SUBJECT',
        d.code,
        d.name,
        d.action === 'term' ? d.year : null,
      ],
    )
  }
  await change(c, 'UPDATE school SET revision=revision+1 WHERE id=?', [school])
  await audit(c, a, 'school.' + d.action, key)
  return { id: key }
}
