import { hash } from '@node-rs/argon2'
import { z } from 'zod'
import { change, pool, withDB, ready, type DB } from '../src/lib/server/db.ts'

export const schoolInput = z.object({
  code: z.string().regex(/^[A-Za-z0-9_-]{1,64}$/),
  name: z.string().trim().min(1).max(160),
  login: z
    .string()
    .trim()
    .toLowerCase()
    .regex(/^[a-z0-9_@-]{1,100}$/),
  display: z.string().trim().min(1).max(150),
  password: z.string().min(12).max(256),
})
export async function setupSchool(c: DB, input: unknown) {
  const d = schoolInput.parse(input)
  const password = await hash(d.password, { algorithm: 2 })
  await c.beginTransaction()
  try {
    const school = String(
      (await change(c, 'INSERT INTO school(code,name) VALUES(?,?)', [d.code, d.name])).insertId,
    )
    const user = String(
      (
        await change(c, "INSERT INTO user_account(login,password_hash,status) VALUES(?,?,'ACTIVE')", [
          d.login,
          password,
        ])
      ).insertId,
    )
    const member = String(
      (
        await change(
          c,
          "INSERT INTO school_member(school_id,user_id,role,display_name) VALUES(?,?,'ADMIN',?)",
          [school, user, d.display],
        )
      ).insertId,
    )
    await change(
      c,
      "INSERT INTO audit_event(school_id,member_id,action,object_key) VALUES(?,?,'school.create',?)",
      [school, member, school],
    )
    await c.commit()
    return { school, member }
  } catch (e) {
    await c.rollback()
    throw e
  }
}
if (import.meta.main) {
  const [code, name, login, display] = process.argv.slice(2)
  if (process.stdin.isTTY) throw Error('ส่งรหัสผ่านทาง stdin จากแหล่งข้อมูลลับ')
  process.stdin.setEncoding('utf8')
  let secret = ''
  for await (const part of process.stdin) secret += part
  const p = pool(process.env)
  try {
    await withDB(p, async (c) => {
      await ready(c)
      await setupSchool(c, { code, name, login, display, password: secret.replace(/\r?\n$/, '') })
    })
    console.log('สร้างโรงเรียนและผู้ดูแลแล้ว')
  } catch (e) {
    console.error(
      (e as { code?: string }).code === 'ER_DUP_ENTRY'
        ? 'รหัสโรงเรียนหรือชื่อผู้ใช้ซ้ำ ไม่มีการเขียนทับ'
        : e instanceof z.ZodError
          ? 'ข้อมูลไม่ถูกต้อง ตรวจรหัสโรงเรียน ชื่อผู้ใช้ และรหัสผ่าน'
          : 'ตั้งค่าไม่สำเร็จ ตรวจการเชื่อมต่อและ migration',
    )
    process.exitCode = 1
  } finally {
    await p.end()
  }
}
