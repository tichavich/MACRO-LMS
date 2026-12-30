import { test, expect } from '@playwright/test'
import { science, paper } from './content'
import { classroom, send, learning, play } from './support'
import { selectOrder, ordered } from '../src/lib/server/order'
import type { Exam } from '../src/lib/exam'

test('P15.2 deterministic remapping, P14 fallback and fair draws', async () => {
  const mixed = { ...paper, shuffle: true, mixOptions: true }
  const order = selectOrder(mixed, () => 0)
  expect(order.map((q) => q.source)).toEqual([1, 2, 0])
  expect(ordered(mixed, JSON.stringify(order)).questions[2]).toMatchObject({
    options: ['การหลอมเหลว', 'การระเหย', 'การแข็งตัว'],
    key: 0,
  })
  expect(ordered(paper, null)).toEqual(paper)
  const f = await classroom()
  for (const draw of [0, 1, 2, 4, 1.5])
    await send(f.teacher, 'design', { design: { ...science(true), paper: { ...mixed, draw } } }, 422)
})
test('P15.2 persisted selection, no key leak and exact grading after reconnect', async () => {
  const d = science(true)
  d.paper = {
    ...paper,
    release: 'graded',
    shuffle: true,
    mixOptions: true,
    draw: 4,
    questions: Array.from({ length: 7 }, (_, i) => ({
      kind: 'choice',
      prompt: 'ทดลอง ' + i,
      options: ['ก', 'ข', 'ค'],
      key: i % 3,
      points: 2,
    })),
  }
  const f = await learning(false, true, 2, d)
  await f.complete()
  for (const [n, p] of f.players.entries()) {
    expect((await p('view')).exam).toMatchObject({ count: 4, maximum: 8, status: 'ready' })
    await p('start')
    const active: Exam = (await p('view')).exam
    expect(JSON.stringify(active)).not.toMatch(/key|rubric|source|question_order/)
    expect(new Set(active.questions!.map((q) => q.prompt)).size).toBe(4)
    const other = play(await f.login('000' + (n + 1)), f.run)
    await other('start')
    expect((await other('view')).exam.questions).toEqual(active.questions)
    await other('answer', { index: 4, revision: 0, answer: 0 }, 422)
    for (const [index, q] of active.questions!.entries()) {
      const answer = q.options!.indexOf(['ก', 'ข', 'ค'][Number(q.prompt.split(' ')[1]) % 3])
      await other('answer', { revision: index, index, answer })
    }
    await p('finish', { revision: 4 })
    expect((await p('view')).exam.total).toBe(8)
    expect((await f.teach('view', { student: f.ids[n] })).exam.questions).toEqual(active.questions)
  }
})
test('P15.2 teacher configures random subset and option order in Studio', async ({ page }) => {
  page.setDefaultTimeout(10000)
  const f = await classroom(false, true, science(true))
  await f.login('teacher', page.request)
  await page.goto('/studio')
  await page.locator('#template').selectOption(f.version)
  await page.locator('#shuffle').click()
  await page.locator('#mix').click()
  await page.getByLabel('จำนวนข้อที่สุ่มจากชุดนี้').fill('2')
  const save = page.getByRole('button', { name: 'บันทึกรุ่นใหม่' })
  await expect(save).toBeDisabled()
  for (const i of [2, 3]) await page.getByLabel('คะแนนข้อ ' + i).fill('2')
  await save.click()
  await expect(page.locator('p[role=status]')).toContainText('บันทึกรุ่น')
  expect((await send(f.teacher, 'versions'))[0].design.paper).toMatchObject({
    shuffle: true,
    mixOptions: true,
    draw: 2,
  })
  if (process.env.P15_SHOTS)
    await page
      .getByRole('region', { name: 'แบบทดสอบท้าย A2' })
      .screenshot({ path: process.env.P15_SHOTS + '/shuffle.png' })
})
