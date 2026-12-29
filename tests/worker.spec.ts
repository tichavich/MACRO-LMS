import { test, expect } from '@playwright/test'
import { classroom, send, presented, learning } from './support'
import { pool, withDB, rows } from '../src/lib/server/db'
import { checkRun } from '../src/worker/alerts'
import { execFileSync } from 'node:child_process'
test('T33 T34 count six available days once and resume on worker restart', async () => {
  const { teacher, run, login } = await classroom()
  const p = pool(process.env, true)
  try {
    await withDB(p, async (c) => {
      const admin = await login('admin')
      await send(admin, 'calendar', { action: 'close', day: '2026-01-06', reason: 'วันหยุด' })
      for (let i = 5; i <= 12; i++) await checkRun(c, run, new Date(Date.UTC(2026, 0, i)))
      await send(admin, 'calendar', { action: 'close', day: '2026-01-05', reason: 'นับไปแล้ว' }, 409)
      expect((await send(teacher, 'home')).alerts).toHaveLength(0)
      await checkRun(c, run, new Date('2026-01-13'))
      await checkRun(c, run, new Date('2026-01-13'))
    })
    for (let i = 0; i < 2; i++)
      execFileSync(process.execPath, ['src/worker/index.ts', '--once'], {
        env: { ...process.env, DB_NAME: process.env.TEST_DB_NAME },
      })
    expect((await send(teacher, 'home')).alerts).toHaveLength(5)
    expect((await send(await login('parent'), 'home')).alerts).toHaveLength(0)
    expect((await send(await login('another'), 'home')).alerts).toHaveLength(0)
  } finally {
    await p.end()
  }
})
test('P10.4 T33 waiting for diagnosis or feedback adds no study days', async () => {
  const diagnosis = await learning()
  await diagnosis.teach('topics', { topics: ['แบ่ง', 'เทียบ', 'ใช้จริง'] })
  await diagnosis.players[0]('vote', { index: 0 })
  const feedback = await presented()
  const poolDB = pool(process.env, true)
  try {
    await withDB(poolDB, async (c) => {
      for (const f of [diagnosis, feedback]) {
        for (let i = 5; i <= 13; i++) await checkRun(c, f.run, new Date(Date.UTC(2026, 0, i)))
        expect(
          await rows(c, 'SELECT id FROM study_day WHERE run_id=? AND member_id=?', [f.run, f.ids[0]]),
        ).toHaveLength(0)
        expect(
          await rows(c, 'SELECT id FROM teacher_alert WHERE run_id=? AND member_id=?', [
            f.run,
            f.ids[0],
          ]),
        ).toHaveLength(0)
      }
    })
  } finally {
    await poolDB.end()
  }
})
import { schoolCycle } from '../src/worker/cycle'
import AxeBuilder from '@axe-core/playwright'
test('P11.3 admin monitoring is school scoped and recovers without disclosing errors', async ({
  page,
}) => {
  const f = await classroom(),
    admin = await f.login('admin', page.request),
    other = await f.login('admin', undefined, true)
  const school = (await send(admin, 'home')).a.school_id
  await send(f.teacher, 'monitor', {}, 403)
  await send(await f.login('registrar'), 'monitor', {}, 403)
  expect((await send(admin, 'monitor')).status).toBe('UNKNOWN')
  const db = pool(process.env, true)
  try {
    await withDB(db, async (c) => {
      await schoolCycle(c, school)
      const first = await send(admin, 'monitor')
      expect(first).toMatchObject({ status: 'OK', total: 1, pending: 0, failures: 0 })
      expect(first.success).toBeTruthy()
      expect((await send(other, 'monitor')).status).toBe('UNKNOWN')
      await schoolCycle(c, school, async () => {
        throw Error('sensitive child text')
      })
      const failed = await send(admin, 'monitor')
      expect(failed).toMatchObject({
        status: 'FAILED',
        last_error: 'ALERTS',
        failures: 1,
        success: first.success,
      })
      expect(JSON.stringify(failed)).not.toContain('sensitive')
      await c.query(
        'UPDATE worker_cycle SET started_at=UTC_TIMESTAMP()-INTERVAL 4 MINUTE,finished_at=NULL WHERE school_id=?',
        [school],
      )
      expect((await send(admin, 'monitor')).status).toBe('RUNNING')
      await c.query(
        'UPDATE worker_cycle SET started_at=UTC_TIMESTAMP()-INTERVAL 4 MINUTE,finished_at=UTC_TIMESTAMP()-INTERVAL 3 MINUTE,failed_at=UTC_TIMESTAMP()-INTERVAL 3 MINUTE,succeeded_at=UTC_TIMESTAMP()-INTERVAL 5 MINUTE WHERE school_id=?',
        [school],
      )
      await page.setViewportSize({ width: 1440, height: 1000 })
      await page.goto('/portal')
      await expect(page.getByText('Worker ไม่ตอบสนอง')).toBeVisible()
      await page.getByText('ตรวจสถานะระบบ', { exact: true }).click()
      await expect(page.getByText('ตรวจแจ้งเตือนครู', { exact: true })).toBeVisible()
      await expect(page.getByText('เชื่อมต่อแล้ว', { exact: true })).toBeVisible()
      if (process.env.P11_SHOTS)
        await page.screenshot({ path: process.env.P11_SHOTS + '/worker-warning.png', fullPage: true })
      const restart = () =>
        execFileSync(process.execPath, ['src/worker/index.ts', '--once'], {
          env: { ...process.env, DB_NAME: process.env.TEST_DB_NAME },
        })
      expect(failed.jobs).toMatchObject([{ status: 'RETRY', attempts: 1 }])
      await c.query('UPDATE worker_job SET next_at=UTC_TIMESTAMP() WHERE school_id=?', [school])
      restart()
      restart()
      await page.getByText('ตรวจอีกครั้ง').click()
      await expect(page.getByText('ทำงานปกติ', { exact: true })).toBeVisible()
      const ok = await send(admin, 'monitor')
      expect(ok).toMatchObject({ status: 'OK', pending: 0, failures: 0, alerts: 0 })
      expect(ok.failure).toBeTruthy()
      if (process.env.P11_SHOTS)
        await page.screenshot({ path: process.env.P11_SHOTS + '/worker-ready.png', fullPage: true })
      await page.locator('html').evaluate((el) => (el.style.fontSize = '20px'))
      for (const width of [360, 768, 1024, 1440]) {
        await page.setViewportSize({ width, height: 800 })
        expect(await page.evaluate(() => document.body.scrollWidth)).toBeLessThanOrEqual(width)
      }
      expect((await new AxeBuilder({ page }).analyze()).violations.map((v) => v.id)).toEqual([])
    })
  } finally {
    await db.end()
  }
})

import { claim, processJob } from '../src/worker/queue'
test('P12.1 durable leases, atomic rollback, timed retries, dead jobs and school-scoped redrive', async ({
  page,
}) => {
  const f = await classroom(),
    admin = await f.login('admin', page.request),
    other = await f.login('admin', undefined, true)
  const school = (await send(admin, 'home')).a.school_id,
    p = pool(process.env, true)
  try {
    await withDB(p, async (c) => {
      await schoolCycle(c, school)
      const claims = await Promise.all([1, 2].map(() => withDB(p, (db) => claim(db, school, f.run))))
      expect(claims.filter(Boolean)).toHaveLength(1)
      const job = async () =>
        (
          await rows(
            c,
            'SELECT *,TIMESTAMPDIFF(SECOND,failed_at,next_at) delay FROM worker_job WHERE run_id=?',
            [f.run],
          )
        )[0]
      await c.query(
        'UPDATE worker_job SET lease_until=UTC_TIMESTAMP()-INTERVAL 1 SECOND WHERE run_id=?',
        [f.run],
      )
      expect(await claim(c, school, f.run)).toBeNull()
      expect(await job()).toMatchObject({
        attempts: 1,
        status: 'RETRY',
        failure: 'TIMEOUT',
        delay: '30',
      })
      expect(await claim(c, school, f.run)).toBeNull()
      for (let i = 2; i <= 5; i++) {
        await c.query('UPDATE worker_job SET next_at=UTC_TIMESTAMP() WHERE run_id=?', [f.run])
        expect(
          await processJob(c, school, f.run, async (db) => {
            await db.query('UPDATE unit_run SET revision=revision+1 WHERE id=?', [f.run])
            throw Error('do not log')
          }),
        ).toBe(false)
        expect(await job()).toMatchObject({
          attempts: i,
          status: i === 5 ? 'DEAD' : 'RETRY',
          delay: String(30 * 2 ** (i - 1)),
        })
      }
      expect((await rows(c, 'SELECT revision FROM unit_run WHERE id=?', [f.run]))[0].revision).toBe(1)
      expect(await claim(c, school, f.run)).toBeNull()
      expect((await send(other, 'monitor')).jobs).toEqual([])
      await send(other, 'monitor', { retry: f.run }, 409)
      await send(f.teacher, 'monitor', { retry: f.run }, 403)
      await page.goto('/portal?view=monitor')
      const retry = page.getByRole('button', { name: 'ลองใหม่หน่วย #' + f.run })
      await retry.click({ timeout: 6000 })
      await expect(retry).toHaveCount(0)
      await send(admin, 'monitor', { retry: f.run }, 409)
      expect(await schoolCycle(c, school)).toBe(true)
      expect(await job()).toMatchObject({ attempts: 0, status: 'READY', lease_token: null })
      expect(
        await rows(c, "SELECT id FROM audit_event WHERE school_id=? AND action='WORKER_RETRY'", [
          school,
        ]),
      ).toHaveLength(1)
    })
  } finally {
    await p.end()
  }
})
