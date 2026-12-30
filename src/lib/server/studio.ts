import { z } from 'zod'
import { classroomDesign, schema, validate } from '../design'
import { rows, change, type DB } from './db'
import { room, requireThat, audit, type Actor } from './access'
export const identifier = z.string().regex(/^[1-9]\d{0,18}$/)
export async function studio(c: DB, a: Actor, op: string, d: Record<string, unknown>) {
  if (op === 'runs') {
    const result = await rows(
      c,
      `SELECT r.id,r.class_id,r.version_id,DATE_FORMAT(r.due,'%Y-%m-%d') due,v.design FROM unit_run r JOIN unit_version v ON v.id=r.version_id JOIN class_member m ON r.class_id=m.class_id AND m.active AND m.member_id=? WHERE r.school_id=? AND (? OR EXISTS(SELECT 1 FROM run_enrollment e WHERE e.run_id=r.id AND e.member_id=?)) ORDER BY r.id DESC`,
      [a.id, a.school_id, a.role === 'TEACHER', a.id],
    )
    return result.map((r) => ({ ...r, design: classroomDesign(JSON.parse(r.design)) }))
  }
  requireThat(a.role === 'TEACHER')
  if (op === 'versions')
    return (
      await rows(c, 'SELECT id,design FROM unit_version WHERE author_id=? ORDER BY id DESC', [a.id])
    ).map((r) => ({ id: r.id, design: JSON.parse(r.design) }))
  const parent = d.version ? identifier.parse(d.version) : null
  const [version] = await rows(c, 'SELECT * FROM unit_version WHERE author_id=? AND id=? FOR UPDATE', [
    a.id,
    parent,
  ])
  if (parent) requireThat(version)
  if (op === 'design') {
    const design = schema.parse(d.design)
    requireThat(
      design.content ? design.quiz === !!design.paper : !design.paper,
      422,
      'ตรวจชุดข้อสอบของรุ่นนี้',
    )
    if (parent)
      requireThat(
        !(await rows(c, 'SELECT id FROM unit_version WHERE parent_id=?', [parent])).length,
        412,
        'มีฉบับใหม่แล้ว',
      )
    const id = (
      await change(
        c,
        'INSERT INTO unit_version(school_id,author_id,parent_id,design) VALUES (?,?,?,?)',
        [a.school_id, a.id, parent, JSON.stringify(design)],
      )
    ).insertId
    await audit(c, a, op, String(id))
    return { id: String(id), ...validate(design) }
  }
  requireThat(op === 'open' && version)
  const report = validate(schema.parse(JSON.parse(version.design)))
  requireThat(!report.errors.length, 422, report.errors.join(' · '))
  const target = identifier.parse(d.classId)
  await room(c, a, target)
  const id = (
    await change(c, 'INSERT INTO unit_run(school_id,version_id,class_id,due) VALUES (?,?,?,?)', [
      a.school_id,
      parent,
      target,
      z.iso.date().parse(d.due),
    ])
  ).insertId
  await change(
    c,
    `INSERT INTO run_enrollment(school_id,run_id,member_id) SELECT m.school_id,?,m.id FROM class_member cm JOIN school_member m ON m.id=cm.member_id WHERE cm.class_id=? AND cm.active AND m.active AND m.role='STUDENT'`,
    [id, target],
  )
  await audit(c, a, op, String(id))
  return { id: String(id) }
}
