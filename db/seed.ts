import { seedCatalog } from './catalog.ts'
import { hash } from '@node-rs/argon2'
import { pool, withDB, change, rows, type DB } from '../src/lib/server/db.ts'
export async function seed(c: DB, password: string, suffix: string) {
  const digest = await hash(password, { algorithm: 2 })
  await c.beginTransaction()
  try {
    for (const code of ['DEMO' + suffix, 'OTHER' + suffix]) {
      if ((await rows(c, 'SELECT id FROM school WHERE code=?', [code])).length) continue
      const school = (
        await change(c, 'INSERT INTO school(code,name) VALUES (?,?)', [code, 'โรงเรียนตัวอย่าง ' + code])
      ).insertId
      const classes = []
      for (const name of ['M1-2', 'M1-3'])
        classes.push(
          (
            await change(
              c,
              "INSERT INTO course_class(school_id,term_code,offering_code,class_code) VALUES (?,'2569-1','MATH101',?)",
              [school, name],
            )
          ).insertId,
        )
      let guardian = 0
      for (const login of [
        'admin',
        'registrar',
        'teacher',
        'assistant',
        'another',
        'parent',
        'unrelated',
        '0001',
        '0002',
        '0003',
        '0004',
        '0005',
        '0006',
      ]) {
        const student = login.startsWith('0')
        const role = student
          ? 'STUDENT'
          : ['teacher', 'assistant', 'another'].includes(login)
            ? 'TEACHER'
            : ['parent', 'unrelated'].includes(login)
              ? 'GUARDIAN'
              : login.toUpperCase()
        const user = (
          await change(c, "INSERT INTO user_account(login,password_hash,status) VALUES (?,?,'ACTIVE')", [
            code + '.' + login,
            digest,
          ])
        ).insertId
        const member = (
          await change(
            c,
            'INSERT INTO school_member(school_id,user_id,role,student_code,display_name) VALUES (?,?,?,?,?)',
            [school, user, role, student ? login : null, (student ? 'นักเรียน ' : 'ผู้ใช้ ') + login],
          )
        ).insertId
        if (login === 'parent') guardian = member
        if (login === '0001')
          await change(c, 'INSERT INTO guardian_link(school_id,guardian_id,student_id) VALUES (?,?,?)', [
            school,
            guardian,
            member,
          ])
        if (student || role === 'TEACHER')
          for (const [i, id] of classes.entries()) {
            if (login === 'teacher' || i === Number(['another', '0006'].includes(login)))
              await change(
                c,
                'INSERT INTO class_member(school_id,class_id,member_id,can_confirm,can_export) VALUES (?,?,?,?,?)',
                [school, id, member, login === 'teacher', login === 'teacher'],
              )
          }
      }
    }
    if (suffix === '') await seedCatalog(c, 'DEMO')
    await c.commit()
  } catch (e) {
    await c.rollback()
    throw e
  }
}
if (import.meta.main) {
  const pw = process.env.DEMO_PASSWORD
  if (
    process.env.NODE_ENV !== 'development' ||
    process.env.ENABLE_DEMO_SEED !== 'true' ||
    !pw ||
    pw.length < 12 ||
    process.env.DB_HOST !== '127.0.0.1' ||
    process.env.DB_NAME !== 'macrodev'
  )
    throw Error('Local development only')
  const p = pool(process.env)
  try {
    await withDB(p, (c) => seed(c, pw, ''))
  } finally {
    await p.end()
  }
}
