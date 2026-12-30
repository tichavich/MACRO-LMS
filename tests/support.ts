import { expect, request, type APIRequestContext } from '@playwright/test'
import { pool, withDB } from '../src/lib/server/db'
import { seed } from '../db/seed'
import { randomUUID } from 'node:crypto'
export const origin = 'http://127.0.0.1:4319'
export async function send(
  client: APIRequestContext,
  op: string,
  data: object = {},
  status = 200,
  key = randomUUID() as string,
) {
  const res = await client.post(origin + '/api/v1/' + op, {
    headers: { origin, 'Idempotency-Key': key },
    data,
  })
  const body = await res.text()
  expect(res.status(), op + ' ' + (res.status() === status ? '' : body.slice(0, 180))).toBe(status)
  return JSON.parse(body)
}
export async function fixture() {
  const suffix = randomUUID().slice(0, 8),
    password = randomUUID(),
    school = 'DEMO' + suffix
  const p = pool(process.env, true)
  try {
    await withDB(p, (c) => seed(c, password, suffix))
  } finally {
    await p.end()
  }
  async function login(name: string, client?: APIRequestContext, other = false) {
    const ctx = client ?? (await request.newContext())
    await send(ctx, 'login', { login: (other ? 'OTHER' + suffix : school) + '.' + name, password })
    return ctx
  }
  return { login, school, password }
}
import { fractions, type Design } from '../src/lib/design'
export async function classroom(group = false, quiz = false, template?: Design) {
  const f = await fixture()
  const teacher = await f.login('teacher')
  const { rooms } = await send(teacher, 'home')
  const design = template ?? { ...fractions(), group, quiz }
  const version = (await send(teacher, 'design', { design })).id
  const open = { version, due: '2030-12-31', classId: rooms[0].id }
  const run = (await send(teacher, 'open', open)).id
  return { ...f, teacher, rooms, design, version, open, run }
}
export function play(actor: APIRequestContext, run: string) {
  return (action: string, d: object = {}, status = 200, key?: string) =>
    send(actor, 'lesson', { action, run, ...d }, status, key)
}
export async function learning(group = false, quiz = false, count = 1, template?: Design) {
  const f = await classroom(group, quiz, template)
  const teach = play(f.teacher, f.run)
  const clients = await Promise.all(Array.from({ length: count }, (_, i) => f.login('000' + (i + 1))))
  const players = clients.map((c) => play(c, f.run))
  const ids: string[] = []
  for (const [i, p] of players.entries()) {
    ids.push((await p('view')).id)
    await p('read')
    await p('kw', { k: 'รู้เรื่องส่วน', w: 'วิธีแบ่ง ' + i })
    await p('question', { text: 'เราจะแบ่งอาหารให้ทุกคนเท่ากันได้อย่างไร' })
  }
  async function map() {
    await teach('topics', { topics: ['แบ่ง', 'เทียบ', 'ใช้จริง'] })
    for (const p of players) await p('vote', { index: 0 })
    await teach('close')
    await teach('map', { mapping: [0, 1, 1, 2, 2] })
    for (const student of ids) await teach('diagnose', { student, score: null, text: 'พิจารณาจาก K/W' })
  }
  async function complete() {
    await map()
    for (const [i, p] of players.entries()) {
      if (group)
        await teach('team', { student: ids[i], team: 'ทีม' + Math.floor(i / 2), text: 'คนที่ ' + i })
      for (const q of [1, 2, 3, 4]) await p('quest', { q, text: 'คำตอบ ' + q })
    }
  }
  return { ...f, teach, players, ids, clients, map, complete }
}
export const work = {
  base: null,
  body: 'ตารางแบ่งพิซซ่า น้ำใจ 🎓',
  summary: 'ทุกคนได้เท่ากัน',
  sources: 'บทอ่านในหน่วย',
  checked: true,
}
export const reflection = {
  a0: 'เทียบเศษส่วน',
  a1: 'แบ่งเท่า ๆ กัน',
  a2: 'การคูณ',
  a3: 'ฝึกเพิ่ม',
  reason: 'ตรวจครบแล้ว',
}
export async function presented(group = false, count = 1) {
  const f = await learning(group, false, count)
  await f.complete()
  for (const [i, p] of f.players.entries()) {
    const member = f.ids[i]
    if (!group || i % 2 === 0) await p('submit', { ...work, member })
    await p('L', { member, text: 'เข้าใจแล้ว' })
    await p('present', { text: 'นำเสนอหน้าชั้นเรียน' })
  }
  return f
}
export async function impact() {
  const f = await presented()
  const p = f.players[0],
    student = f.ids[0]
  await f.teach('substitute', { student, text: 'ครูตรวจงานตัวอย่างแล้ว' })
  await p('reflect', reflection)
  return { ...f, p, student }
}
export const log = {
  part: 'O2',
  context: 'ที่บ้าน',
  plan: 'ทำอาหารสำหรับสี่คน',
  target: 'ครอบครัว',
  text: 'แบ่งได้เท่ากัน',
}
export const marks = {
  stages: [80, 84, 90, 85],
  rubric: [90, 90, 90],
  impact: 95,
  peer: true,
  previous: 0,
}
export const mapping = { fields: [{ code: 'OUTCOME-03', max: 20 }], places: 2 }
export async function graded() {
  const f = await impact()
  const { p, teach, student } = f
  for (const part of ['O1', 'O2']) {
    await p('evidence', { ...log, part })
    await teach('assess', { student, part, status: 'PASSED', note: 'ครบ' })
  }
  await teach('grade', { student, ...marks })
  return f
}
