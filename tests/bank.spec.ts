import { expect, test } from '@playwright/test'
import { classroom, send } from './support'
import { science, paper } from './content'
import AxeBuilder from '@axe-core/playwright'

test('P15.1 private scoped bank, validation, search, paging and restore without duplicates', async () => {
  const f = await classroom(),
    load = { action: 'list' },
    q = paper.questions[0],
    save = { action: 'save', question: q }
  for (const name of ['0001', 'parent', 'admin', 'registrar']) {
    const client = await f.login(name)
    await send(client, 'bank', load, 403)
    await send(client, 'bank', save, 403)
  }
  const { id } = await send(f.teacher, 'bank', save)
  expect(await send(f.teacher, 'bank', save)).toEqual({ id })
  await send(f.teacher, 'bank', { ...save, question: { ...q, key: 5 } }, 422)
  for (const other of [await f.login('assistant'), await f.login('teacher', undefined, true)]) {
    expect((await send(other, 'bank', load)).items).toEqual([])
    await send(other, 'bank', { action: 'archive', id }, 403)
  }
  for (let i = 0; i < 11; i++)
    await send(f.teacher, 'bank', { ...save, question: { ...q, prompt: 'ข้อที่ ' + i } })
  const first = await send(f.teacher, 'bank', load)
  expect(first.items).toHaveLength(10)
  expect(first.more).toBe(true)
  expect((await send(f.teacher, 'bank', { ...load, before: first.items.at(-1).id })).items).toHaveLength(
    2,
  )
  expect((await send(f.teacher, 'bank', { ...load, search: 'น้ำแข็ง' })).items).toEqual([
    { id, question: q },
  ])
  await send(f.teacher, 'bank', { action: 'archive', id })
  expect((await send(f.teacher, 'bank', { ...load, search: 'น้ำแข็ง' })).items).toEqual([])
  expect(await send(f.teacher, 'bank', save)).toEqual({ id })
})
test('P15.1 reuse and edit an independent question from Studio', async ({ page }) => {
  page.setDefaultTimeout(8000)
  const f = await classroom(false, true, science(true))
  await f.login('teacher', page.request)
  await page.goto('/studio')
  await page.locator('#template').selectOption(f.version)
  const click = (name: string) => page.getByRole('button', { name, exact: true }).click()
  await click('บันทึกข้อ 1 เข้าคลัง')
  await expect(page.getByText('บันทึกเข้าคลังแล้ว')).toBeVisible()
  await click('คลังข้อสอบของฉัน')
  await page.getByLabel('ค้นหาโจทย์').fill('น้ำแข็ง')
  await click('ค้นหา')
  const dialog = page.getByRole('dialog')
  await expect(dialog.getByText(paper.questions[0].prompt)).toBeVisible()
  await dialog.getByText('ตรวจรายละเอียด').click()
  await page.setViewportSize({ width: 360, height: 800 })
  expect(await dialog.evaluate((el) => el.scrollWidth <= el.clientWidth + 1)).toBe(true)
  expect((await new AxeBuilder({ page }).analyze()).violations.map((x) => x.id)).toEqual([])
  if (process.env.P15_SHOTS) await page.screenshot({ path: process.env.P15_SHOTS + '/bank.png' })
  await click('เพิ่มลงชุดนี้')
  await page.getByLabel('โจทย์ข้อ 4').fill('สำเนาใหม่')
  await click('บันทึกรุ่นใหม่')
  await expect(page.locator('p[role=status]')).toContainText('บันทึกรุ่น')
  const original = paper.questions[0]
  expect((await send(f.teacher, 'bank', { action: 'list' })).items[0].question).toEqual(original)
  const [copy, old] = await send(f.teacher, 'versions')
  expect(copy.design.paper.questions[3]).toEqual({ ...original, prompt: 'สำเนาใหม่' })
  expect(old.design.paper).toEqual(paper)
})
