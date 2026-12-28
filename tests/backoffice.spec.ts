import { test, expect, type Page } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'
import { pool } from '../src/lib/server/db'
import { fixture, classroom, send } from './support'

async function accessible(page: Page) {
  const result = await new AxeBuilder({ page }).analyze()
  expect(result.violations.map((v) => [v.id, v.nodes.map((n) => n.target)])).toEqual([])
}
async function fitsScreen(page: Page) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
}
test('P9 teacher accessibility, roster, mobile navigation and design validation', async ({ page }) => {
  test.setTimeout(60000)
  const { login } = await classroom()
  await login('teacher', page.request)
  await page.goto('/portal')
  await expect(page.getByText('5 คน', { exact: true })).toBeVisible()
  await expect(page.getByRole('link', { name: 'นำเข้ารายชื่อ' })).toHaveCount(0)
  await accessible(page)
  await page.getByRole('button', { name: 'รายชื่อ' }).first().click()
  const dialog = page.getByRole('dialog')
  await dialog.getByRole('searchbox').fill('0002')
  await expect(dialog.getByText('นักเรียน 0002')).toBeVisible()
  await expect(dialog.getByText('นักเรียน 0001')).toHaveCount(0)
  await expect(dialog.getByRole('button', { name: 'ระงับ' })).toHaveCount(0)
  await page.keyboard.press('Escape')
  await expect(dialog).toBeHidden()
  await page.getByLabel('ใช้โหมดมืด').click()
  await page.reload()
  await expect(page.getByLabel('ใช้โหมดสว่าง')).toBeVisible()
  await expect(page.getByText('5 คน', { exact: true })).toBeVisible()
  await accessible(page)
  await page.setViewportSize({ width: 360, height: 800 })
  await fitsScreen(page)
  await page.getByLabel('เปิดหรือปิดเมนู').click()
  await dialog.getByRole('link', { name: 'สร้างหน่วยการเรียนรู้' }).click()
  await expect(dialog).toBeHidden()
  await expect(page.getByLabel('ชื่อหน่วย')).toBeVisible()
  await fitsScreen(page)
  await page.getByRole('tab', { name: /เกณฑ์ประเมิน/ }).click()
  await page.getByLabel('ประเมิน I1 ใน O1').click()
  await expect(page.getByText('O1 ขาด I1')).toBeVisible()
  await page.getByLabel('ประเมิน I1 ใน O1').click()
  await expect(page.getByText('O1 ขาด I1')).toBeHidden()
  await page.getByLabel('เปิดหรือปิดเมนู').click()
  await dialog.getByRole('link', { name: 'เว็บไซต์โรงเรียน' }).click()
  await expect(page.locator('html')).not.toHaveClass(/dark/)
  await expect(page.locator('.staff')).toHaveCount(0)
})
test('P9 admin permissions table, pagination and suspension confirmation', async ({ page }) => {
  const { login } = await fixture()
  await login('admin', page.request)
  await page.goto('/portal?view=rights')
  const rights = page.getByRole('table', { name: 'สิทธิ์' })
  await expect(rights.locator('tbody tr')).toHaveCount(8)
  await accessible(page)
  await page.getByLabel('หน้าถัดไป').click()
  await expect(page.getByLabel('หน้าถัดไป')).toBeDisabled()
  await page.getByLabel('กรองสิทธิ์').selectOption('นักเรียน')
  await expect(rights.locator('tbody tr')).toHaveCount(6)
  await page.getByLabel('ค้นหาสิทธิ์').fill('0003')
  await expect(rights.locator('tbody tr')).toHaveCount(1)
  await page.getByRole('link', { name: 'ห้องเรียนและรายชื่อ' }).click()
  await page.getByRole('button', { name: 'รายชื่อ' }).first().click()
  const dialog = page.getByRole('dialog')
  await dialog.getByRole('searchbox').fill('0001')
  await dialog.getByRole('button', { name: 'ออกรหัส' }).click()
  await expect(dialog.getByRole('status')).toContainText('รหัสเชิญ')
  await dialog.getByRole('button', { name: 'ระงับ' }).click()
  await dialog.getByText('ยกเลิก').click()
  await expect(dialog.getByText('นักเรียน 0001')).toBeVisible()
  await dialog.getByRole('button', { name: 'ระงับ' }).click()
  await dialog.getByRole('button', { name: 'ยืนยันระงับ', exact: true }).click()
  await expect(dialog.getByText('นักเรียน 0001')).toHaveCount(0)
  await expect(page.getByText('ระงับบัญชีแล้ว')).toBeVisible()
})
test('P9 registrar CSV validation, changed preview and committed enrollment', async ({ page }) => {
  const { login, school } = await fixture()
  const registrar = await login('registrar', page.request)
  await page.goto('/portal?view=import')
  await expect(page.getByRole('link', { name: /หลักสูตร|สิทธิ์ในโรงเรียน/ })).toHaveCount(0)
  const csv = page.getByLabel('เนื้อหา CSV')
  const inspect = page.getByRole('button', { name: 'ตรวจข้อมูล' })
  await csv.fill('bad header')
  await inspect.click()
  await expect(csv).toHaveAttribute('aria-invalid', 'true')
  const body =
    'school_code,term_code,offering_code,class_code,student_code,display_name,enrollment_status\n' +
    school +
    ',2569-1,MATH101,M1-3,0010,รายชื่อใหม่,ACTIVE'
  await page
    .getByLabel('ไฟล์ CSV')
    .setInputFiles({ name: 'students.csv', mimeType: 'text/csv', buffer: Buffer.from(body) })
  await expect(csv).toHaveValue(body)
  await accessible(page)
  await inspect.click()
  const confirm = page.getByRole('button', { name: 'ยืนยันนำเข้า' })
  await expect(confirm).toBeVisible()
  await csv.fill(body.replace('รายชื่อใหม่', 'รายชื่อแก้ไข'))
  await expect(confirm).toHaveCount(0)
  await inspect.click()
  await confirm.click()
  await expect(csv).toHaveValue('')
  const { rooms } = await send(registrar, 'home')
  expect(await send(registrar, 'roster', { id: rooms[1].id })).toContainEqual(
    expect.objectContaining({ display_name: 'รายชื่อแก้ไข' }),
  )
  await page.goto('/portal?view=rights')
  await expect(page.getByRole('heading', { name: 'ภาพรวมงานทะเบียน' })).toBeVisible()
  await expect(page.getByText('รายงานสิทธิ์ในโรงเรียน')).toHaveCount(0)
})
test('P9 enrollment chart loads up to five rooms per page including empty rooms', async ({ page }) => {
  const { login } = await fixture()
  const admin = await login('admin', page.request)
  const { a } = await send(admin, 'home')
  const db = pool(process.env, true)
  try {
    for (let i = 4; i <= 7; i++)
      await db.execute(
        "INSERT INTO course_class(school_id,term_code,offering_code,class_code) VALUES (?,'2569-1','MATH101',?)",
        [a.school_id, 'M1-' + i],
      )
  } finally {
    await db.end()
  }
  const counts: string[] = []
  page.on('request', (r) => {
    if (r.url().endsWith('/api/v1/roster')) counts.push(r.postDataJSON().id)
  })
  await page.setViewportSize({ width: 768, height: 950 })
  await page.goto('/portal')
  await expect(page.getByText('5 คน', { exact: true })).toBeVisible()
  await expect(page.locator('[data-chart] svg path').first()).toBeAttached()
  expect(counts).toHaveLength(5)
  await fitsScreen(page)
  await page.getByLabel('ดูกลุ่มห้องถัดไป').click()
  await expect(page.getByText('M1-7 · MATH101')).toBeVisible()
  await expect(page.getByText('0 คน', { exact: true })).toBeVisible()
  expect(new Set(counts).size).toBe(6)
  await page.getByLabel('ดูกลุ่มห้องก่อนหน้า').click()
  await expect(page.getByText('5 คน', { exact: true })).toBeVisible()
})
