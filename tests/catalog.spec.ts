import { test, expect, type Page } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'
import { fixture, send } from './support'
import { seedCatalog } from '../db/catalog'
import { pool, withDB } from '../src/lib/server/db'
import type { Listing } from '../src/lib/catalog'
async function accessible(page: Page) {
  const results = await new AxeBuilder({ page }).analyze()
  expect(results.violations.map((v) => [v.id, v.nodes.map((n) => n.target)])).toEqual([])
}
test('P8 catalog accessibility, combined search, mobile navigation and details', async ({ page }) => {
  test.setTimeout(60000)
  const { school } = await fixture()
  const db = pool(process.env, true)
  try {
    await withDB(db, (c) => seedCatalog(c, school))
  } finally {
    await db.end()
  }
  await page.goto('/')
  await expect(page.getByRole('heading', { name: 'หลักสูตรแนะนำ' })).toBeVisible()
  await accessible(page)
  await page.getByRole('searchbox').fill('วิทยาศาสตร์')
  await page.getByRole('button', { name: 'ค้นหา' }).click()
  await expect(page).toHaveURL(/courses\?q=/)
  await page.getByLabel('ระดับชั้น').selectOption('ม.2')
  await page.getByLabel('กลุ่มสาระ').selectOption('วิทยาศาสตร์')
  await page.getByLabel('ผู้สอน').selectOption('ครูธนภัทร')
  await expect(page).toHaveURL(/instructor=/)
  await page.reload()
  await expect(page.getByRole('heading', { name: 'เปิดโลกดาราศาสตร์' }).first()).toBeVisible()
  await expect(page.getByText('สิ่งมีชีวิตและระบบนิเวศ')).toHaveCount(0)
  await accessible(page)
  await page
    .getByRole('link', { name: /เปิดโลกดาราศาสตร์/ })
    .first()
    .click()
  await expect(page.getByText('จุดประสงค์การเรียนรู้')).toBeVisible()
  await expect(page.getByText('10 ชั่วโมง')).toBeVisible()
  await expect(page.getByText('เกณฑ์การประเมิน')).toBeVisible()
  await expect(page.getByText('บันทึกนักดูดาว')).toBeVisible()
  await accessible(page)
  const detail = page.url()
  await page.goto('/courses?q=impossible-keyword-nonexistent')
  await expect(page.getByText('ไม่พบหลักสูตรที่ตรงกับการค้นหา')).toBeVisible()
  await page.getByRole('link', { name: 'ล้างตัวกรอง' }).click()
  await expect(page.getByRole('searchbox')).toHaveValue('')
  for (const path of ['/', '/courses', detail, '/about']) {
    await page.goto(path)
    await page.locator('html').evaluate((el) => (el.style.fontSize = '20px'))
    for (const width of [360, 390, 768, 1024, 1440]) {
      await page.setViewportSize({ width, height: 840 })
      expect(
        await page.evaluate(() => document.body.scrollWidth),
        path + ' at ' + width,
      ).toBeLessThanOrEqual(width)
    }
  }
  await page.setViewportSize({ width: 360, height: 840 })
  await page.getByLabel('เปิดเมนู').press('Enter')
  const homeLink = page.getByRole('navigation', { name: 'เมนูหลัก' }).getByRole('link', { name: 'หน้าแรก' })
  await expect(homeLink).toBeFocused()
  await page.keyboard.press('Escape')
  await expect(page.getByLabel('เปิดเมนู')).toBeFocused()
  await page.keyboard.press('Enter')
  await homeLink.press('Enter')
  await expect(page).toHaveURL(/\/$/)
  await page.getByRole('link', { name: /ทดลองเรียนฟรี/ }).click()
  await expect(page.getByLabel('เพิ่มจำนวนคน')).toBeVisible()
})
test('P8 public snapshots exclude drafts and private records, scoped edits and revocation', async ({
  page,
  request,
}) => {
  const { login, school } = await fixture()
  const teacher = await login('teacher'),
    admin = await login('admin'),
    student = await login('0001', page.request)
  const draft: Listing = {
    title: 'ทักษะทดลอง ' + school,
    grade: 'ม.2',
    subject: 'เทคโนโลยี',
    cover: 'code',
    instructor: 'ครูผู้สอน',
    hours: 4,
    featured: true,
    summary: 'อธิบายการทดลอง',
    goals: ['ตรวจผลได้'],
    units: ['เตรียมอุปกรณ์', 'บันทึกผล'],
    assessment: 'ผลงาน 100%',
  }
  await send(teacher, 'catalog', { action: 'create', draft: { ...draft, student_code: '0001' } }, 422)
  const { id } = await send(teacher, 'catalog', { action: 'create', draft })
  const publish = { action: 'publish', id, revision: 1, confirmed: true }
  await send(teacher, 'catalog', { ...publish, confirmed: false }, 422)
  expect((await page.goto('/portal/catalog'))?.status()).toBe(403)
  for (const actor of [student, await login('parent'), await login('registrar')])
    await send(actor, 'catalog', publish, 403)
  for (const actor of [await login('another'), await login('admin', undefined, true)])
    await send(actor, 'catalog', publish, 404)
  const path = '/courses/' + id
  expect((await request.get(path)).status()).toBe(404)
  expect(await (await request.get('/courses')).text()).not.toContain(draft.title)
  await send(teacher, 'catalog', publish)
  await send(teacher, 'catalog', {
    action: 'save',
    id,
    revision: 2,
    draft: { ...draft, title: 'PRIVATE-DRAFT-' + school },
  })
  await send(teacher, 'catalog', publish, 412)
  for (const url of ['/', '/courses', path]) {
    const r = await request.get(url)
    const html = await r.text()
    expect(html).toContain(draft.title)
    for (const privateField of [
      'PRIVATE-DRAFT-' + school,
      'student_code',
      'owner_id',
      'school_id',
      'password_hash',
      'นักเรียน 0001',
    ])
      expect(html).not.toContain(privateField)
    expect(r.headers()['cache-control']).toContain('no-store')
  }
  await send(admin, 'catalog', { action: 'unpublish', id, revision: 3 })
  expect((await request.get(path)).status()).toBe(404)
  expect(await (await request.get('/courses')).text()).not.toContain(draft.title)
})
test('P8 teacher saves and explicitly publishes from portal', async ({ page }) => {
  const { login, school } = await fixture()
  await login('teacher', page.request)
  await page.goto('/portal')
  await page.getByRole('link', { name: 'จัดการหลักสูตรสาธารณะ' }).click()
  const title = 'คณิตศาสตร์ ' + school
  for (const [name, value] of [
    ['ชื่อหลักสูตร', title],
    ['ระดับชั้น', 'ม.1'],
    ['กลุ่มสาระ', 'คณิตศาสตร์'],
    ['ชื่อผู้สอนที่ใช้แสดง', 'ครูปาล์ม'],
    ['คำอธิบาย', 'วัดระยะทาง'],
    ['จุดประสงค์', 'แปลงหน่วย'],
    ['หน่วยการเรียนรู้', 'การวัด\nการแปลงหน่วย'],
    ['เกณฑ์การประเมิน', 'ชิ้นงาน'],
  ])
    await page.getByLabel(name).fill(value)
  await page.getByText('บันทึกร่าง', { exact: true }).click()
  const publish = page.getByRole('button', { name: 'ยืนยันเผยแพร่' })
  await expect(publish).toBeDisabled()
  await page.getByLabel(/ตรวจข้อมูลทุกช่อง/).check()
  await publish.click()
  await page.getByRole('link', { name: /ดูฉบับสาธารณะ/ }).click()
  await expect(page.getByRole('heading', { name: title })).toBeVisible()
  await expect(page.getByText('2 หน่วย')).toBeVisible()
})
