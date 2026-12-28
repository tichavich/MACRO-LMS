import { checkRun } from './alerts.ts'
import { rows } from '../lib/server/db.ts'
import { setTimeout as sleep } from 'node:timers/promises'
import { pool, ready, withDB } from '../lib/server/db.ts'
const p = pool(process.env),
  stop = new AbortController()
for (const signal of ['SIGTERM', 'SIGINT']) process.once(signal, () => stop.abort())
try {
  do {
    await withDB(p, async (c) => {
      await ready(c)
      for (const { id } of await rows(c, 'SELECT id FROM unit_run')) await checkRun(c, id, new Date())
      await c.query('DELETE FROM login_attempt WHERE created_at<UTC_TIMESTAMP()-INTERVAL 1 DAY')
      await c.query(
        'DELETE FROM file_object WHERE created_at<UTC_TIMESTAMP()-INTERVAL 1 DAY AND NOT EXISTS(SELECT 1 FROM artifact_version WHERE file_id=file_object.id)',
      )
    })
    console.log('worker ready')
    if (process.argv.includes('--once')) break
    await sleep(30000, undefined, { signal: stop.signal })
  } while (!stop.signal.aborted)
} catch {
  if (!stop.signal.aborted) {
    console.error('worker unavailable')
    process.exitCode = 1
  }
} finally {
  await p.end()
}
