import { chromium } from 'playwright'
import { readFile } from 'node:fs/promises'
import assert from 'node:assert/strict'
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH })
try {
  const page = await browser.newPage({ viewport: { width: 360, height: 800 } })
  const requests = []
  page.on('request', (r) => requests.push(r.url()))
  await page.context().setOffline(true)
  await page.setContent(await readFile('docs/testing/uat.html', 'utf8'))
  const summary = page.locator('#summary')
  assert.match(await summary.innerText(), /รอผล/)
  assert.equal(await page.evaluate(() => document.body.scrollWidth), 360)
  await page.evaluate(() => {
    for (const el of document.querySelectorAll('[required]')) {
      if (el.tagName === 'SELECT') el.selectedIndex = el.name === 'incident' ? 2 : 1
      else el.value = el.type === 'date' ? '2026-01-01' : '12'
    }
    document.querySelector('form').dispatchEvent(new Event('input'))
  })
  assert.match(await summary.innerText(), /ข้อมูลครบ/)
  await page.locator('[name=elapsed]').fill('15')
  assert.match(await summary.innerText(), /เกินเป้าหมาย/)
  await page.locator('[name=incident]').selectOption({ label: 'พบปัญหา' })
  assert.match(await summary.innerText(), /หยุดการรับรอง/)
  const file = page.waitForEvent('download', { timeout: 6000 })
  await page.locator('#download').click()
  const downloaded = JSON.parse(await readFile(await (await file).path(), 'utf8'))
  for (const name of ['BANK', 'RETAKE', 'REPORT']) assert.equal(downloaded.values[name], 'ผ่าน')
  assert.equal(downloaded.values.T23, 'ผ่าน')
  assert.equal(downloaded.values.STUDIO, 'ผ่าน')
  assert.equal(downloaded.values.T27, 'ผ่าน')
  assert.equal(downloaded.values.FAMILY, 'ผ่าน')
  assert.equal(downloaded.values.DRAFT, 'ผ่าน')
  assert.match(downloaded.state, /หยุดการรับรอง/)
  assert.deepEqual(requests, [])
  console.log('Offline UAT: 360px, incomplete, review, targets, incident and local JSON OK')
} finally {
  await browser.close()
}
