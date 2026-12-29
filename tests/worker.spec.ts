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
