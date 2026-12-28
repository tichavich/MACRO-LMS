import { test, expect } from '@playwright/test'
import { send, fixture } from './support'
test('T12 T16 T17 classroom scope, CSV and revocation', async ({ page }) => {
  const { login, school, password } = await fixture()
  const admin = await login('admin'),
    student = await login('0001', page.request)
  const { rooms } = await send(admin, 'home')
  const id = rooms[0].id
  const [first] = await send(await login('teacher'), 'roster', { id })
  expect(first.student_code).toBe('0001')
  for (const client of [student, await login('another'), await login('teacher', undefined, true)])
    await send(client, 'roster', { id }, 403)
  await send(await login('parent'), 'child', { id: first.id })
  await send(await login('unrelated'), 'child', { id: first.id }, 403)
  await page.goto('/portal')
  await expect(page.getByText(/นักเรียน 0001/)).toBeVisible()
  const header =
    'school_code,term_code,offering_code,class_code,student_code,display_name,enrollment_status\n'
  const row = school + ',2569-1,MATH101,M1-3,0001,น้ำใจ 🎓,ACTIVE'
  await send(admin, 'preview', { csv: header + row + '\n' + row }, 422)
  const batch = await send(admin, 'preview', { csv: header + row })
  const stale = await send(admin, 'preview', { csv: header + row })
  await send(admin, 'import', batch)
  await send(admin, 'import', batch)
  await send(admin, 'import', stale, 412)
  await send(student, 'home', {}, 401)
  await page.reload()
  await expect(page).toHaveURL(/login/)
  const fresh = await login('0001')
  expect((await send(fresh, 'home')).rooms.map((r: { id: string }) => r.id)).toEqual([rooms[1].id])
  const { token } = await send(admin, 'invite', { id: first.id })
  await send(fresh, 'activate', { token, password })
  await send(fresh, 'activate', { token, password }, 422)
  const again = await login('0001')
  await send(admin, 'suspend', { id: first.id })
  await send(again, 'home', {}, 401)
})
