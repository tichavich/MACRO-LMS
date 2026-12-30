import { test, expect } from '@playwright/test'
import { learning, play, send } from './support'
import { science } from './content'
async function setup() {
  const d = science(true)
  d.paper!.questions.pop()
  d.paper!.release = 'graded'
  const f = await learning(false, true, 1, d)
  await f.complete()
  const p = f.players[0],
    student = f.ids[0]
  await p('start')
  await p('answer', { index: 0, revision: 0, answer: 1 })
  return { ...f, p, student }
}
test('P15.3 incidents, revocation, atomic retake, stale tabs and previous results', async () => {
  const { p, teacher, teach, student, login, run } = await setup()
  const report = { revision: 1, reason: 'อินเทอร์เน็ตขัดข้อง' }
  await p('incident', report)
  const grant = { student, reason: 'บันทึกครูเท่านั้น' }
  await teach('grant', { ...grant, revision: 2 }, 409)
  await p('incident', { ...report, revision: 2 }, 409)
  await teach('resolve', { ...grant, revision: 2 })
  await p('finish', { revision: 3 })
  await p('retake', { revision: 4 }, 409)
  await p('grant', { ...grant, revision: 4 }, 403)
  await play(await login('assistant'), run)('grant', { ...grant, revision: 4 }, 403)
  await play(await login('teacher', undefined, true), run)('grant', { ...grant, revision: 4 }, 403)
  await teach('grant', { student, reason: ' ', revision: 4 }, 422)
  await teach('grant', { ...grant, revision: 4 })
  await teach('grant', { ...grant, revision: 5 }, 409)
  await teach('cancel', { ...grant, revision: 5 })
  await p('retake', { revision: 6 }, 409)
  const data = { ...grant, revision: 6 }
  const created = await teach('grant', data, 200, 'grant-request')
  expect(await teach('grant', data, 200, 'grant-request')).toEqual(created)
  const other = play(await login('0001'), run)
  const responses = await Promise.all(
    [p, other].map((tab) => tab('retake', { revision: 7 }, 200, 'start-retake')),
  )
  expect(responses[0]).toEqual(responses[1])
  await p('retake', { revision: 8 }, 409)
  await teach('cancel', { ...grant, revision: 8 }, 409)
  await p('answer', { index: 1, answer: false, revision: 1 }, 409)
  const v = await p('view')
  expect(v.phase).toBe('C')
  expect(v.exam).toMatchObject({
    status: 'active',
    round: 2,
    revision: 8,
    answers: [null, null],
    canRetake: false,
  })
  expect(v.exam.decisions.at(-1).previous).toMatchObject({ total: 2, answers: [1, null] })
  expect(JSON.stringify(v)).not.toMatch(/บันทึกครูเท่านั้น|"keys"|"rubrics"/)
  expect(JSON.stringify((await teach('view', { student })).exam.decisions)).toContain(grant.reason)
  await p('answer', { index: 1, answer: true, revision: 8 })
  await p('finish', { revision: 9 })
  expect((await p('view')).exam).toMatchObject({ total: 3, round: 2, status: 'released' })
  for (const view of [
    await send(await login('parent'), 'childProgress', { id: student }),
    await send(teacher, 'runs'),
  ])
    expect(JSON.stringify(view)).not.toMatch(/อินเทอร์เน็ตขัดข้อง|บันทึกครูเท่านั้น/)
})
test('P15.3 learner reports, lead approves, learner starts and sees the earlier result', async ({
  page,
  browser,
}) => {
  test.setTimeout(65000)
  page.setDefaultTimeout(10000)
  const { p, login, run } = await setup()
  await p('finish', { revision: 1 })
  await login('0001', page.request)
  await page.goto('/learn/' + run)
  const q = page.locator('#quiz')
  await q.getByText('แจ้งเหตุขัดข้อง', { exact: true }).click()
  await q.getByLabel('รายละเอียดปัญหา').fill('เครือข่ายขัดข้อง')
  await q.getByText('ส่งเรื่องให้ครู').click()
  await expect(q).toContainText('รอครูพิจารณา')
  const t = await browser.newPage()
  t.setDefaultTimeout(10000)
  await login('teacher', t.request)
  await t.goto('/learn/' + run)
  const panel = t.locator('#quiz')
  await panel.getByText(/ประวัติการสอบและการแจ้งเหตุ/).click()
  await expect(panel.getByText('เครือข่ายขัดข้อง')).toBeVisible()
  await panel.getByText('จัดการเหตุและสิทธิ์สอบซ่อม').click()
  await panel.getByLabel('เหตุผลของครู').fill('ตรวจสอบเหตุขัดข้องแล้ว')
  if (process.env.P15_SHOTS) await panel.screenshot({ path: process.env.P15_SHOTS + '/approval.png' })
  await panel.getByRole('button', { name: 'อนุมัติสอบซ่อม' }).click()
  await expect(panel).toContainText('อนุมัติให้สอบซ่อมได้')
  await page.reload()
  await q.getByRole('button', { name: /เริ่มสอบซ่อม/ }).click()
  await expect(q.getByRole('heading')).toContainText('รอบ 2')
  await q.getByText(/ประวัติการสอบและการแจ้งเหตุ/).click()
  await expect(q.getByText(/ผลรอบ 1 · 2 \/ 5/)).toBeVisible()
  await expect(q).not.toContainText('ตรวจสอบเหตุขัดข้องแล้ว')
  await t.close()
})
