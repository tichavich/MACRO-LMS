import { pool } from '../src/lib/server/db'
import { test, expect } from '@playwright/test'
import { randomUUID } from 'node:crypto'
import { school } from './new-school'
import { send, fixture } from './support'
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
import { classroom, mapping, origin } from './support'
test.describe('Login before hydration', () => {
  test.use({ javaScriptEnabled: false })
  test('credentials cannot be entered or submitted until the handler is attached', async ({ page }) => {
    await page.goto('/login')
    await expect(page.getByLabel('ชื่อผู้ใช้')).toBeDisabled()
    await expect(page.getByLabel('รหัสผ่าน', { exact: true })).toBeDisabled()
    await expect(page.getByRole('button', { name: 'เข้าสู่ระบบ', exact: true })).toBeDisabled()
    await expect(page.getByRole('button', { name: 'ใช้รหัสเชิญ' })).toBeDisabled()
  })
})

test('P10.3 owner consents, chooses a school and rotates session without combining roles', async ({
  page,
  request,
  playwright,
}) => {
  const f = await fixture(),
    admin = await f.login('admin'),
    other = await f.login('admin', undefined, true)
  const teacher = await f.login('teacher'),
    source = (await send(teacher, 'home')).a,
    target = (await send(other, 'home')).a
  const login = f.school + '.teacher',
    password = f.password
  const { token } = await send(teacher, 'consent', { code: target.code, role: 'REGISTRAR' })
  const claim = { role: 'REGISTRAR', token, login }
  await send(admin, 'accept', claim, 422)
  await send(other, 'accept', { ...claim, role: 'ADMIN' }, 422)
  const second = await send(other, 'accept', claim)
  await send(other, 'accept', claim, 422)
  await send(teacher, 'home', {}, 401)
  await send(admin, 'members', { action: 'addRole', role: 'GUARDIAN', id: source.id })
  expect((await send(request, 'login', { login, password })).choices).toHaveLength(3)
  await send(request, 'home', {}, 401)
  await send(request, 'login', { login, password, member: target.id }, 403)
  await page.goto('/login')
  await page.getByLabel('ชื่อผู้ใช้').fill(login)
  await page.getByLabel('รหัสผ่าน', { exact: true }).fill(password)
  const submit = page.getByRole('button', { name: 'เข้าสู่ระบบ', exact: true })
  await submit.click()
  await page.getByLabel('โรงเรียนและบทบาท').selectOption(source.id)
  await submit.click()
  await expect(page.getByRole('heading', { name: 'ภาพรวมการสอน' })).toBeVisible()
  await send(page.request, 'items', {}, 403)
  await send(page.request, 'switch', { member: target.id }, 403)
  const old = await playwright.request.newContext({ storageState: await page.context().storageState() })
  await page.getByText('โรงเรียนและบทบาทของฉัน').click()
  await page.getByRole('button', { name: new RegExp(target.code) }).click()
  await expect(page.getByRole('heading', { name: 'ภาพรวมงานทะเบียน' })).toBeVisible()
  // The heading renders on the server. Wait for the new dashboard's own home request
  // before revoking the role, so its first response cannot race the session check.
  await expect(page.getByRole('link', { name: /^รายวิชา\s*\d+$/ })).toBeVisible()
  expect((await send(page.request, 'home')).a.id).toBe(second.id)
  await send(old, 'home', {}, 401)
  await old.dispose()
  expect(
    (
      await page.request.post(origin + '/api/v1/home', {
        headers: { origin, 'x-macro-member': source.id },
        data: {},
      })
    ).status(),
  ).toBe(401)
  await send(page.request, 'versions', {}, 403)
  await send(other, 'members', { action: 'status', id: second.id, active: false })
  await send(page.request, 'home', {}, 401)
  await send(request, 'login', { login, password, member: second.id }, 403)
  // Observe the revoked browser session through the redirect before closing its context.
  await page.evaluate(() => window.dispatchEvent(new Event('focus')))
  await expect(page).toHaveURL(/\/login$/)
  await expect(page.getByLabel('ชื่อผู้ใช้')).toBeEnabled()
})
test('P10.3 lead uniqueness, independent grants and live revocation', async ({ page, browser }) => {
  const f = await classroom(),
    admin = await f.login('admin', page.request),
    other = await f.login('admin', undefined, true)
  const room = f.rooms[0].id,
    teacher = (await send(f.teacher, 'home')).a.id
  const helper = await f.login('assistant'),
    assistant = (await send(helper, 'home')).a.id
  const grant = { action: 'assign', room, teacher, lead: true, confirm: true, export: false }
  await send(other, 'teaching', grant, 403)
  await send(helper, 'teaching', grant, 403)
  await page.goto('/portal?view=teaching')
  await page.getByLabel('ห้องที่จะมอบหมาย').selectOption(room)
  await page.getByLabel('บัญชีครู').selectOption(teacher)
  await page.getByLabel('ครูหลัก').check()
  await page.getByLabel('รับรองคะแนน').check()
  await page.getByText('บันทึกสิทธิ์ครู', { exact: true }).click()
  await expect(page.getByRole('cell', { name: 'ครูหลัก' })).toBeVisible()
  await send(f.teacher, 'home', {}, 401)
  await send(admin, 'teaching', { ...grant, teacher: assistant }, 409)
  const data = { run: f.run, mapping }
  await send(await f.login('teacher'), 'previewExport', data, 403)
  await send(helper, 'previewExport', data, 403)
  await send(admin, 'teaching', {
    ...grant,
    teacher: assistant,
    lead: false,
    confirm: false,
    export: true,
  })
  const tab = await browser.newPage()
  await f.login('assistant', tab.request)
  await send(tab.request, 'previewExport', data)
  const live = tab.waitForEvent('websocket').then(async (socket) => {
    const frame = await socket.waitForEvent('framereceived')
    expect(JSON.parse(String(frame.payload)).run).toBe(f.run)
    return socket
  })
  await tab.goto('/learn/' + f.run)
  const socket = await live
  const closed = socket.waitForEvent('close', { timeout: 5000 })
  await send(admin, 'teaching', { action: 'revoke', room, teacher: assistant })
  await closed
  await expect(tab).toHaveURL(/login/, { timeout: 13000 })
  await tab.close()
  await send(admin, 'teaching', { ...grant, room: f.rooms[1].id, teacher: assistant, lead: false })
  const moved = await f.login('assistant')
  expect((await send(moved, 'home')).rooms.map((r: { id: string }) => r.id)).toEqual([f.rooms[1].id])
  await send(moved, 'lesson', { run: f.run, action: 'view' }, 403)
})
import { graded, play, marks } from './support'
test('P10.3 changing teachers keeps previous evidence and grades', async () => {
  const { p, teacher, login, rooms, student, run } = await graded()
  const before = await p('view')
  const admin = await login('admin'),
    helper = await login('assistant'),
    room = rooms[0].id
  await send(admin, 'teaching', { action: 'revoke', room, teacher: (await send(teacher, 'home')).a.id })
  await send(teacher, 'home', {}, 401)
  await play(helper, run)('grade', { student, ...marks, previous: 1 }, 409)
  expect(await p('view')).toEqual(before)
  await send(admin, 'teaching', {
    action: 'assign',
    room,
    teacher: (await send(helper, 'home')).a.id,
    lead: true,
    confirm: false,
    export: true,
  })
  const next = await login('assistant')
  const result = await send(next, 'previewExport', { run, mapping })
  expect(result.lines[0].score).toBe('18.40')
  await play(next, run)('grade', { student, ...marks, previous: 1 }, 409)
  expect(await p('view')).toEqual(before)
})
test('P10.4 only verified relationships in the same school, revoke on an open page', async ({
  page,
  browser,
}) => {
  const f = await fixture(),
    admin = await f.login('admin', page.request),
    other = await f.login('admin', undefined, true)
  const tab = await browser.newPage()
  const parent = await f.login('unrelated', tab.request),
    guardian = (await send(parent, 'home')).a.id
  const student = (await send(await f.login('0002'), 'home')).a.id
  const link = { action: 'link', student, guardian, verified: true }
  await send(parent, 'families', link, 403)
  await send(admin, 'families', { ...link, verified: false }, 422)
  await send(admin, 'families', { ...link, student: guardian }, 403)
  await send(other, 'families', link, 403)
  await send(parent, 'child', { id: student }, 403)
  await page.goto('/portal?view=families')
  await page.getByLabel('บัญชีผู้ปกครอง').selectOption(guardian)
  await page.getByLabel('นักเรียนในความดูแล').selectOption(student)
  await page.getByLabel('ตรวจตัวตนและความสัมพันธ์แล้ว').check()
  await page.getByText('บันทึกความสัมพันธ์', { exact: true }).click()
  const row = page.getByRole('row').filter({ hasText: 'unrelated' })
  await expect(row).toContainText('0002')
  await send(admin, 'families', link, 409)
  await tab.goto('/portal')
  await expect(tab.getByText('นักเรียน 0002')).toBeVisible()
  expect((await send(parent, 'home')).children).toEqual([await send(parent, 'child', { id: student })])
  const links = await send(admin, 'families', { action: 'list' })
  await send(other, 'families', { action: 'unlink', id: links.links[0].id }, 403)
  await row.getByRole('button', { name: 'ถอนความสัมพันธ์' }).click()
  await page.getByRole('button', { name: 'ยืนยันถอนความสัมพันธ์' }).click()
  await expect(row).toHaveCount(0)
  await send(parent, 'child', { id: student }, 401)
  await tab.evaluate(() => window.dispatchEvent(new Event('focus')))
  await expect(tab).toHaveURL(/login/)
  await tab.close()
  await send(await f.login('unrelated'), 'child', { id: student }, 403)
  await send(admin, 'families', link)
  expect((await send(admin, 'families', { action: 'list' })).links).toHaveLength(2)
})
test('P10.4 school calendar manages real dates and isolates schools', async ({ page }) => {
  const f = await fixture(),
    admin = await f.login('admin', page.request),
    other = await f.login('admin', undefined, true)
  const day = '2032-02-29',
    reason = 'วันหยุดพิเศษ'
  const payload = { action: 'close', day, reason }
  await send(admin, 'calendar', { ...payload, day: '2031-02-29' }, 422)
  await send(await f.login('teacher'), 'calendar', payload, 403)
  await page.goto('/portal?view=calendar')
  await page.getByLabel('วันที่หยุด').fill(day)
  await page.getByLabel('เหตุผลที่หยุด').fill(reason)
  await page.getByRole('button', { name: 'บันทึกวันหยุด' }).click()
  const cell = page.getByRole('cell', { name: day })
  await expect(cell).toBeVisible()
  const [holiday] = await send(admin, 'calendar', { action: 'list' })
  await send(admin, 'calendar', payload, 409)
  await send(other, 'calendar', { action: 'remove', id: holiday.id }, 403)
  expect(await send(other, 'calendar', { action: 'list' })).toEqual([])
  await page.getByRole('button', { name: 'ยกเลิกวันหยุด' }).click()
  await page.getByRole('button', { name: 'ยืนยันยกเลิกวันหยุด' }).click()
  await expect(cell).toHaveCount(0)
  expect(await send(admin, 'calendar', { action: 'list' })).toEqual([])
})
