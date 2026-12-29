import { test, expect } from '@playwright/test'
import { presented, reflection } from './support'
test('T05 T27 small class, substitute and reflection', async ({ page }) => {
  const {
    players: [p],
    teach,
    ids: [student],
    login,
    run,
  } = await presented()
  await teach('assign')
  expect((await p('view')).review.tasks).toEqual([])
  await p('reflect', reflection, 409)
  await teach('substitute', { student, text: 'ตรวจแบบฝึกทบทวนแล้ว' })
  await p('reflect', { ...reflection, a3: '' }, 422)
  await login('0001', page.request)
  await page.goto('/learn/' + run)
  await expect(page.getByText('ครูรับรองงานทดแทนแล้ว')).toBeVisible()
  await p('reflect', reflection)
  await expect(page.getByText('ขั้นปัจจุบัน · O')).toBeVisible()
})
test('T06 T26 T27 blind review excludes own team and preserves original', async () => {
  const { players, teach, ids } = await presented(true, 5)
  const texts = ['ตารางทดลองหนึ่ง', 'ตารางทดลองสอง', 'ตารางทดลองสาม']
  for (const [i, text] of texts.entries()) {
    const p = players[i * 2],
      student = ids[i * 2]
    const version = (await p('view')).p.submitted
    const d = { version, checked: true, text }
    await p('submitCopy', { ...d, revision: 0 })
    await teach('approve', { ...d, student, revision: 1 })
  }
  await teach('assign')
  await teach('assign')
  for (const [i, p] of players.entries()) {
    const { review } = await p('view')
    expect(review.tasks).toHaveLength(2)
    for (const task of review.tasks) {
      expect(Object.keys(task).sort()).toEqual(['key', 'text'])
      expect(task.text).not.toBe(texts[Math.floor(i / 2)])
      const good = {
        key: task.key,
        level: 4,
        first: 'คิดได้ดี',
        second: 'ชัดเจน',
        advice: 'ควรระบุสัดส่วนของวัตถุดิบเพิ่มเติมในตารางเพื่อให้เข้าใจง่ายขึ้น',
      }
      await p('feedback', { ...good, second: '' }, 422)
      await p('feedback', { ...good, advice: 'สั้น' }, 422)
      await p('feedback', { ...good, first: 'นักเรียน 0002' }, 422)
      await p('feedback', good)
    }
  }
  const p = players[0],
    before = await p('view')
  await p('reflect', { ...reflection, revision: 'ปรับตารางตามข้อเสนอแนะ' })
  const after = await p('view')
  expect(after.works[0].parent_id).toBe(before.p.submitted)
  expect(after.p.reflection.version).toBe(after.works[0].id)
  expect(after.review.received).toEqual(before.review.received)
  expect(after.review.received.length).toBeGreaterThanOrEqual(2)
})
import { play } from './support'
test('P11.1 preview, return, exact approval and freeze after anonymous distribution', async ({
  page,
}) => {
  const f = await presented(false, 3)
  const [p, other] = f.players,
    student = f.ids[0]
  const version = (await p('view')).p.submitted
  const d = { version, revision: 0, text: 'ตารางแบ่งอาหาร', checked: true }
  for (const text of [
    'นักเรียน 0001',
    '๐๐๐๑',
    'ชื่อเล่น มะนาว',
    'เบอร์โทร 080-000-1234',
    'ใบงาน.PDF',
    'https://site.org',
  ])
    await p('submitCopy', { ...d, text }, 422)
  await p('submitCopy', { ...d, checked: false }, 422)
  await other('submitCopy', d, 412)
  await p('approve', d, 403)
  await play(await f.login('teacher', undefined, true), f.run)('approve', { ...d, student }, 403)
  await f.login('0001', page.request)
  await page.goto('/learn/' + f.run)
  await page.getByLabel('ข้อความที่จะให้เพื่อนเห็น').fill(d.text)
  await page.getByLabel('ตรวจแล้วว่าไม่มีข้อมูลระบุตัวตน').check()
  if (process.env.P11_SHOTS)
    await page.screenshot({ path: process.env.P11_SHOTS + '/copy-preview.png', fullPage: true })
  await page.getByText('ส่งสำเนาให้ครูตรวจ').click()
  await expect(page.getByText('รอครูตรวจ', { exact: true })).toBeVisible()
  await f.teach('approve', { ...d, revision: 1, student, text: 'แทนที่' }, 422)
  await f.teach('returnCopy', { ...d, revision: 1, student, note: 'ลบบริบทส่วนตัว' })
  await expect(page.getByText(/ลบบริบทส่วนตัว/)).toBeVisible()
  await p('submitCopy', { ...d, revision: 2 })
  await f.teach('approve', { ...d, revision: 1, student }, 412)
  await f.teach('approve', { ...d, revision: 3, student })
  const text = 'ผลแบ่งเท่า ๆ กัน'
  await p('submitCopy', { ...d, revision: 4, text })
  await f.teach('assign')
  expect((await other('view')).review.tasks).toEqual([])
  // Close the live student view before replacing its session cookie.
  await page.goto('about:blank')
  await f.login('teacher', page.request)
  await page.goto('/learn/' + f.run)
  await page.getByLabel('ตรวจแล้วว่าไม่มีข้อมูลระบุตัวตน').check()
  if (process.env.P11_SHOTS)
    await page.screenshot({ path: process.env.P11_SHOTS + '/teacher-approval.png', fullPage: true })
  await page.getByText('อนุมัติสำเนา', { exact: true }).click()
  await expect(page.getByText('ครูอนุมัติแล้ว')).toBeVisible()
  await f.teach('assign')
  const view = (await other('view')).review
  expect(view.tasks).toEqual([{ key: expect.any(String), text }])
  expect(view.copy).toBeUndefined()
  await p('submitCopy', { ...d, revision: 6 }, 409)
  await f.teach('returnCopy', { ...d, student, revision: 6, note: 'แก้ไข' }, 409)
  expect((await p('view')).p.submitted).toBe(version)
})
import AxeBuilder from '@axe-core/playwright'
test('P11.2 T27 T32 inline Thai error focuses only the invalid review, preserves both forms', async ({
  page,
}) => {
  const f = await presented(false, 3)
  for (const [i, p] of f.players.entries()) {
    const d = { version: (await p('view')).p.submitted, checked: true, text: 'งานแบ่งส่วนที่ ' + i }
    await p('submitCopy', { ...d, revision: 0 })
    await f.teach('approve', { ...d, revision: 1, student: f.ids[i] })
  }
  await f.teach('assign')
  await f.login('0001', page.request)
  await page.goto('/learn/' + f.run)
  await page.locator('html').evaluate((el) => (el.style.fontSize = '20px'))
  const forms = page
    .locator('form')
    .filter({ has: page.getByRole('button', { name: 'ส่งรีวิว', exact: true }) })
  await expect(forms).toHaveCount(2)
  const second = forms.nth(1),
    fields = second.getByRole('textbox')
  await forms.first().getByLabel('คำชมข้อ 1').fill('ใบแรกยังกรอกไม่ครบ')
  await fields.nth(0).fill('อธิบายชัดเจน')
  await fields.nth(2).fill('สั้น')
  await fields.nth(2).press('Enter')
  await expect(fields.nth(1)).toBeFocused()
  await expect(fields.nth(1)).toHaveAccessibleDescription(/กรุณากรอกคำชมข้อ 2/)
  await fields.nth(1).fill('มีเหตุผล')
  await fields.nth(1).press('Enter')
  await expect(fields.nth(2)).toBeFocused()
  await expect(fields.nth(2)).toHaveAccessibleDescription(/20 ตัวอักษร/)
  await expect(forms.first().getByRole('alert')).toHaveCount(0)
  await expect(forms.first().getByLabel('คำชมข้อ 1')).toHaveValue('ใบแรกยังกรอกไม่ครบ')
  for (const width of [360, 768, 1024, 1440]) {
    await page.setViewportSize({ width, height: 800 })
    expect(await page.evaluate(() => document.body.scrollWidth)).toBeLessThanOrEqual(width)
  }
  if (process.env.P11_SHOTS)
    await page.screenshot({ path: process.env.P11_SHOTS + '/validation.png', fullPage: true })
  const issues = (await new AxeBuilder({ page }).analyze()).violations
  expect(issues.map((v) => [v.id, v.nodes[0].target])).toEqual([])
  const advice = 'ลองเพิ่มตัวอย่างการคำนวณปริมาณต่อคนให้ชัดเจนขึ้น'
  await fields.nth(2).fill(advice)
  await fields.nth(2).press('Enter')
  await expect(forms).toHaveCount(1)
  await expect(forms.first().getByLabel('คำชมข้อ 1')).toHaveValue('ใบแรกยังกรอกไม่ครบ')
  await forms.first().getByLabel('คำชมข้อ 2').fill('ชัดเจน')
  await forms
    .first()
    .getByLabel(/ข้อเสนอแนะ/)
    .fill(advice)
  await forms.first().getByRole('button').press('Enter')
  const reflect = page.locator('form').filter({ has: page.getByRole('button', { name: 'บันทึกสะท้อนคิด' }) })
  const items = reflect.getByRole('textbox')
  for (const i of [0, 1, 2, 4]) await items.nth(i).fill('คำตอบ ' + i)
  await items.last().press('Enter')
  await expect(items.nth(3)).toBeFocused()
  await expect(items.first()).toHaveValue('คำตอบ 0')
  await items.nth(3).fill('จะฝึกเพิ่ม')
  await items.nth(3).press('Enter')
  await expect(page.getByText('ขั้นปัจจุบัน · O')).toBeVisible()
})
