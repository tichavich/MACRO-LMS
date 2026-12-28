import { test } from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { pool, withDB, ready } from '../src/lib/server/db.ts'
import { migrate } from '../db/migrate.ts'
test('T14 migrations, Thai round trip on pooled connections, worker', async () => {
  const p = pool(process.env, true)
  try {
    await withDB(p, migrate)
    assert.equal(await withDB(p, migrate), 0)
    await Promise.all(
      [1, 2].map(() =>
        withDB(p, async (c) => {
          await ready(c)
          const [tables] = await c.query(
            "SELECT TABLE_NAME FROM information_schema.tables WHERE TABLE_SCHEMA=DATABASE() AND TABLE_COLLATION <> 'utf8mb4_unicode_520_ci'",
          )
          assert.deepEqual(tables, [])
          await c.query('CREATE TEMPORARY TABLE words(w VARCHAR(50))')
          await c.execute('INSERT INTO words VALUES (?),(?),(?)', ['น้ำใจ 🎓', 'ขวด', 'กา'])
          const [found] = await c.execute('SELECT w FROM words WHERE w LIKE ?', ['น้ำ%'])
          assert.deepEqual(JSON.parse(JSON.stringify(found)), [{ w: 'น้ำใจ 🎓' }])
          const [rows] = await c.query('SELECT w FROM words ORDER BY w')
          assert.deepEqual(
            JSON.parse(JSON.stringify(rows)),
            ['กา', 'ขวด', 'น้ำใจ 🎓'].map((w) => ({ w })),
          )
        }),
      ),
    )
    execFileSync(process.execPath, ['src/worker/index.ts', '--once'], {
      env: { ...process.env, DB_NAME: process.env.TEST_DB_NAME },
    })
  } finally {
    await p.end()
  }
})
