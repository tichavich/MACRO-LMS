import { test, expect } from '@playwright/test'
import { classroom, learning, send } from './support'
import { science } from './content'

test('T18–19 create from blank, preview, teach alongside fractions and copy independently', async ({
  page,
}) => {
  const f = await classroom(),
    d = science(),
    c = d.content!
  await f.login('teacher', page.request)
  await page.goto('/studio')
  const click = (name: string) => page.getByRole('button', { name, exact: true }).click()
  await click('สร้างหน่วยเปล่า')
  for (const key of ['title', 'prompt', 'alternative', 'rights', 'reading'] as const)
    await page.locator('#' + key).fill(d[key])
  await page.getByText('2 กระดานกิจกรรม').click()
  for (const [i, q] of c.quests.entries()) await page.locator('#instruction-' + i).fill(q.instruction)
  await click('เพิ่มคำใบ้ Q1')
  await page.getByLabel('คำใบ้ Q1 ระดับ 1', { exact: true }).fill(c.quests[0].hints[0])
  await page.locator('#work-name').fill(c.artifact.title)
  await page.locator('#work-task').fill(c.artifact.instruction)
  await page.getByText('3 เกณฑ์ประเมิน').click()
  for (const [i, x] of d.indicators.entries()) {
    await page.locator('#indicator-' + i).fill(x.name)
    await page.locator('#criterion-' + i).fill(x.criterion)
  }
  await click('ตัวอย่างมุมนักเรียน')
  const preview = page.getByRole('dialog')
  await expect(preview).toContainText(c.artifact.title)
  await expect(preview).not.toContainText(/เศษส่วน|ปรับสูตร/)
  await preview.getByText('คำใบ้ระดับ 1').first().click()
  await expect(preview.getByText(c.quests[0].hints[0])).toBeVisible()
  if (process.env.P14_SHOTS) await page.screenshot({ path: process.env.P14_SHOTS + '/preview.png' })
  await page.keyboard.press('Escape')
  await click('บันทึกรุ่นใหม่')
  await expect(page.locator('p[role=status]')).toContainText('บันทึกรุ่น')
  await page.getByText('4 เปิดสอน').click()
  await page.locator('#class').selectOption(f.rooms[1].id)
  await page.locator('#due').fill('2031-01-01')
  await click('เปิดสอนห้องนี้')
  await expect(page.locator('p[role=status]')).toContainText('เปิดสอนสำเร็จ')
  await click('คัดลอกเป็นหน่วยใหม่')
  await page.locator('#title').fill('หน่วยแยก')
  await click('บันทึกรุ่นใหม่')
  await expect(page.locator('p[role=status]')).toContainText('บันทึกรุ่น')
  expect(await send(f.teacher, 'versions')).toHaveLength(3)
  const runs = await send(f.teacher, 'runs')
  expect(runs[0].design.content.quests[0]).toEqual(c.quests[0])
  expect(runs.map((r: { design: { title: string } }) => r.design.title)).toEqual([
    d.title,
    f.design.title,
  ])
})
test('science learners see their instructions, hint limit and assignment', async ({ page }) => {
  const f = await learning(false, false, 1, science())
  await f.map()
  const p = f.players[0]
  await f.login('0001', page.request)
  await page.goto('/learn/' + f.run)
  await expect(page.getByText('บันทึกอุณหภูมิ 1')).toBeVisible()
  await page.getByRole('button', { name: 'คำใบ้' }).first().click()
  await expect(page.getByText('ดูระดับปรอท 1')).toBeVisible()
  await p('hint', { q: 1, level: 2 }, 403)
  for (const q of [1, 2, 3, 4]) await p('quest', { q, text: 'ทดลอง ' + q })
  await page.reload()
  await expect(page.getByText(/รายงานสถานะน้ำ/).first()).toBeVisible()
  await expect(page.locator('body')).not.toContainText(/เศษส่วน|ปรับสูตร/)
})
