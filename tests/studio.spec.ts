import { test, expect } from '@playwright/test'
import { send, classroom } from './support'
test('T02 T18 T19 two independent runs before vote', async ({ page }) => {
  const { teacher, rooms, design, version, open, login } = await classroom()
  await send(teacher, 'open', { ...open, classId: rooms[1].id, due: '2031-01-01' })
  design.title = 'แก้ไข'
  design.activities[13].covers = []
  const invalid = await send(teacher, 'design', { design, version })
  await send(teacher, 'design', { design, version }, 412)
  await send(teacher, 'open', { ...open, version: invalid.id }, 422)
  const runs = await send(teacher, 'runs')
  expect(runs.map((r: { due: string }) => r.due)).toEqual(['2031-01-01', '2030-12-31'])
  expect(runs[0].design.title).not.toBe(design.title)
  const student = await login('0001', page.request)
  expect(await send(student, 'runs')).toHaveLength(1)
  expect((await page.goto('/studio'))?.status()).toBe(403)
  await login('teacher', page.request)
  await page.goto('/studio')
  await page.getByText('2 กระดานกิจกรรม').click()
  await expect(page.getByLabel(/F15/)).toBeVisible()
})
