import { z } from 'zod'
import { accessRun, type Data } from './lesson'
import { identifier } from './studio'
import { scale } from '../score'
import { rows, change, type DB } from './db'
import { requireThat, audit, sha, type Actor } from './access'
const field = z.object({
  code: z.string().regex(/^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$/),
  max: z.number().min(0.01).max(100000).multipleOf(0.01),
})
const schema = z.object({ fields: z.array(field).min(1).max(2), places: z.number().int().min(0).max(4) })
const header =
  'school_code,term_code,offering_code,run_code,student_code,item_code,score,max_score,result_version'
function cell(v: string | number) {
  const s = String(v)
  requireThat(/^[\p{L}\p{N}_][\p{L}\p{M}\p{N}_.-]*$/u.test(s), 422, 'ตรวจรหัสก่อนส่งออก')
  return s
}
export async function registry(c: DB, a: Actor, op: string, d: Data, key: string | null) {
  const school = a.school_id
  if (op === 'items' || op === 'reconcile') {
    requireThat(a.role === 'REGISTRAR')
    if (op === 'items')
      return rows(
        c,
        `SELECT e.*,m.student_code,r.version FROM export_item e JOIN result_version r ON r.id=e.result_id JOIN school_member m ON m.id=r.member_id WHERE e.school_id=? ORDER BY e.id DESC`,
        [school],
      )
    const id = identifier.parse(d.id)
    const status = z.enum(['ACCEPTED', 'REJECTED', 'UNKNOWN']).parse(d.status)
    const affected = await change(
      c,
      "UPDATE export_item SET status=?,receipt=? WHERE id=? AND school_id=? AND status IN ('PENDING','UNKNOWN')",
      [status, z.string().trim().min(1).max(255).parse(d.receipt), id, school],
    )
    requireThat(affected.affectedRows, 409, 'ตรวจยอดแล้วหรือไม่พบรายการ')
    await audit(c, a, status, id)
    return { id }
  }
  if (op === 'download') {
    const id = identifier.parse(d.id)
    const [batch] = await rows(c, 'SELECT * FROM export_batch WHERE school_id=? AND id=?', [school, id])
    requireThat(batch)
    if (a.role !== 'REGISTRAR') {
      const { grant, teacher } = await accessRun(c, a, batch.run_id)
      requireThat(teacher && grant.can_export)
    }
    await audit(c, a, op, id)
    return { csv: batch.csv }
  }
  requireThat(a.role === 'TEACHER')
  const run = identifier.parse(d.run)
  const { r, grant, members } = await accessRun(c, a, run, true)
  requireThat(grant.can_export)
  const mapping = schema.parse(d.mapping)
  requireThat(
    mapping.fields.length === 1 || mapping.fields[0].code !== mapping.fields[1].code,
    422,
    'รหัสช่องซ้ำ',
  )
  const request = sha(JSON.stringify(d))
  if (op === 'export') {
    key = z
      .string()
      .regex(/^[\w-]{8,80}$/)
      .parse(key)
    const [old] = await rows(
      c,
      'SELECT id,digest FROM export_batch WHERE teacher_id=? AND request_key=?',
      [a.id, key],
    )
    if (old) {
      requireThat(old.digest.equals(request), 409)
      return { id: old.id }
    }
  }
  const [last] = await rows(
    c,
    'SELECT mapping FROM export_batch WHERE run_id=? ORDER BY id DESC LIMIT 1',
    [run],
  )
  requireThat(
    !last || JSON.stringify(JSON.parse(last.mapping)) === JSON.stringify(mapping),
    409,
    'ใช้ช่องที่ยืนยันไว้สำหรับหน่วยนี้',
  )
  const [course] = await rows(c, 'SELECT * FROM course_class WHERE id=?', [r.class_id])
  const ready = await rows(
    c,
    `SELECT v.* FROM result_version v WHERE v.run_id=? AND NOT EXISTS(SELECT 1 FROM result_version later WHERE later.member_id=v.member_id AND later.run_id=v.run_id AND later.version>v.version) AND NOT EXISTS(SELECT 1 FROM export_item i WHERE i.result_id=v.id)`,
    [run],
  )
  const lines = [],
    waiting = []
  for (const m of members) {
    const v = ready.find((x) => x.member_id === m.id)
    if (!v) {
      waiting.push(m.student_code)
      continue
    }
    const { result } = JSON.parse(v.snapshot)
    for (const [i, item] of mapping.fields.entries()) {
      const raw = mapping.fields.length === 1 ? result.o : i ? result.o2 : result.o1
      const score = scale(raw, item.max, mapping.places)
      const csv = [
        a.code,
        course.term_code,
        course.offering_code,
        run,
        m.student_code,
        item.code,
        score,
        item.max.toFixed(2),
        v.version,
      ]
        .map(cell)
        .join(',')
      lines.push({
        student: m.student_code,
        result: v.id,
        version: v.version,
        code: item.code,
        raw,
        score,
        csv,
      })
    }
  }
  const digest = sha(JSON.stringify({ run, mapping, lines, waiting })).toString('hex')
  if (op === 'previewExport') return { lines, waiting, digest }
  requireThat(d.digest === digest && lines.length, 412, 'ข้อมูลเปลี่ยน กรุณาพรีวิวใหม่')
  const csv = [header, ...lines.map((l) => l.csv)].join('\r\n') + '\r\n'
  const id = String(
    (
      await change(
        c,
        'INSERT INTO export_batch(school_id,run_id,teacher_id,request_key,digest,mapping,csv) VALUES (?,?,?,?,?,?,?)',
        [school, run, a.id, key, request, JSON.stringify(mapping), csv],
      )
    ).insertId,
  )
  for (const l of lines)
    await change(
      c,
      'INSERT INTO export_item(school_id,run_id,batch_id,result_id,item_code,score) VALUES (?,?,?,?,?,?)',
      [school, run, id, l.result, l.code, l.score],
    )
  await audit(c, a, op, id)
  return { id }
}
