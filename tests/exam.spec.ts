import { test, expect } from '@playwright/test'
import { learning, play, send } from './support'
import { science } from './content'
import { pool, withDB, change, rows, transaction } from '../src/lib/server/db'
import { execFileSync } from 'node:child_process'
import { checkScreen } from './learning-ui'

test('T23 one attempt across sessions, stale edit, same-key submit, teacher-only marking and release', async () => {
  const f = await learning(false, true, 2, science(true))
  const [p, other] = f.players,
    student = f.ids[0]
  await p('start', {}, 409)
  await f.complete()
  const again = play(await f.login('0001'), f.run)
  await Promise.all([p('start'), again('start')])
  const first = (await p('view')).exam
  expect(first.end - first.now).toBeGreaterThan(710000)
  expect(JSON.stringify(first)).not.toMatch(/rubric|key|แนวตรวจ/)
  await p('answer', { index: 0, answer: 4, revision: 0 }, 422)
  await p('answer', { index: 0, answer: 1, revision: 0 })
  await again('answer', { index: 0, answer: 2, revision: 0 }, 409)
  await again('answer', { index: 1, answer: 'true', revision: 1 }, 422)
  await again('answer', { index: 1, answer: true, revision: 1 })
  await p('answer', { index: 2, answer: 'ไอน้ำเย็นลง', revision: 2 })
  expect((await again('view')).exam).toMatchObject({ end: first.end, answers: [1, true, 'ไอน้ำเย็นลง'] })
  expect((await other('view', { student })).exam.answers).toBeUndefined()
  await p('markQuiz', { student, revision: 3 }, 403)
  await f.teach('answer', { student, index: 0, answer: 2, revision: 3 }, 403)
  await again('finish', { revision: 2 }, 409)
  const results = await Promise.all(
    [p, again].map((tab) => tab('finish', { revision: 3 }, 200, 'same-request-1')),
  )
  expect(results[0]).toEqual(results[1])
  await p('finish', { revision: 3 }, 409)
  await p('start', {}, 409)
  const after = await p('view')
  expect(after.phase).toBe('C')
  expect(after.exam.status).toBe('pending')
  expect(after.p.quiz).toEqual({ end: first.end, answer: '', done: true })
  const mark = { student, revision: 4, marks: [{ points: 4, feedback: 'ขยายเหตุผล' }] }
  await f.teach('releaseQuiz', mark, 409)
  await f.teach('markQuiz', { ...mark, marks: [{ points: 6, feedback: 'เกิน' }] }, 422)
  await f.teach('markQuiz', mark)
  await f.teach('markQuiz', mark, 409)
  const graded = await p('view')
  expect(graded.exam.status).toBe('graded')
  for (const data of [
    after,
    graded,
    await send(await f.login('parent'), 'childProgress', { id: student }),
    await send(f.clients[0], 'myProgress'),
  ]) {
    expect(JSON.stringify(data)).not.toMatch(/แนวตรวจส่วนตัว|ขยายเหตุผล|"keys"|"marks"|"rubric"/)
  }
  expect((await f.teach('view', { student })).exam.total).toBe(9)
  await f.teach('releaseQuiz', { student, revision: 5 })
  const released = (await p('view')).exam
  expect(released).toMatchObject({ status: 'released', total: 9, keys: [1, true, null] })
  expect(released.marks[2]).toEqual(mark.marks[0])
  expect(released.rubrics).toBeUndefined()
  await f.teach('releaseQuiz', { student, revision: 5 }, 409)
})

for (const worker of [true, false])
  test(
    'T23 timeout with last saved answers via ' + (worker ? 'worker while browser closed' : 'next view'),
    async ({ page }) => {
      const d = science(true)
      d.paper!.questions.pop()
      d.paper!.release = 'graded'
      const f = await learning(false, true, 1, d)
      await f.complete()
      const [p] = f.players
      await p('start')
      await p('answer', { revision: 0, index: 0, answer: 1 })
      const db = pool(process.env, true)
      try {
        const end = Date.now() - 1000
        await withDB(db, (c) =>
          transaction(
            c,
            async (c) => {
              const [r] = await rows(c, 'SELECT state FROM unit_run WHERE id=? FOR UPDATE', [f.run])
              const s = JSON.parse(r.state)
              s.people[f.ids[0]].quiz.end = end
              await change(c, 'UPDATE unit_run SET state=? WHERE id=?', [JSON.stringify(s), f.run])
              await change(
                c,
                'UPDATE quiz_attempt a JOIN run_enrollment e ON a.enrollment_id=e.id SET a.ends_ms=? WHERE e.run_id=?',
                [end, f.run],
              )
            },
            0,
          ),
        )
        await p('answer', { revision: 1, index: 1, answer: true }, 409)
        if (worker) {
          execFileSync(process.execPath, ['src/worker/index.ts', '--once'], {
            env: { ...process.env, DB_NAME: process.env.TEST_DB_NAME },
          })
          const attempts = await withDB(db, (c) =>
            rows(
              c,
              'SELECT a.closed_ms FROM quiz_attempt a JOIN run_enrollment e ON a.enrollment_id=e.id WHERE e.run_id=?',
              [f.run],
            ),
          )
          expect(attempts.map((a) => Number(a.closed_ms))).toEqual([end])
        }
        const v = await p('view')
        expect(v.phase).toBe('C')
        expect(v.exam).toMatchObject({
          total: 2,
          expired: true,
          status: 'released',
          answers: [1, null],
          revision: 2,
        })
        await p('finish', { revision: 2 }, 409)
        await f.login('0001', page.request)
        await page.goto('/learn/' + f.run)
        await expect(page.locator('#quiz [role=status]')).toContainText('หมดเวลาแล้ว')
      } finally {
        await db.end()
      }
    },
  )

test('T23 keyboard, two tabs, offline recovery, written feedback and release from teacher console', async ({
  page,
  context,
  browser,
}) => {
  test.setTimeout(90000)
  page.setDefaultTimeout(8000)
  const f = await learning(false, true, 1, science(true))
  await f.complete()
  await f.login('0001', page.request)
  const path = '/learn/' + f.run
  await page.goto(path)
  const quiz = page.locator('#quiz')
  await page.getByText('ไปทำงานต่อ').press('Enter')
  const start = quiz.getByText('เริ่มสอบ 12 นาที')
  await expect(start).toBeFocused()
  await start.press('Enter')
  await expect(quiz.getByRole('timer')).toBeVisible()
  await quiz.getByLabel('การหลอมเหลว').check()
  await quiz.getByText('บันทึกข้อ 1', { exact: true }).click()
  await expect(quiz).toContainText('บันทึกแล้ว 1 จาก')
  const tab = await context.newPage()
  await tab.goto(path)
  await expect(tab.getByLabel('การหลอมเหลว')).toBeChecked()
  await context.setOffline(true)
  await quiz.getByLabel('คำตอบข้อ 3').fill('ไอน้ำจึงควบแน่น')
  await quiz.getByText('บันทึกข้อ 3', { exact: true }).click()
  await expect(quiz).toContainText('ยังยืนยันการบันทึกไม่ได้')
  await context.setOffline(false)
  await quiz.getByText('บันทึกข้อ 3', { exact: true }).click()
  await expect(quiz).toContainText('บันทึกแล้ว 2 จาก')
  await tab.close()
  await page.reload()
  await expect(quiz.getByLabel('คำตอบข้อ 3')).toHaveValue('ไอน้ำจึงควบแน่น')
  await quiz.getByRole('radio', { name: 'ถูก', exact: true }).check()
  await quiz.getByText('บันทึกข้อ 2', { exact: true }).click()
  await expect(quiz).toContainText('บันทึกแล้ว 3 จาก')
  if (process.env.P14_SHOTS) await quiz.screenshot({ path: process.env.P14_SHOTS + '/exam.png' })
  await checkScreen(page, 'exam')
  await quiz.getByText('ส่งข้อสอบ', { exact: true }).click()
  await expect(quiz).toContainText('ส่งแล้ว · รอตรวจ')
  const teacher = await browser.newPage()
  await f.login('teacher', teacher.request)
  await teacher.goto(path)
  const t = teacher.locator('#quiz')
  await expect(t).toContainText('แนวตรวจส่วนตัว')
  await t.getByLabel('คะแนนข้อ 3').fill('4')
  await t.getByLabel('ข้อเสนอแนะข้อ 3').fill('อธิบายอุณหภูมิเพิ่มเติม')
  if (process.env.P14_SHOTS) await t.screenshot({ path: process.env.P14_SHOTS + '/mark.png' })
  await t.getByText('ยืนยันผลตรวจ').click()
  await expect(t).toContainText('ได้ 9 / 10 คะแนน')
  await page.reload()
  await expect(quiz).toContainText('รอครูเปิดผล')
  await expect(quiz).not.toContainText(/อุณหภูมิเพิ่มเติม|9 \/ 10|เฉลย/)
  await t.getByText('เปิดผลให้ผู้เรียน').click()
  await expect(t).toContainText('เปิดผลแล้ว')
  await page.reload()
  await expect(quiz).toContainText('อธิบายอุณหภูมิเพิ่มเติม')
  await expect(quiz).toContainText('ได้ 9 / 10 คะแนน')
  if (process.env.P14_SHOTS) await quiz.screenshot({ path: process.env.P14_SHOTS + '/results.png' })
  await teacher.close()
})
