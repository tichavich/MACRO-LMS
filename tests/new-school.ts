import { execFileSync } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { request, type APIRequestContext } from '@playwright/test'
import { target } from '../src/lib/server/db'
import { send } from './support'
export function school() {
  const code = 'S' + randomUUID().slice(0, 8),
    login = code + '-admin',
    password = randomUUID()
  const setup = () =>
    execFileSync(process.execPath, ['db/setup.ts', code, 'โรงเรียนสาธิต', login, 'ผู้ดูแลคนแรก'], {
      input: password,
      env: { ...process.env, DB_NAME: target(process.env, true) },
      stdio: 'pipe',
    })
  setup()
  return { code, login, password, setup }
}
// Synthetic identities only. Provision exclusively through the operator CLI and public APIs.
export async function newSchool(count = 1) {
  const { code, login: owner, password } = school()
  const admin = await request.newContext()
  function username(name: string) {
    return /^\d+$/.test(name) ? code + '.' + name : code + '-' + name
  }
  async function login(name: string, client?: APIRequestContext) {
    const ctx = client ?? (await request.newContext())
    await send(ctx, 'login', { login: username(name), password })
    return ctx
  }
  try {
    await send(admin, 'login', { login: owner, password })
    await send(admin, 'school', { action: 'term', code: '2569-1', name: 'ภาคต้น', year: 2569 })
    await send(admin, 'school', { action: 'subject', code: 'MATH101', name: 'คณิตศาสตร์' })
    await send(admin, 'school', { action: 'room', term: '2569-1', subject: 'MATH101', code: 'A' })
    const room = (await send(admin, 'home')).rooms[0].id
    for (const role of ['TEACHER', 'REGISTRAR']) {
      const { token, id } = await send(admin, 'members', {
        action: 'create',
        login: username(role.toLowerCase()),
        role,
        name: role === 'TEACHER' ? 'ครูสมมติ' : 'งานทะเบียน',
      })
      await send(admin, 'activate', { token, password })
      if (role === 'TEACHER')
        await send(admin, 'teaching', {
          action: 'assign',
          room,
          teacher: id,
          lead: true,
          export: true,
          confirm: true,
        })
    }
    const csv = [
      'school_code,term_code,offering_code,class_code,student_code,display_name,enrollment_status',
      ...Array.from({ length: count }, (_, i) =>
        [
          code,
          '2569-1',
          'MATH101',
          'A',
          String(i + 1).padStart(4, '0'),
          'ผู้เรียน ' + (i + 1),
          'ACTIVE',
        ].join(','),
      ),
    ].join('\n')
    const { id } = await send(admin, 'preview', { csv })
    await send(admin, 'import', { id })
    const people = await send(admin, 'roster', { id: room })
    for (const person of people) {
      const { token } = await send(admin, 'invite', { id: person.id })
      await send(admin, 'activate', { token, password })
    }
    return { login, school: code, password, room }
  } finally {
    await admin.dispose()
  }
}
