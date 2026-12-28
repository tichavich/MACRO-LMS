import { parse } from 'csv-parse/sync'
import { randomBytes } from 'node:crypto'
import { z } from 'zod'
import { audit, requireThat, room, sha, type Actor } from './access'
import { rows, change, type DB } from './db'
const columns =
  'school_code,term_code,offering_code,class_code,student_code,display_name,enrollment_status'
const code = z.string().regex(/^[A-Za-z0-9_-]{1,64}$/)
const record = z.tuple([
  code,
  code,
  code,
  code,
  code,
  z.string().min(1).max(150),
  z.enum(['ACTIVE', 'INACTIVE']),
])
type Entry = { classId: string; student: string; name: string; active: boolean }
export async function roster(c: DB, a: Actor, op: string, data: Record<string, unknown>) {
  const school = a.school_id
  const admin = a.role === 'ADMIN',
    office = admin || a.role === 'REGISTRAR'
  if (op === 'home') {
    const rooms = await rows(
      c,
      'SELECT r.* FROM course_class r LEFT JOIN class_member m ON r.id=m.class_id AND m.member_id=? WHERE r.school_id=? AND (? OR m.active) ORDER BY r.id',
      [a.id, school, office],
    )
    const children = await rows(
      c,
      'SELECT s.id,s.display_name FROM guardian_link g JOIN school_member s ON s.id=g.student_id WHERE guardian_id=? AND g.active AND s.active',
      [a.id],
    )
    const alerts =
      a.role === 'TEACHER'
        ? await rows(
            c,
            `SELECT t.run_id,t.phase,m.display_name FROM teacher_alert t JOIN unit_run r ON t.run_id=r.id JOIN class_member cm ON cm.class_id=r.class_id AND cm.member_id=? JOIN class_member pupil ON pupil.class_id=r.class_id AND pupil.member_id=t.member_id JOIN school_member m ON t.member_id=m.id WHERE t.school_id=? AND t.resolved_at IS NULL AND cm.active AND m.active AND pupil.active`,
            [a.id, school],
          )
        : []
    const rights = admin
      ? await rows(
          c,
          `SELECT m.display_name,m.role,m.active,r.class_code,cm.can_confirm,cm.can_export FROM school_member m LEFT JOIN class_member cm ON cm.member_id=m.id AND cm.active LEFT JOIN course_class r ON r.id=cm.class_id WHERE m.school_id=? ORDER BY m.role,m.id`,
          [school],
        )
      : []
    return { a, rooms, children, alerts, rights }
  }
  if (op === 'child') {
    const [child] = await rows(
      c,
      'SELECT s.id,s.display_name FROM guardian_link g JOIN school_member s ON s.id=g.student_id WHERE guardian_id=? AND student_id=? AND g.active AND s.active',
      [a.id, code.parse(data.id)],
    )
    requireThat(a.role === 'GUARDIAN' && child)
    return child
  }
  if (op === 'roster') {
    const id = code.parse(data.id)
    if (!office) {
      requireThat(a.role === 'TEACHER')
      await room(c, a, id)
    }
    requireThat(
      (await rows(c, 'SELECT id FROM course_class WHERE school_id=? AND id=?', [school, id])).length,
    )
    return rows(
      c,
      "SELECT m.id,m.display_name,m.student_code FROM school_member m JOIN class_member cm ON m.id=cm.member_id WHERE cm.school_id=? AND cm.class_id=? AND cm.active AND m.role='STUDENT' AND m.active ORDER BY student_code",
      [school, id],
    )
  }
  requireThat(office)
  const [s] = await rows(c, 'SELECT revision FROM school WHERE id=? FOR UPDATE', [school])
  if (op === 'preview') {
    let records: string[][]
    try {
      records = parse(z.string().max(200000).parse(data.csv), {
        bom: true,
        trim: true,
        skip_empty_lines: true,
        relax_column_count: true,
      })
    } catch {
      errorCSV()
    }
    requireThat(
      records.shift()?.join(',') === columns && records.length && records.length <= 1000,
      422,
      'ตรวจหัวตาราง CSV และจำนวนแถว 1–1000',
    )
    const rooms = await rows(c, 'SELECT * FROM course_class WHERE school_id=?', [school])
    const entries: Entry[] = [],
      errors: number[] = [],
      seen = new Set()
    for (const [i, r] of records.entries()) {
      const target = rooms.find(
        (x) => x.term_code === r[1] && x.offering_code === r[2] && x.class_code === r[3],
      )
      const key = JSON.stringify([r[1], r[2], r[4]?.toLowerCase()])
      if (!record.safeParse(r).success || a.code !== r[0] || !target || seen.has(key)) errors.push(i + 2)
      else entries.push({ classId: target.id, student: r[4], name: r[5], active: r[6] === 'ACTIVE' })
      seen.add(key)
    }
    requireThat(!errors.length, 422, 'ข้อมูลผิดหรือซ้ำ แถว ' + errors.join(', '))
    const id = (
      await change(
        c,
        'INSERT INTO import_batch(school_id,member_id,revision,snapshot) VALUES (?,?,?,?)',
        [school, a.id, s.revision, JSON.stringify(entries)],
      )
    ).insertId
    return { id: String(id), entries }
  }
  const id = code.parse(data.id)
  if (op === 'import') {
    const [batch] = await rows(
      c,
      'SELECT * FROM import_batch WHERE school_id=? AND member_id=? AND id=?',
      [school, a.id, id],
    )
    requireThat(batch)
    if (batch.confirmed) return { id }
    requireThat(batch.revision === s.revision, 412, 'ข้อมูลเปลี่ยน กรุณาตรวจสอบใหม่')
    for (const e of JSON.parse(batch.snapshot) as Entry[]) {
      let [m] = await rows(
        c,
        'SELECT id,user_id FROM school_member WHERE school_id=? AND student_code=?',
        [school, e.student],
      )
      if (!m) {
        requireThat(e.active, 422, 'ไม่พบผู้เรียนที่ต้องการถอน')
        const uid = (
          await change(c, 'INSERT INTO user_account(login) VALUES (?)', [a.code + '.' + e.student])
        ).insertId
        const mid = (
          await change(
            c,
            "INSERT INTO school_member(school_id,user_id,role,student_code,display_name) VALUES (?,?,'STUDENT',?,?)",
            [school, uid, e.student, e.name],
          )
        ).insertId
        m = { id: mid, user_id: uid } as typeof m
      }
      const old = await rows(
        c,
        `SELECT cm.id FROM class_member cm JOIN course_class r ON cm.class_id=r.id JOIN course_class t ON t.id=? AND t.term_code=r.term_code AND t.offering_code=r.offering_code WHERE cm.member_id=? AND cm.active AND cm.class_id<>?`,
        [e.classId, m.id, e.classId],
      )
      if (old.length && e.active) {
        requireThat(admin, 403, 'เฉพาะผู้ดูแลย้ายห้องได้')
        await change(c, 'UPDATE class_member SET active=0 WHERE id IN (?)', [old.map((r) => r.id)])
      }
      if (!e.active || old.length)
        await change(
          c,
          'UPDATE session SET revoked_at=UTC_TIMESTAMP() WHERE user_id=? AND revoked_at IS NULL',
          [m.user_id],
        )
      await change(c, 'UPDATE school_member SET display_name=? WHERE id=?', [e.name, m.id])
      await change(
        c,
        'INSERT INTO class_member(school_id,class_id,member_id,active) VALUES (?,?,?,?) ON DUPLICATE KEY UPDATE active=VALUES(active)',
        [school, e.classId, m.id, e.active],
      )
    }
    await change(c, 'UPDATE import_batch SET confirmed=1 WHERE id=?', [id])
    await change(c, 'UPDATE school SET revision=revision+1 WHERE id=?', [school])
  } else {
    requireThat(admin)
    const [m] = await rows(
      c,
      "SELECT * FROM school_member WHERE id=? AND school_id=? AND role='STUDENT'",
      [id, school],
    )
    requireThat(m)
    if (op === 'invite') {
      const token = randomBytes(24).toString('hex')
      await change(c, 'UPDATE invite SET used_at=UTC_TIMESTAMP() WHERE member_id=?', [id])
      await change(
        c,
        'INSERT INTO invite(school_id,member_id,digest,expires_at) VALUES (?,?,?,UTC_TIMESTAMP()+INTERVAL 30 MINUTE)',
        [school, id, sha(token)],
      )
      await audit(c, a, op, id)
      return { token }
    }
    requireThat(op === 'suspend')
    await change(c, 'UPDATE school_member SET active=0 WHERE id=?', [id])
    await change(c, 'UPDATE session SET revoked_at=UTC_TIMESTAMP() WHERE member_id=?', [id])
    await change(c, 'UPDATE school SET revision=revision+1 WHERE id=?', [school])
  }
  await audit(c, a, op, id)
  return { id }
}
function errorCSV(): never {
  requireThat(false, 422, 'อ่าน CSV ไม่ได้')
}
