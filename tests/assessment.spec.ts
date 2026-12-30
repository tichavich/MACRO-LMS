import { test, expect } from '@playwright/test'
import { science } from './content'
import { learning, send } from './support'
import { pool, withDB, change, rows, transaction } from '../src/lib/server/db'
import { checkRun } from '../src/worker/alerts'
import type { Exam } from '../src/lib/exam'
test('P15.5 timeout auto-scores the shuffled retake, keeps the old round and never re-locks C', async () => {
  const d = science(true)
  d.paper!.questions.pop()
  d.paper!.release = 'graded'
  d.paper!.shuffle = true
  d.paper!.mixOptions = true
  const f = await learning(false, true, 1, d)
  await f.complete()
  const p = f.players[0],
    student = f.ids[0]
  await p('start')
  await p('finish', { revision: 0 })
  await f.teach('grant', { student, revision: 1, reason: 'ทดสอบเครือข่าย' })
  await p('retake', { revision: 2 })
  const first: Exam = (await p('view')).exam
  for (const [index, q] of first.questions!.entries())
    await p('answer', {
      index,
      revision: index + 3,
      answer: q.options ? q.options.indexOf('การหลอมเหลว') : true,
    })
  const db = pool(process.env, true)
  try {
    await withDB(db, (c) =>
      transaction(
        c,
        async (c) => {
          const [r] = await rows(c, 'SELECT state FROM unit_run WHERE id=? FOR UPDATE', [f.run])
          const s = JSON.parse(r.state),
            end = Date.now() - 100
          s.people[student].quiz.end = end
          await change(c, 'UPDATE unit_run SET state=? WHERE id=?', [JSON.stringify(s), f.run])
          await change(
            c,
            'UPDATE quiz_attempt a JOIN run_enrollment e ON a.enrollment_id=e.id SET a.ends_ms=? WHERE e.run_id=?',
            [end, f.run],
          )
          for (let i = 0; i < 2; i++) await checkRun(c, f.run, new Date())
        },
        0,
      ),
    )
  } finally {
    await db.end()
  }
  const next = await p('view')
  expect(next.phase).toBe('C')
  expect(next.exam).toMatchObject({ total: 5, revision: 6, expired: true, questions: first.questions })
  expect(next.exam.decisions.at(-1).previous.total).toBe(0)
  expect((await f.teach('view')).analytics).toMatchObject({ expired: 1, checked: 1, average: 5 })
})
test('P15.5 reconcile teacher dashboard with a mixed-status class', async ({ page }) => {
  test.setTimeout(60000)
  const f = await learning(false, true, 5, science(true))
  await f.complete()
  for (const [i, p] of f.players.entries()) {
    const student = f.ids[i]
    await p('start')
    if (i === 4) {
      await p('incident', { revision: 0, reason: 'หน้าจอค้างระหว่างบันทึก' })
      continue
    }
    await p('answer', { index: 0, revision: 0, answer: i === 2 ? 0 : 1 })
    await p('answer', { index: 1, revision: 1, answer: i !== 1 })
    await p('answer', { index: 2, revision: 2, answer: 'อุณหภูมิของไอน้ำลดลง' })
    await p('finish', { revision: 3 })
    if (i === 3) continue
    await f.teach('markQuiz', {
      student,
      revision: 4,
      marks: [{ points: 5 - i, feedback: 'ทวนผลการทดลอง' }],
    })
    if (i < 2) await f.teach('releaseQuiz', { student, revision: 5 })
  }
  const report = (await f.teach('view')).analytics
  expect(report).toMatchObject({ checked: 3, average: 7.33 })
  expect(report.questions.map((q: { points: number }) => q.points)).toEqual([6, 9, 12])
  const parent = await f.login('parent')
  expect(JSON.stringify(await send(parent, 'childProgress', { id: f.ids[0] }))).not.toContain('หน้าจอค้าง')
  await f.login('teacher', page.request)
  await page.goto('/learn/' + f.run)
  const panel = page.locator('#analytics')
  await expect(panel).toContainText('7.33 / 10')
  if (process.env.P15_SHOTS) {
    await panel.screenshot({ path: process.env.P15_SHOTS + '/summary.png' })
    await panel.getByRole('tab', { name: 'รายข้อ' }).click()
    await panel.getByText('จำนวนคนที่เลือกแต่ละคำตอบ').first().click()
    await panel.screenshot({ path: process.env.P15_SHOTS + '/distribution.png' })
  }
})
