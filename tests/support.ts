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
import { fractions } from '../src/lib/design'
export async function classroom(group = false, quiz = false) {
  const f = await fixture()
  const teacher = await f.login('teacher')
  const { rooms } = await send(teacher, 'home')
  const design = { ...fractions(), group, quiz }
  const version = (await send(teacher, 'design', { design })).id
  const open = { version, due: '2030-12-31', classId: rooms[0].id }
  const run = (await send(teacher, 'open', open)).id
  return { ...f, teacher, rooms, design, version, open, run }
}
