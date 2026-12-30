import { test, expect } from '@playwright/test'
import { learning, play, send } from './support'
import { science } from './content'
import { checkScreen } from './learning-ui'
import type { ExamSummary } from '../src/lib/exam'

test('P15.4 dashboard separates pending, unanswered and latest rounds without private responses', async ({
  page,
}) => {
  test.setTimeout(90000)
  page.setDefaultTimeout(10000)
  const f = await learning(false, true, 2, science(true))
  await f.complete()
  const [p, other] = f.players,
    student = f.ids[0]
  const summary = async (): Promise<ExamSummary> => (await f.teach('view', { student })).analytics
  expect((await summary()).average).toBeNull()
  await p('start')
  await p('answer', { revision: 0, index: 0, answer: 1 })
  await p('answer', { revision: 1, index: 2, answer: 'คำตอบส่วนบุคคล' })
  await p('finish', { revision: 2 })
  await other('start')
  await other('incident', { revision: 0, reason: 'บันทึกเหตุส่วนตัว' })
  const pending = await summary()
  expect(pending.people).toHaveLength(5)
  expect(pending.people[0].status).toBe('pending')
  expect(pending.people[1].incident).toBe(true)
  expect(pending.average).toBeNull()
  expect(pending.questions[1]).toMatchObject({ seen: 1, checked: 1, blank: 1 })
  expect(pending.questions[2].checked).toBe(0)
  expect(JSON.stringify(pending)).not.toMatch(/คำตอบส่วนบุคคล|บันทึกเหตุส่วนตัว|แนวตรวจ/)
  await f.teach('markQuiz', { student, revision: 3, marks: [{ points: 4, feedback: 'ทวน' }] })
  expect((await summary()).average).toBe(6)
  await f.teach('releaseQuiz', { student, revision: 4 })
  await f.teach('grant', { student, revision: 5, reason: 'ทดสอบ' })
  await p('retake', { revision: 6 })
  expect((await summary()).checked).toBe(0)
  await p('finish', { revision: 7 })
  await f.teach('markQuiz', { student, revision: 8, marks: [{ points: 0, feedback: 'ฝึกเพิ่ม' }] })
  const final = await summary()
  expect(final).toMatchObject({ average: 0, checked: 1 })
  expect(final.questions[0]).toMatchObject({ seen: 1, blank: 1, points: 0 })
  expect(final.people[0]).toMatchObject({ round: 2, status: 'graded', score: 0 })
  expect((await p('view', { analytics: true })).analytics).toBeUndefined()
  await play(await f.login('teacher', undefined, true), f.run)('view', {}, 403)
  expect(
    JSON.stringify(await send(await f.login('parent'), 'childProgress', { id: student })),
  ).not.toMatch(/analytics|เฉลี่ย|incident/)
  await f.login('teacher', page.request)
  await page.goto('/learn/' + f.run)
  const dashboard = page.locator('#analytics')
  await expect(dashboard).toContainText('ค่าเฉลี่ยจาก 1 คน')
  if (process.env.P15_SHOTS)
    await dashboard.screenshot({ path: process.env.P15_SHOTS + '/dashboard.png' })
  await dashboard.getByLabel('กรองสถานะสอบ').selectOption('incident')
  await expect(dashboard).toContainText('แสดง 1 คน')
  await dashboard.getByRole('tab', { name: 'รายข้อ' }).click()
  await dashboard.getByText('จำนวนคนที่เลือกแต่ละคำตอบ').first().click()
  await expect(dashboard.getByText('การหลอมเหลว', { exact: true })).toBeVisible()
  if (process.env.P15_SHOTS) await dashboard.screenshot({ path: process.env.P15_SHOTS + '/items.png' })
  await checkScreen(page, 'dashboard')
  await dashboard.getByRole('tab', { name: 'รายคน' }).click()
  await dashboard.getByRole('button', { name: /ดูรอบสอบ.*0002/ }).click()
  await expect(page.locator('#student')).toHaveValue(f.ids[1])
  await expect(page.locator('#quiz')).toBeFocused()
})

test('P15.4 realigns shuffled selections and denominators by source and original choice', async () => {
  const d = science(true)
  d.paper = {
    minutes: 10,
    release: 'graded',
    shuffle: true,
    mixOptions: true,
    draw: 2,
    questions: Array.from({ length: 5 }, (_, i) => ({
      kind: 'choice',
      points: 2,
      key: 1,
      prompt: 'ข้อ ' + i,
      options: ['ตัวแรก', 'ตัวสอง', 'ตัวสาม'],
    })),
  }
  const f = await learning(false, true, 3, d)
  await f.complete()
  const counts = Array(5).fill(0)
  for (const p of f.players) {
    await p('start')
    const { exam } = await p('view')
    for (const [i, q] of exam.questions.entries()) {
      counts[Number(q.prompt.slice(-1))]++
      await p('answer', { revision: i, index: i, answer: q.options.indexOf('ตัวสอง') })
    }
    await p('finish', { revision: 2 })
  }
  const summary: ExamSummary = (await f.teach('view')).analytics
  expect(summary.average).toBe(4)
  expect(summary.questions.map((q) => q.seen)).toEqual(counts)
  expect(summary.questions.map((q) => q.choices[1].count)).toEqual(counts)
  expect(summary.questions.map((q) => q.points)).toEqual(counts.map((n) => n * 2))
})
