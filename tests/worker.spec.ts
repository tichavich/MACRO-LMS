import { test, expect } from '@playwright/test'
import { classroom, send } from './support'
import { pool, withDB, change } from '../src/lib/server/db'
import { checkRun } from '../src/worker/alerts'
import { execFileSync } from 'node:child_process'
test('T33 T34 count six available days once and resume on worker restart', async () => {
  const { teacher, run, login } = await classroom()
  const p = pool(process.env, true)
  try {
    await withDB(p, async (c) => {
      await change(
        c,
        "INSERT INTO school_closure(school_id,day_off,reason) SELECT school_id,'2026-01-06','holiday' FROM unit_run WHERE id=?",
        [run],
      )
      for (let i = 5; i <= 12; i++) await checkRun(c, run, new Date(Date.UTC(2026, 0, i)))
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
