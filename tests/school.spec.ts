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
