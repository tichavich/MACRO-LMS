import { test, expect } from '@playwright/test'
import { classroom, send } from './support'
import { paper, science } from './content'
import { checkScreen } from './learning-ui'
import { publicQuestions } from '../src/lib/design'
test('P14.3 reject invalid papers on save, including malformed keys and duplicate options', async () => {
  const f = await classroom()
  const design = science(true)
  const [q, b, t] = paper.questions
  for (const question of [
    { ...q, options: ['a'] },
    { ...q, options: ['a', ' a '] },
    { ...q, key: 3 },
    { ...q, key: -1 },
    { ...q, key: '0' },
    { ...b, key: 'false' },
    { ...t, rubric: ' ' },
    { ...t, points: 0 },
    { ...t, points: 0.5 },
    { ...b, points: 101 },
    { ...q, prompt: '' },
  ]) {
    await send(
      f.teacher,
      'design',
      { design: { ...design, paper: { ...paper, questions: [question] } } },
      422,
    )
  }
  for (const invalid of [
    { questions: [] },
    { minutes: 0 },
    { minutes: 181 },
    { release: 'any' },
    { questions: Array(31).fill(b) },
  ]) {
    await send(f.teacher, 'design', { design: { ...design, paper: { ...paper, ...invalid } } }, 422)
  }
  await send(f.teacher, 'design', { design: { ...design, quiz: false } }, 422)
  expect(await send(f.teacher, 'versions')).toHaveLength(1)
  expect(JSON.stringify(publicQuestions(paper))).not.toMatch(/key|rubric/)
})
test('P14.3 edit three kinds, reorder, preview without answers and persist exact paper', async ({
  page,
}) => {
  test.setTimeout(90000)
  page.setDefaultTimeout(8000)
  const f = await classroom(false, false, science())
  await f.login('teacher', page.request)
  await page.goto('/studio')
  await page.locator('#template').selectOption(f.version)
  await page.locator('#quiz').press('Space')
  const click = (name: string) => page.getByRole('button', { name, exact: true }).click()
  const save = page.getByRole('button', { name: 'บันทึกรุ่นใหม่' })
  await expect(save).toBeDisabled()
  await page.getByLabel('เวลา (นาที)').fill('12')
  await page.getByRole('combobox', { name: 'เปิดผล' }).selectOption('teacher')
  for (const name of ['เลือกคำตอบเดียว', 'ถูกหรือผิด', 'ตอบสั้น']) await click(name)
  for (const [i, q] of paper.questions.entries()) {
    await page.getByLabel('โจทย์ข้อ ' + (i + 1)).fill(q.prompt)
    await page.getByLabel('คะแนนข้อ ' + (i + 1)).fill(String(q.points))
    if (q.kind === 'choice') {
      await click('เพิ่มตัวเลือก')
      for (const [j, option] of q.options.entries())
        await page.getByLabel('ข้อ 1 ตัวเลือก ' + (j + 1), { exact: true }).fill(option)
      await page.getByLabel('เฉลยข้อ 1 ตัวเลือก 2').check()
    }
    if (q.kind === 'short') await page.getByLabel('แนวตรวจสำหรับครู').fill(q.rubric)
  }
  const last = page.getByLabel('ข้อ 1 ตัวเลือก 3', { exact: true })
  await last.fill('การหลอมเหลว')
  await expect(save).toBeDisabled()
  await last.fill('การระเหย')
  await page.getByLabel('คะแนนข้อ 1').fill('0')
  await expect(save).toBeDisabled()
  await page.getByLabel('คะแนนข้อ 1').fill('2')
  await expect(save).toBeEnabled()
  await click('เลื่อนขึ้นข้อ 3')
  await expect(page.getByLabel('โจทย์ข้อ 2')).toHaveValue(paper.questions[2].prompt)
  await click('เลื่อนลงข้อ 2')
  await page.locator('#quiz').click()
  await page.locator('#quiz').click()
  await click('ตัวอย่างมุมนักเรียน')
  const preview = page.getByRole('dialog')
  await expect(preview).toContainText(paper.questions[0].prompt)
  await expect(preview).not.toContainText(/แนวตรวจส่วนตัว|เฉลย/)
  await page.keyboard.press('Escape')
  await save.click()
  await expect(page.locator('p[role=status]')).toContainText('บันทึกรุ่น')
  expect((await send(f.teacher, 'versions'))[0].design.paper).toEqual(paper)
  if (process.env.P14_SHOTS)
    await page.screenshot({ path: process.env.P14_SHOTS + '/paper.png', fullPage: true })
  await checkScreen(page, 'paper')
  await page.setViewportSize({ width: 360, height: 740 })
  expect((await page.getByLabel('ข้อ 1 ตัวเลือก 1', { exact: true }).boundingBox())!.width).toBeGreaterThan(
    100,
  )
})
