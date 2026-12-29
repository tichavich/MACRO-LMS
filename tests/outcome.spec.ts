import { test, expect } from '@playwright/test'
import { impact, graded, log, marks, mapping, send, origin, play } from './support'
test('T07 T08 T28 separate O1/O2, return and approve', async ({ page }) => {
  const { p, student, teach, teacher, run, login } = await impact()
  const data = { student, ...marks }
  const pass = { student, note: 'ตรวจแล้ว', status: 'PASSED' }
  await p('evidence', { part: 'O1', text: 'ตารางปรับสูตร' })
  await teach('assess', { ...pass, part: 'O1' })
  await teach('grade', data, 409)
  await p('evidence', log)
  await teach('assess', { ...pass, part: 'O2', status: 'RETURNED' })
  await teach('grade', data, 409)
  expect((await send(teacher, 'previewExport', { run, mapping })).lines).toHaveLength(0)
  await p('evidence', log)
  await teach('assess', { ...pass, part: 'O2' })
  await play(await login('assistant'), run)('grade', data, 409)
  const { result } = await teach('grade', data)
  expect(result).toMatchObject({ development: '86.80', o: '92' })
  expect((await p('view')).phase).toBe('DONE')
  await login('teacher', page.request)
  await page.goto('/learn/' + run)
  await page.getByText('ทะเบียน · ส่งออกผล').click()
  await page.getByText('พรีวิวคะแนน').click()
  await expect(page.getByText(/92% → 18.40/)).toBeVisible()
  await page.getByText('ยืนยันชุดส่งออก').click()
  await expect(page.getByText(/ดาวน์โหลด CSV/)).toBeVisible()
})
test('T30 T31 stale and racing exports, split scores, receipts, corrections', async () => {
  const { student, teach, teacher, run, login } = await graded()
  const data = {
    run,
    mapping: {
      fields: [
        { code: 'O1', max: 12 },
        { code: 'O2', max: 8 },
      ],
      places: 2,
    },
  }
  const stale = await send(teacher, 'previewExport', data)
  await teach('grade', { student, ...marks, previous: 1, reason: 'ตรวจยืนยันใหม่' })
  await send(teacher, 'export', { ...data, digest: stale.digest }, 412)
  const { digest } = await send(teacher, 'previewExport', data)
  const confirm = { ...data, digest }
  const race = await Promise.all(
    ['export-01', 'export-02'].map((key) =>
      teacher.post(origin + '/api/v1/export', {
        headers: { origin, 'Idempotency-Key': key },
        data: confirm,
      }),
    ),
  )
  expect(race.map((r) => r.status()).sort()).toEqual([200, 412])
  const n = race.findIndex((r) => r.ok())
  const { id } = await race[n].json()
  expect(await send(teacher, 'export', confirm, 200, 'export-0' + (n + 1))).toEqual({ id })
  const reg = await login('registrar')
  const { csv } = await send(reg, 'download', { id })
  expect(csv.trim().split('\r\n')).toHaveLength(3)
  expect(csv).toContain('0001,O1,10.80,12.00,2')
  expect(csv).toContain('0001,O2,7.60,8.00,2')
  await send(await login('0001'), 'download', { id }, 403)
  const [first] = await send(reg, 'items')
  expect(first.status).toBe('PENDING')
  for (const status of ['UNKNOWN', 'ACCEPTED'])
    await send(reg, 'reconcile', { id: first.id, status, receipt: 'ใบรับ 1' })
  await teach('grade', { student, ...marks, previous: 2, impact: 100, reason: 'แก้ผลใช้จริง' })
  expect((await send(teacher, 'previewExport', data)).lines[1].score).toBe('8.00')
  expect((await send(reg, 'download', { id })).csv).toEqual(csv)
})
