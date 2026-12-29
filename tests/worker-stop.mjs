// Explicit real-time drill. Run with tests/database.sh and an already built web server.
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { randomUUID } from 'node:crypto'
import assert from 'node:assert/strict'
import { chromium, expect } from '@playwright/test'
import { seed } from '../db/seed.ts'
import { pool, target, withDB } from '../src/lib/server/db.ts'

const origin = 'http://127.0.0.1:4327'
const env = {
  ...process.env,
  DB_NAME: target(process.env, true),
  HOST: '127.0.0.1',
  PORT: '4327',
  ORIGIN: origin,
}
const password = randomUUID(),
  suffix = randomUUID().slice(0, 8)
const db = pool(process.env, true)
try {
  await withDB(db, (c) => seed(c, password, suffix))
} finally {
  await db.end()
}
const launch = (entry) => spawn(process.execPath, [entry], { env, stdio: 'inherit' })
async function stop(child) {
  if (child?.exitCode === null && !child.signalCode) {
    const done = once(child, 'exit')
    child.kill('SIGTERM')
    await done
  }
}
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH })
const server = launch('server.mjs')
let worker
try {
  const page = await browser.newPage()
  const ready = async () =>
    server.exitCode === null &&
    (await page.request.get(origin + '/health/ready').catch(() => null))?.ok()
  await expect.poll(ready, { timeout: 10000 }).toBe(true)
  const res = await page.request.post(origin + '/api/v1/login', {
    headers: { origin, 'Idempotency-Key': randomUUID() },
    data: { login: 'DEMO' + suffix + '.admin', password },
  })
  assert.equal(res.status(), 200)
  worker = launch('src/worker/index.ts')
  await page.goto(origin + '/portal?view=monitor')
  const ok = page.getByText('ทำงานปกติ', { exact: true })
  await expect(ok).toBeVisible({ timeout: 40000 })
  await stop(worker)
  const start = Date.now()
  console.log('Worker stopped, waiting for the open page to detect missed cycles')
  await expect(page.getByText('Worker ไม่ตอบสนอง')).toBeVisible({ timeout: 165000 })
  assert.equal(await ready(), true)
  console.log('Web ready, administrator saw stale worker after', Date.now() - start, 'ms')
  worker = launch('src/worker/index.ts')
  await expect(ok).toBeVisible({ timeout: 40000 })
  console.log('Automatic recovery on the same page OK')
} finally {
  await browser.close()
  await stop(worker)
  await stop(server)
}
