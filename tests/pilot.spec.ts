import { test, expect, type Page } from '@playwright/test'
import { newSchool } from './new-school'
import { fixture, origin, send, mapping } from './support'
import AxeBuilder from '@axe-core/playwright'
import { readFile } from 'node:fs/promises'
async function submit(page: Page, label: string, values: string[]) {
  const button = page.getByRole('button', { name: label, exact: true })
  const fields = page
    .locator('form')
    .filter({ has: button })
    .locator('input:not([type=checkbox]),textarea')
  for (const [i, value] of values.entries()) await fields.nth(i).fill(value)
  await button.press('Enter')
}
for (const fresh of [false, true])
  test(
    fresh
      ? 'P10.5 T35 new school to registrar receipt without demo seed'
      : 'T32 T35 accessibility and complete browser pilot, no external APIs',
    async ({ page, browser }) => {
      test.setTimeout(90000)
      const { login, school, password } = fresh ? await newSchool() : await fixture()
      const studentContext = await browser.newContext({ viewport: { width: 360, height: 800 } })
      const student = await studentContext.newPage()
      const reg = await browser.newPage()
      const errors: string[] = []
      for (const p of [page, student, reg]) {
        p.on('pageerror', (e) => errors.push(e.message))
        await p.route('**/*', (route) =>
          route.request().url().startsWith(origin) ? route.continue() : route.abort(),
        )
      }
      await page.goto('/login')
      await submit(page, 'เข้าสู่ระบบ', [school + (fresh ? '-teacher' : '.teacher'), password])
      await page.getByRole('link', { name: 'ออกแบบหน่วย' }).click()
      await page.getByText('บันทึกรุ่นใหม่').click()
      await expect(page.getByRole('status')).toContainText('แล้ว')
      await page.getByText('4 เปิดสอน').click()
      await page.getByLabel('กำหนดส่ง').fill('2030-01-25')
      await page.getByText('เปิดสอนห้องนี้').click()
      await expect(page.getByText(/เปิดสอนสำเร็จ/)).toBeVisible()
      await page.getByText('กลับห้องของฉัน').click()
      await page.getByRole('link', { name: /เศษส่วน/ }).click()
      await expect(page.getByText('ภาพรวมห้องเรียน')).toBeVisible()
      await login('0001', student.request)
      await student.goto(page.url())
      await student.locator('html').evaluate((el) => (el.style.fontSize = '20px'))
      async function check() {
        for (const width of fresh ? [768, 1024, 1440, 360] : [360]) {
          if (fresh) await student.setViewportSize({ width, height: 800 })
          expect(await student.evaluate(() => document.body.scrollWidth)).toBeLessThanOrEqual(width)
        }
        await expect(student.getByRole('alert')).toHaveText('')
      }
      await student.getByText('เกณฑ์ประเมิน').press('Enter')
      await expect(student.getByText(/เข้าใจปริมาณ/)).toBeVisible()
      await student.getByText('อ่านแล้ว').press('Enter')
      await submit(student, 'ส่งคำถาม', ['เราจะแบ่งอาหารให้ทุกคนเท่ากันได้อย่างไร'])
      await submit(student, 'บันทึก K/W', ['เศษและส่วน', 'แบ่งอย่างไร'])
      await check()
      await expect(page.getByText(/เราจะแบ่งอาหาร/)).toBeVisible()
      await submit(page, 'เปิดโหวต', ['แบ่ง', 'เทียบ', 'ใช้จริง'])
      await student.getByText('แบ่ง · 0 เสียง', { exact: true }).click()
      await expect(page.getByText('แบ่ง · 1 เสียง', { exact: true })).toBeVisible()
      await page.getByText('ปิดโหวต').click()
      await page.getByText('ยืนยันโจทย์และจับคู่').click()
      await expect(page.getByText('ยืนยันโจทย์และจับคู่')).toBeHidden()
      await submit(page, 'รับรอง A1', ['พิจารณาจาก K/W'])
      await expect(student.getByText('ขั้นปัจจุบัน · A2')).toBeVisible()
      await check()
      for (const q of [1, 2, 3, 4]) await submit(student, 'ส่ง Q' + q, ['ตอบคำถามที่ ' + q])
      await expect(student.getByText('ขั้นปัจจุบัน · C')).toBeVisible()
      await check()
      await student.getByLabel('ผลงาน', { exact: true }).fill('ตารางคำนวณสูตรอาหาร')
      await student.getByLabel('สรุปด้วยคำตนเอง').fill('แบ่งส่วนเท่ากัน')
      await student.getByLabel('แหล่งอ้างอิง').fill('บทอ่าน')
      await student.getByLabel(/ตรวจคำตอบ/).check()
      await student.getByText('ส่งชิ้นงาน').click()
      await expect(student.getByText('ส่งแล้ว', { exact: true })).toBeVisible()
      await submit(student, 'บันทึก L', ['เข้าใจปริมาณ'])
      await submit(student, 'ยืนยันการนำเสนอ', ['นำเสนอในชั้นเรียน'])
      await check()
      await submit(page, 'รับรองงานทดแทน', ['ตรวจตัวอย่างสองชุด'])
      await submit(student, 'บันทึกสะท้อนคิด', ['แบ่งสูตร', 'วาดภาพ', 'การคำนวณ', 'ฝึกเพิ่ม', 'ครบแล้ว'])
      await submit(student, 'ส่ง O1', ['คำนวณส่วนผสม'])
      await submit(student, 'ส่ง O2', ['บ้าน', 'ครอบครัว', 'ทำอาหาร', 'แบ่งได้จริง'])
      await check()
      await submit(page, 'บันทึกผล O1', ['ผ่านตามเกณฑ์'])
      await submit(page, 'บันทึกผล O2', ['ผ่านตามเกณฑ์'])
      await submit(page, 'รับรองผล', ['80', '84', '90', '85', '90', '90', '90', '95'])
      await expect(student.getByText(/86.80/)).toBeVisible()
      await check()
      const violations = (await new AxeBuilder({ page: student }).analyze()).violations
      expect(violations.map((v) => v.id)).toEqual([])
      await page.getByText('ทะเบียน · ส่งออกผล').click()
      await page.getByText('พรีวิวคะแนน').click()
      await expect(page.getByText(/92% → 18.40/)).toBeVisible()
      await page.getByText('ยืนยันชุดส่งออก').click()
      await expect(page.getByText(/ดาวน์โหลด CSV/)).toBeVisible()
      await login('registrar', reg.request)
      await reg.goto(origin + '/portal')
      await reg.getByText('ทะเบียน · ตรวจยอดรายคน').click()
      const file = reg.waitForEvent('download')
      await reg.getByText(/ดาวน์โหลดชุด/).click()
      expect(await readFile(await (await file).path(), 'utf8')).toContain(
        '0001,OUTCOME-03,18.40,20.00,1',
      )
      await reg.getByLabel('สถานะปลายทาง').selectOption('ACCEPTED')
      await submit(reg, 'ยืนยันตรวจยอด', ['ตรวจรับ 1'])
      await expect(student.getByText(/ACCEPTED/)).toBeVisible()
      const run = page.url().split('/').pop()
      expect((await send(page.request, 'previewExport', { run, mapping })).lines).toHaveLength(0)
      const items = await send(reg.request, 'items')
      expect(items).toHaveLength(1)
      expect(items[0]).toMatchObject({ student_code: '0001', status: 'ACCEPTED', receipt: 'ตรวจรับ 1' })
      expect(errors).toEqual([])
      await reg.close()
      await studentContext.close()
    },
  )
