import { cycle } from './cycle.ts'
import { setTimeout as sleep } from 'node:timers/promises'
import { pool, ready, withDB } from '../lib/server/db.ts'
const p = pool(process.env),
  stop = new AbortController()
for (const signal of ['SIGTERM', 'SIGINT']) process.once(signal, () => stop.abort())
try {
  do {
    let ok = false
    try {
      ok = await withDB(p, async (c) => {
        await ready(c)
        return cycle(c)
      })
    } catch {
      ok = false
    }
    if (ok) console.log('worker ready')
    else console.error('worker cycle incomplete')
    if (process.argv.includes('--once')) {
      if (!ok) process.exitCode = 1
      break
    }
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
