import { setTimeout as sleep } from 'node:timers/promises'
import { pool, ready, withDB } from '../lib/server/db.ts'
const p = pool(process.env),
  stop = new AbortController()
for (const signal of ['SIGTERM', 'SIGINT']) process.once(signal, () => stop.abort())
try {
  do {
    await withDB(p, async (c) => {
      await ready(c)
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
