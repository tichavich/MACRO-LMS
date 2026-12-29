import { pool, ready, rows, withDB } from '../src/lib/server/db.ts'
import { access, readFile } from 'node:fs/promises'
const e = process.env
async function service(mode) {
  if (mode === 'backup-age') {
    const age = Number(e.MAX_BACKUP_HOURS)
    if (!e.BACKUP_ROOT || !e.DB_NAME || !Number.isFinite(age) || age <= 0) throw Error()
    const dir = (await readFile(e.BACKUP_ROOT + '/' + e.DB_NAME + '.latest', 'utf8')).trim()
    if (!dir.startsWith(e.DB_NAME + '-') || !/^[a-zA-Z0-9_-]+$/.test(dir)) throw Error()
    const prefix = e.BACKUP_ROOT + '/' + dir + '/'
    await access(prefix + 'SHA256SUMS')
    await access(prefix + 'data.sql.gz')
    const elapsed = Date.now() - Date.parse((await readFile(prefix + 'created', 'utf8')).trim())
    if (!(elapsed >= 0 && elapsed <= age * 3600000)) throw Error()
    return
  }
  if (!['preflight', 'health'].includes(mode)) throw Error()
  if (mode === 'preflight') {
    await access('build/handler.js')
    const origin = new URL(e.ORIGIN)
    if (
      Number(process.versions.node.split('.')[0]) < 24 ||
      origin.origin !== e.ORIGIN ||
      origin.protocol !== 'https:' ||
      e.HOST !== '127.0.0.1' ||
      !e.DB_PASSWORD ||
      !e.DB_USER ||
      e.DB_USER === 'root' ||
      !e.DB_NAME ||
      /test$/i.test(e.DB_NAME) ||
      e.NODE_ENV !== 'production' ||
      ['ENABLE_AI', 'ENABLE_PUBLICATION', 'ENABLE_MIS_API', 'ENABLE_DEMO_SEED'].some(
        (k) => e[k] !== 'false',
      )
    )
      throw Error()
  }
  const port = Number(e.PORT)
  if (!Number.isInteger(port) || port < 1024 || port > 65535) throw Error()
  const db = pool(e)
  try {
    await withDB(db, async (c) => {
      await ready(c)
      if (mode === 'health') {
        for (const name of ['live', 'ready']) {
          const res = await fetch('http://127.0.0.1:' + port + '/health/' + name, {
            signal: AbortSignal.timeout(5000),
            redirect: 'error',
          })
          if (!res.ok || (await res.json()).status !== name) throw Error()
        }
        const [bad] = await rows(
          c,
          `SELECT COUNT(*) n FROM school s LEFT JOIN worker_cycle w ON s.id=w.school_id
 WHERE w.started_at IS NULL OR w.failures>0 OR TIMESTAMPDIFF(SECOND,COALESCE(w.finished_at,w.progress_at),UTC_TIMESTAMP(3))>=120
 OR EXISTS(SELECT 1 FROM worker_job j WHERE j.school_id=s.id AND j.status='DEAD')`,
        )
        if (Number(bad.n)) throw Error()
      }
    })
  } finally {
    await db.end()
  }
}
const mode = process.argv[2]
try {
  await service(mode)
  console.log(JSON.stringify({ check: mode, ok: true }))
} catch {
  console.error(JSON.stringify({ check: mode, ok: false }))
  process.exitCode = 1
}
