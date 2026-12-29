import { test, expect } from '@playwright/test'
import { learning, send, work, log, reflection, marks, origin } from './support'

test('P13.1 unit summary tracks the real phase, review, return and completion', async () => {
  const f = await learning()
  const [client] = f.clients,
    [p] = f.players,
    student = f.ids[0],
    parent = await f.login('parent')
  async function verify(phase: string, status: string, questPercent: number | null = null) {
    const [unit] = await send(client, 'myProgress')
    expect(unit).toMatchObject({ phase, status, questPercent, run: f.run })
    const result = await send(parent, 'childProgress', { id: student })
    expect(result).toEqual([{ phase, status, subject: unit.subject, title: unit.title, due: unit.due }])
  }
  await verify('M', 'TEACHER')
  await f.teach('topics', { topics: ['แบ่ง', 'เทียบ', 'ใช้จริง'] })
  await verify('M', 'ACTIVE')
  await p('vote', { index: 0 })
  await verify('A1', 'TEACHER')
  await f.teach('close')
  await f.teach('map', { mapping: [0, 1, 1, 2, 2] })
  await f.teach('diagnose', { student, score: null, text: 'K/W' })
  for (const q of [1, 2, 4]) await p('quest', { q, text: 'งานของฉัน' })
  await verify('A2', 'ACTIVE', 75)
  await p('quest', { q: 3, text: 'งานของฉัน' })
  await verify('C', 'ACTIVE')
  const { version } = await p('submit', { ...work, member: student })
  await p('L', { member: student, text: 'บทสรุปส่วนตัว' })
  await verify('R', 'ACTIVE')
  await p('present', { text: 'นำเสนอแล้ว' })
  const copy = { version, checked: true, text: 'แบ่งอาหารเท่ากัน' }
  await p('submitCopy', { ...copy, revision: 0 })
  await verify('R', 'TEACHER')
  await f.teach('approve', { ...copy, student, revision: 1 })
  await verify('R', 'PEERS')
  await f.teach('substitute', { student, text: 'ทดแทน' })
  await p('reflect', reflection)
  await verify('O', 'ACTIVE')
  for (const part of ['O1', 'O2']) await p('evidence', { ...log, part })
  await verify('O', 'TEACHER')
  await f.teach('assess', { student, part: 'O1', status: 'RETURNED', note: 'เพิ่มรายละเอียด' })
  await verify('O', 'RETURNED')
  await p('evidence', { ...log, part: 'O1' })
  await verify('O', 'TEACHER')
  for (const part of ['O1', 'O2'])
    await f.teach('assess', { student, part, status: 'PASSED', note: 'รับแล้ว' })
  await f.teach('grade', { student, ...marks })
  await verify('DONE', 'DONE')
})
test('P13.1 only current enrolments and active family links within this school', async () => {
  const f = await learning(false, false, 2),
    admin = await f.login('admin'),
    parent = await f.login('parent')
  const [id, second] = f.ids,
    guardian = (await send(parent, 'home')).a.id
  const other = await f.login('parent', undefined, true)
  const child = async (id: string) => send(parent, 'childProgress', { id })
  await send(other, 'childProgress', { id }, 403)
  await send(await f.login('unrelated'), 'childProgress', { id }, 403)
  await send(parent, 'myProgress', {}, 403)
  await send(f.teacher, 'childProgress', { id }, 403)
  await send(f.clients[0], 'myProgress', { id: second }, 422)
  await send(parent, 'childProgress', { id: second }, 403)
  await send(admin, 'families', { action: 'link', student: second, guardian, verified: true })
  await f.teach('topics', { topics: ['แบ่ง', 'เทียบ', 'ใช้จริง'] })
  await f.players[0]('vote', { index: 0 })
  expect((await child(id))[0].phase).toBe('A1')
  expect((await child(second))[0].phase).toBe('M')
  const res = await parent.post(origin + '/api/v1/childProgress', { headers: { origin }, data: { id } })
  expect(res.headers()['cache-control']).toContain('no-store')
  expect(await send(await f.login('0006'), 'myProgress')).toEqual([])
  const { links } = await send(admin, 'families', { action: 'list' })
  await send(admin, 'families', { action: 'unlink', id: links[0].id })
  await send(parent, 'childProgress', { id: second }, 401)
  await send(await f.login('parent'), 'childProgress', { id: second }, 403)
})
