import { test, expect } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'
import { newSchool } from './new-school'
test('P10.5 admin accessibility, text scaling and viewports', async ({ page }) => {
  test.setTimeout(90000)
  const { login } = await newSchool()
  await login('admin', page.request)
  for (const [view, field] of [
    ['setup', 'ปีการศึกษา'],
    ['members', 'ชื่อเข้าสู่ระบบ'],
    ['teaching', 'ห้องที่จะมอบหมาย'],
    ['calendar', 'วันที่หยุด'],
    ['families', 'บัญชีผู้ปกครอง'],
    ['history', 'ค้นหา'],
  ]) {
    await page.goto('/portal?view=' + view)
    await expect(page.getByLabel(field).first()).toBeVisible()
    await page.evaluate(() => document.fonts.ready)
    if (process.env.P10_SHOTS)
      await page.screenshot({ fullPage: true, path: process.env.P10_SHOTS + '/' + view + '.png' })
    await page.locator('html').evaluate((el) => (el.style.fontSize = '20px'))
    for (const width of [360, 768, 1024, 1440]) {
      await page.setViewportSize({ width, height: 900 })
      expect(
        await page.evaluate(() => document.body.scrollWidth),
        view + ' ' + width,
      ).toBeLessThanOrEqual(width)
    }
    const issues = (await new AxeBuilder({ page }).analyze()).violations
    expect(
      issues.map((v) => [v.id, v.nodes[0].target]),
      view,
    ).toEqual([])
  }
})
