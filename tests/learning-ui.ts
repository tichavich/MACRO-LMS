import { expect, type Page } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'
export async function checkScreen(page: Page, name: string) {
  async function fit(width: number) {
    await page.setViewportSize({ width, height: 900 })
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
      name + ' ' + width,
    ).toBeLessThanOrEqual(width)
  }
  async function audit() {
    const { violations } = await new AxeBuilder({ page }).analyze()
    expect(
      violations.map((v) => [v.id, v.nodes.slice(0, 3).map((n) => [n.target, n.failureSummary])]),
    ).toEqual([])
  }
  await page.evaluate(() => {
    window.scrollTo(0, 0)
    return document.fonts.ready
  })
  for (const width of [360, 768, 1024, 1440]) {
    await fit(width)
    if (process.env.P13_SHOTS)
      await page.screenshot({
        path: process.env.P13_SHOTS + '/' + name + '-' + width + '.png',
        fullPage: true,
      })
  }
  await audit()
  await page.getByRole('button', { name: 'ใช้โหมดมืด' }).click()
  await expect(page.locator('html')).toHaveClass(/dark/)
  await audit()
  if (process.env.P13_SHOTS)
    await page.screenshot({ path: process.env.P13_SHOTS + '/' + name + '-dark.png', fullPage: true })
  await page.locator('html').evaluate((el) => (el.style.fontSize = '20px'))
  for (const width of [360, 768, 1024, 1440]) await fit(width)
  await page.locator('html').evaluate((el) => (el.style.fontSize = ''))
  await page.getByRole('button', { name: 'ใช้โหมดสว่าง' }).click()
}
