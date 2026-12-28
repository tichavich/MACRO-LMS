import { test, expect } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'
test('T14 T32 health and accessibility', async ({ page, request }) => {
  for (const path of ['live', 'ready']) expect((await request.get('/health/' + path)).ok()).toBe(true)
  await page.goto('/')
  await page.locator('html').evaluate((el) => (el.style.fontSize = '20px'))
  for (const width of [360, 768, 1024, 1440]) {
    await page.setViewportSize({ width, height: 800 })
    expect(await page.evaluate(() => document.body.scrollWidth)).toBeLessThanOrEqual(width)
  }
  await page.getByLabel('เพิ่มจำนวนคน').press('Enter')
  await expect(page.locator('output')).toContainText('1/5')
  await page.getByRole('button', { name: /ลงมือทดลอง/ }).click()
  await expect(page.locator('h3')).toContainText('4 ชั่วโมง')
  expect((await new AxeBuilder({ page }).analyze()).violations.map((v) => v.id)).toEqual([])
})
