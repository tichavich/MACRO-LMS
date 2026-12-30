import { test, expect } from '@playwright/test'
import { learning, send } from './support'
import { checkScreen } from './learning-ui'
test('P13.4 accessibility, guardian switches quickly, no student payload or stale response', async ({
  page,
}) => {
  test.setTimeout(60000)
  const f = await learning(false, false, 2)
  const admin = await f.login('admin'),
    parent = await f.login('parent', page.request)
  const guardian = (await send(parent, 'home')).a.id
  await send(admin, 'families', { action: 'link', guardian, student: f.ids[1], verified: true })
  await f.teach('topics', { topics: ['แบ่ง', 'เทียบ', 'ใช้จริง'] })
  await f.players[0]('vote', { index: 1 })
  const urls: string[] = []
  page.on('websocket', (w) => urls.push(w.url()))
  page.on('request', (r) => urls.push(r.url()))
  await page.goto('/portal')
  await expect(page).toHaveURL('/guardian')
  const child = (i: number) => page.getByRole('button', { name: 'นักเรียน 000' + i })
  const first = page.getByText('A1 · ทำภารกิจ')
  await expect(first).toBeVisible()
  await expect(page.getByText(/วิธีแบ่ง|เราจะแบ่งอาหาร/)).toHaveCount(0)
  await expect(page.locator('a[href*="/learn/"],a[href*="/files/"]')).toHaveCount(0)
  await checkScreen(page, 'guardian')
  const delayed = Promise.withResolvers<void>()
  const waiting = Promise.withResolvers<void>()
  const sent = Promise.withResolvers<void>()
  await page.route(
    '**/api/v1/childProgress',
    async (route) => {
      const req = route.request()
      if (req.postDataJSON().id !== f.ids[1]) return route.continue()
      const response = await route.fetch()
      waiting.resolve()
      await delayed.promise
      await route.fulfill({ response })
      sent.resolve()
    },
    { times: 1 },
  )
  await child(2).press('Enter')
  await waiting.promise
  await expect(first).toHaveCount(0)
  await child(1).press('Enter')
  await expect(first).toBeVisible()
  delayed.resolve()
  await sent.promise
  await page.evaluate(
    () =>
      new Promise<void>((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
      ),
  )
  await expect(first).toBeVisible()
  await child(2).click()
  await expect(page.getByText('M · ตั้งคำถาม')).toBeVisible()
  await expect(first).toHaveCount(0)
  expect(urls.filter((u) => /\/live\/|\/api\/v1\/(lesson|runs)|\/files\//.test(u))).toEqual([])
  const { links } = await send(admin, 'families', { action: 'list' })
  await send(admin, 'families', { action: 'unlink', id: links[0].id })
  await page.evaluate(() => window.dispatchEvent(new Event('focus')))
  await expect(page).toHaveURL(/login/)
  await expect(page.getByText(f.design.title)).toHaveCount(0)
  expect((await page.request.get('/guardian')).status()).toBe(401)
  await f.login('parent', page.request)
  await page.goto('/guardian')
  await expect(first).toBeVisible()
  await expect(child(2)).toHaveCount(0)
})
test('P13.4 empty family, linked child without enrolment and forbidden URLs', async ({ page }) => {
  const f = await learning()
  for (const user of ['teacher', '0001']) {
    await f.login(user, page.request)
    expect((await page.goto('/guardian'))?.status()).toBe(403)
  }
  const parent = await f.login('unrelated', page.request)
  const guardian = (await send(parent, 'home')).a.id
  const student = (await send(await f.login('0006'), 'home')).a.id
  expect((await page.goto('/learn/' + f.run))?.status()).toBe(403)
  const res = await page.goto('/guardian')
  expect(res?.headers()['cache-control']).toContain('no-store')
  await expect(page.getByText('ยังไม่มีบุตรหลานที่เชื่อมไว้')).toBeVisible()
  await send(await f.login('admin'), 'families', { action: 'link', guardian, student, verified: true })
  await page.getByRole('button', { name: 'อัปเดต' }).click()
  await expect(page.getByText('ยังไม่มีหน่วยที่เปิดสอนสำหรับเด็กคนนี้')).toBeVisible()
  await expect(page.getByText('นักเรียน 0006')).toBeVisible()
  await page.route(
    '**/api/v1/childProgress',
    (r) => r.fulfill({ status: 403, json: { message: 'สิทธิ์เปลี่ยนแปลง' } }),
    { times: 1 },
  )
  await page.getByRole('button', { name: 'อัปเดต' }).click()
  await expect(page.getByText('สิทธิ์เปลี่ยนแปลง')).toBeVisible()
  await expect(page.getByText('นักเรียน 0006')).toHaveCount(0)
  await page.getByRole('button', { name: 'ลองอีกครั้ง' }).click()
  await expect(page.getByText('นักเรียน 0006')).toBeVisible()
})
