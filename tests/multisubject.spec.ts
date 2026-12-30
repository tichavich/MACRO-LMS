import { test, expect } from '@playwright/test'
import { send, play, learning, marks, mapping } from './support'
import { science } from './content'
import { fractions } from '../src/lib/design'
test('P14.5 two rooms and versions, M to O, guardian scope, exact scores, one CSV and receipt', async ({
  page,
}) => {
  const d = science(true)
  d.paper!.release = 'graded'
  const f = await learning(false, true, 1, d)
  const { teacher, run, teach, rooms, login } = f
  const student = f.ids[0],
    p = f.players[0]
  const v2 = science(false)
  v2.title += ' · ห้องสอง'
  v2.content!.quests[0].instruction = 'ทำแบบจำลองห้องสอง'
  const version = (await send(teacher, 'design', { design: v2, version: f.version })).id
  const second = (await send(teacher, 'open', { ...f.open, version, classId: rooms[1].id })).id
  const old = (await send(teacher, 'design', { design: fractions() })).id
  await send(teacher, 'open', { ...f.open, version: old })
  const other = await login('0006')
  await play(other, run)('view', {}, 403)
  await play(f.clients[0], second)('view', {}, 403)
  const v = await play(other, second)('view')
  expect(v.design.title).toBe(v2.title)
  expect(v.design.quiz).toBe(false)
  expect((await p('view')).design.content).toEqual(d.content)
  await f.complete()
  await p('start')
  await p('answer', { revision: 0, index: 0, answer: 0 })
  await p('finish', { revision: 1 })
  await teach('markQuiz', { student, revision: 2, marks: [{ points: 0, feedback: 'ทบทวน' }] })
  expect((await p('view')).exam).toMatchObject({ status: 'released', total: 0 })
  await p('submit', {
    base: null,
    member: student,
    body: 'ตารางอุณหภูมิ',
    summary: 'สังเกตน้ำแข็งละลาย',
    sources: 'บทอ่านในหน่วย',
    checked: true,
  })
  await p('L', { member: student, text: 'น้ำมีสามสถานะ' })
  await p('present', { text: 'นำเสนอการทดลอง' })
  await teach('substitute', { student, text: 'ครูตรวจการทดลองแทนแล้ว' })
  await p('reflect', {
    a0: 'สถานะของน้ำ',
    a1: 'วัดอุณหภูมิ',
    a2: 'เวลาที่ใช้',
    a3: 'วัดซ้ำ',
    reason: 'ตรวจครบแล้ว',
  })
  for (const part of ['O1', 'O2']) {
    await p('evidence', {
      part,
      context: 'ที่บ้าน',
      plan: 'สังเกตหยดน้ำ',
      target: 'ครอบครัว',
      text: 'หยดน้ำเกาะแก้วเย็น',
    })
    await teach('assess', { student, part, status: 'PASSED', note: 'ครบ' })
  }
  expect((await teach('grade', { student, ...marks })).result).toMatchObject({
    development: '86.80',
    o: '92',
  })
  const parent = await login('parent')
  const children = await send(parent, 'childProgress', { id: student })
  expect(children).toHaveLength(2)
  expect(children).toContainEqual(expect.objectContaining({ title: d.title, phase: 'DONE' }))
  expect(children).toContainEqual(expect.objectContaining({ title: fractions().title, phase: 'M' }))
  expect(JSON.stringify(children)).not.toMatch(/ห้องสอง|ทบทวน|rubric|answers|score|paper/)
  await send(parent, 'childProgress', { id: v.id }, 403)
  const data = { run, mapping }
  const preview = await send(teacher, 'previewExport', data)
  expect(preview.lines).toHaveLength(1)
  const payload = { ...data, digest: preview.digest }
  const { id } = await send(teacher, 'export', payload, 200, 'science-export')
  expect(await send(teacher, 'export', payload, 200, 'science-export')).toEqual({ id })
  await send(teacher, 'export', payload, 412)
  const reg = await login('registrar')
  const { csv } = await send(reg, 'download', { id })
  expect(csv.trim().split('\r\n')).toHaveLength(2)
  expect(csv).toContain('0001,OUTCOME-03,18.40,20.00,1')
  const items = await send(reg, 'items')
  expect(items).toHaveLength(1)
  await send(reg, 'reconcile', { id: items[0].id, status: 'ACCEPTED', receipt: 'ใบรับวิทยาศาสตร์' })
  expect((await p('view')).receipts).toMatchObject([{ status: 'ACCEPTED' }])
  // P15.5 Reassess A2 after the receipt. The official result and CSV must remain pinned.
  const before = await p('view')
  await teach('grant', { student, reason: 'ทวนความเข้าใจ', revision: before.exam.revision })
  await p('retake', { revision: before.exam.revision + 1 })
  expect((await p('view')).phase).toBe('DONE')
  const revision = before.exam.revision + 2
  for (const [index, answer] of [1, true, 'การควบแน่น'].entries())
    await p('answer', { index, answer, revision: revision + index })
  await p('finish', { revision: revision + 3 })
  await teach('markQuiz', {
    student,
    revision: revision + 4,
    marks: [{ points: 5, feedback: 'ครบถ้วน' }],
  })
  const after = await p('view')
  expect(after.exam).toMatchObject({ round: 2, status: 'released', total: 10 })
  expect(after.exam.decisions.at(-1).previous.total).toBe(0)
  expect(after.p.result).toEqual(before.p.result)
  expect(after.receipts).toEqual(before.receipts)
  expect((await send(reg, 'download', { id })).csv).toEqual(csv)
  expect(await send(reg, 'items')).toHaveLength(1)
  expect((await send(teacher, 'previewExport', data)).lines).toHaveLength(0)
  await login('0001', page.request)
  await page.goto('/learn/' + run)
  await expect(page.getByText(/18.40.*ACCEPTED/)).toBeVisible()
  await expect(page.locator('body')).not.toContainText(/ปรับสูตร|เศษส่วน|พิซซ่า|ห้องสอง/)
})
