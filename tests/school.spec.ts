import { pool } from '../src/lib/server/db'
import { test, expect } from '@playwright/test'
import { randomUUID } from 'node:crypto'
import { execFileSync } from 'node:child_process'
import { send, fixture } from './support'
function school() {
  const code = 'S' + randomUUID().slice(0, 8),
    login = code + '-admin',
    password = randomUUID()
  const setup = () =>
    execFileSync(process.execPath, ['db/setup.ts', code, 'โรงเรียนสาธิต', login, 'ผู้ดูแลคนแรก'], {
      input: password,
      env: { ...process.env, DB_NAME: process.env.TEST_DB_NAME },
      stdio: 'pipe',
    })
  setup()
  return { code, login, password, setup }
}
test('P10.1 bootstrap once and create classroom from empty school through UI', async ({ page }) => {
  const { code, login, password, setup } = school()
  expect(setup).toThrow()
  await send(page.request, 'login', { login, password })
  await page.goto('/portal')
  await page.getByRole('link', { name: 'ตั้งค่าโรงเรียน' }).click()
  for (const [label, value] of [
    ['ปีการศึกษา', '2569'],
    ['รหัสภาคเรียน', '2569-1'],
    ['ชื่อภาคเรียน', 'ภาคต้น'],
  ])
    await page.getByLabel(label, { exact: true }).fill(value)
  await page.getByText('บันทึกภาคเรียน', { exact: true }).click()
  await expect(page.getByText('2569 2569-1 · ภาคต้น', { exact: true })).toBeVisible()
  await page.getByLabel('รหัสรายวิชา').fill('SCI101')
  await page.getByLabel('ชื่อรายวิชา').fill('วิทยาศาสตร์')
  await page.getByText('บันทึกรายวิชา', { exact: true }).click()
  await page.getByLabel('ภาคเรียน', { exact: true }).selectOption('2569-1')
  await page.getByLabel('รายวิชา', { exact: true }).selectOption('SCI101')
  await page.getByLabel('รหัสห้อง').fill('A')
  await page.getByText('สร้างห้องเรียน', { exact: true }).click()
  await expect(page.getByRole('cell', { name: 'A', exact: true })).toBeVisible()
  const { rooms } = await send(page.request, 'home')
  expect(rooms).toHaveLength(1)
  const csv =
    'school_code,term_code,offering_code,class_code,student_code,display_name,enrollment_status\n' +
    code +
    ',2569-1,SCI101,A,0001,ผู้เรียน,ACTIVE'
  const { id } = await send(page.request, 'preview', { csv })
  await send(page.request, 'import', { id })
  await send(page.request, 'school', { action: 'removeRoom', id: rooms[0].id }, 409)
  await send(
    page.request,
    'school',
    { action: 'room', term: '2569-1', subject: 'SCI101', code: 'A' },
    409,
  )
  const f = await fixture()
  await send(await f.login('teacher'), 'school', { action: 'read' }, 403)
  const other = await f.login('admin')
  await send(other, 'school', { action: 'room', term: '2569-1', subject: 'SCI101', code: 'B' }, 422)
  const old = await send(other, 'school', { action: 'read' })
  expect(old.items.map((x: { code: string }) => x.code)).toContain('MATH101')
})

test('P10.2 invite, recovery, shared account and school-scoped revocation', async ({
  page,
  request,
}) => {
  const { login, school } = await fixture()
  const admin = await login('admin', page.request)
  const other = await login('admin', undefined, true)
  const staff = school.toLowerCase() + '-new'
  await page.goto('/portal?view=members')
  await page.getByLabel('ชื่อเข้าสู่ระบบ').fill(staff)
  await page.getByLabel('ชื่อที่แสดง').fill('ครูคนใหม่')
  await page.getByLabel('บทบาท', { exact: true }).selectOption('TEACHER')
  await page.getByText('สร้างและออกรหัสเชิญ', { exact: true }).click()
  const secret = page.locator('p[role=status]')
  await expect(secret).toContainText(staff)
  const token = (await secret.innerText()).split(' · ')[1]
  const password = randomUUID()
  const people = await send(admin, 'members', { action: 'list' })
  const { id } = people.find((m: { login: string }) => m.login === staff)
  const self = (await send(admin, 'home')).a
  await send(admin, 'members', { action: 'status', id: self.id, active: false }, 409)
  await send(other, 'members', { action: 'invite', id }, 403)
  await send(admin, 'members', { action: 'create', role: 'TEACHER', name: 'ซ้ำ', login: staff }, 409)
  const db = pool(process.env, true)
  try {
    await db.execute(
      'UPDATE invite SET expires_at=UTC_TIMESTAMP()-INTERVAL 1 SECOND WHERE member_id=?',
      [id],
    )
  } finally {
    await db.end()
  }
  await send(request, 'activate', { token, password }, 422)
  const next = await send(admin, 'members', { action: 'invite', id })
  await send(request, 'activate', { token, password }, 422)
  await send(request, 'activate', { token: next.token, password })
  await send(request, 'activate', { token: next.token, password }, 422)
  await send(request, 'login', { login: staff, password })
  await send(request, 'members', { action: 'list' }, 403)
  await page.getByLabel('ค้นหาบัญชี').fill(staff)
  await page.getByRole('button', { name: 'จัดการบัญชี' }).click()
  await page.getByRole('button', { name: 'ระงับสิทธิ์' }).click()
  await page.getByRole('button', { name: 'ยืนยันระงับสิทธิ์' }).click()
  await expect(page.getByRole('dialog')).toBeHidden()
  await expect(page.getByRole('button', { name: 'คืนสิทธิ์', exact: true })).toBeVisible()
  await send(request, 'home', {}, 401)
  await page.getByRole('button', { name: 'คืนสิทธิ์', exact: true }).click()
  await page.getByRole('button', { name: 'ยืนยันคืนสิทธิ์' }).click()
  await expect(page.getByRole('dialog')).toBeHidden()
  await expect(page.getByRole('button', { name: 'ระงับสิทธิ์', exact: true })).toBeVisible()
  const reset = await send(admin, 'members', { action: 'invite', id })
  await send(admin, 'members', { action: 'addRole', id, role: 'REGISTRAR' })
  await send(request, 'activate', { token: reset.token, password: randomUUID() }, 422)
  await send(admin, 'members', { action: 'invite', id }, 409)
  await send(request, 'login', { login: staff, password })
  const history = JSON.stringify(await send(admin, 'members', { action: 'history' }))
  expect(history).toContain('member.suspend')
  expect(history).not.toContain(token)
  expect(history).not.toContain(reset.token)
})
