import { test, expect } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'
test('T14 T32 health and accessibility', async ({ page, request }) => {
  for (const path of ['live', 'ready']) expect((await request.get('/health/' + path)).ok()).toBe(true)
  await page.goto('/try')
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
import { parse } from 'yaml'
import { readFile } from 'node:fs/promises'
import { fixture, origin } from './support'
test('OpenAPI 3.0.3 operations, same-origin writes and JSON responses', async ({ request }) => {
  const doc = parse(await readFile('docs/openapi.yaml', 'utf8'))
  expect(doc.openapi).toBe('3.0.3')
  const api = doc.paths['/api/v1/{op}'].post
  const { school, password } = await fixture()
  for (const [op, data, status] of [
    ['home', {}, 401],
    ['login', {}, 422],
    ['login', { login: school + '.teacher', password }, 200],
    ['home', {}, 200],
    ['logout', {}, 200],
  ] as const) {
    expect(api.parameters[0].schema.enum).toContain(op)
    const r = await request.post('/api/v1/' + op, { headers: { origin }, data })
    expect(r.status()).toBe(status)
    expect(api.responses[status]).toBeDefined()
    expect(r.headers()['cache-control']).toContain('no-store')
    const result = await r.json()
    if (status !== 200) expect(result.message).toEqual(expect.any(String))
    else if (op === 'home') {
      expect(result.a.role).toBe('TEACHER')
      expect(result.rooms).toHaveLength(2)
      expect(result.a).not.toHaveProperty('password_hash')
    } else expect(result.ok).toBe(true)
  }
  expect(
    (
      await request.post('/api/v1/login', { headers: { origin: 'https://other.invalid' }, data: {} })
    ).status(),
  ).toBe(403)
})
