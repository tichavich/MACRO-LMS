import { test, expect } from '@playwright/test'
import { graded, learning, send } from './support'
import { change, pool, withDB } from '../src/lib/server/db'
import { checkScreen } from './learning-ui'
test.use({ timezoneId: 'America/Los_Angeles' })
test('P13.2 accessibility, multiple rooms and subjects, earliest actionable after refresh', async ({
  page,
}) => {
  const f = await learning()
  const classId = f.rooms[1].id
  const db = pool(process.env, true)
  try {
    await withDB(db, async (c) => {
      await change(
        c,
        'INSERT INTO class_member(school_id,class_id,member_id) SELECT school_id,?,id FROM school_member WHERE id=?',
        [classId, f.ids[0]],
      )
      await change(c, "UPDATE course_class SET offering_code='SCI101' WHERE id=?", [classId])
    })
  } finally {
    await db.end()
  }
  async function add(title: string, due: string) {
    const { id: version } = await send(f.teacher, 'design', { design: { ...f.design, title } })
    return (await send(f.teacher, 'open', { classId, version, due })).id
  }
  await add('สำรวจสภาพอากาศ', '2031-01-07')
  const id = await add('น้ำเปลี่ยนสถานะได้อย่างไร', '2031-01-01')
  await f.login('0001', page.request)
  await page.goto('/portal')
  const next = page.getByRole('link', { name: 'เรียนต่อ' })
  await expect(next).toHaveAttribute('href', '/learn/' + id)
  await page.reload()
  await expect(next).toHaveAttribute('href', '/learn/' + id)
  await expect(page.getByText('กำหนดส่ง 1 ม.ค. 2574')).toBeVisible()
  const cards = page.getByRole('link', { name: /เปิดหน่วย/ })
  await expect(cards).toHaveCount(3)
  await expect(page.getByText(/SCI101/).first()).toBeVisible()
  await page.getByRole('button', { name: /รอครูหรือเพื่อน/ }).click()
  await expect(cards).toHaveCount(1)
  await expect(cards).toHaveAttribute('href', '/learn/' + f.run)
  await page.getByRole('button', { name: 'แสดงทั้งหมด' }).click()
  await checkScreen(page, 'student')
  await next.click()
  await expect(page).toHaveURL('/learn/' + id)
})
test('P13.2 empty, retry loading and only A2 has a quest percentage', async ({ page }) => {
  const f = await learning()
  await f.login('0006', page.request)
  await page.goto('/portal')
  await expect(page.getByText('ยังไม่มีหน่วยที่เปิดสอน')).toBeVisible()
  await f.map()
  for (const q of [1, 2, 4]) await f.players[0]('quest', { q, text: 'งานของฉัน' })
  await f.login('0001', page.request)
  await page.route(
    '**/api/v1/myProgress',
    (r) => r.fulfill({ status: 503, json: { message: 'ขัดข้อง' } }),
    { times: 1 },
  )
  await page.reload()
  await page.getByRole('button', { name: 'ลองอีกครั้ง' }).click()
  await expect(page.getByText(/ภารกิจ 75%/)).toBeVisible()
  await f.players[0]('quest', { q: 3, text: 'งานของฉัน' })
  await page.getByRole('button', { name: 'อัปเดต' }).click()
  await expect(page.getByText(/C · สร้างชิ้นงาน/).first()).toBeVisible()
  await expect(page.getByText(/100%/)).toHaveCount(0)
})
test('P13.2 completed unit opens results', async ({ page }) => {
  const f = await graded()
  await f.login('0001', page.request)
  await page.goto('/portal')
  await expect(page.getByRole('link', { name: /ดูผล/ })).toHaveAttribute('href', '/learn/' + f.run)
  await expect(page.getByRole('link', { name: 'เรียนต่อ' })).toHaveCount(0)
})
