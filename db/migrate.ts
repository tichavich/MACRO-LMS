import { readFile, readdir } from 'node:fs/promises'
import { createHash } from 'node:crypto'
import { pool, withDB, rows, collation, type DB } from '../src/lib/server/db.ts'
export async function migrate(c: DB) {
  const dir = new URL('./migrations/', import.meta.url)
  const files = (await readdir(dir)).filter((x) => x.endsWith('.sql')).sort()
  const [db] = await rows(c, 'SELECT @@collation_database dc,DATABASE() db')
  if (db.dc !== collation) throw Error('Unexpected collation')
  const lock = 'macro:' + db.db
  if (!(await rows(c, 'SELECT GET_LOCK(?,10) ok', [lock]))[0].ok) throw Error('Migration busy')
  try {
    await c.query(
      'CREATE TABLE IF NOT EXISTS schema_migration(filename VARCHAR(191) PRIMARY KEY,checksum BINARY(32) NOT NULL,applied_at DATETIME(3) DEFAULT CURRENT_TIMESTAMP(3)) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_520_ci',
    )
    const old = await rows(c, 'SELECT * FROM schema_migration ORDER BY filename')
    if (old.length > files.length) throw Error('Missing migrations')
    for (const [i, file] of files.entries()) {
      const sql = await readFile(new URL(file, dir), 'utf8'),
        hash = createHash('sha256').update(sql).digest()
      if (
        !file.startsWith(String(i + 1).padStart(3, '0') + '_') ||
        (old[i] && (old[i].filename !== file || !hash.equals(old[i].checksum)))
      )
        throw Error('Invalid migration ' + file)
      if (!old[i]) {
        await c.query(sql)
        await c.execute('INSERT INTO schema_migration(filename,checksum) VALUES(?,?)', [file, hash])
      }
    }
    return files.length - old.length
  } finally {
    await c.query('SELECT RELEASE_LOCK(?)', [lock])
  }
}
if (import.meta.main) {
  const p = pool(process.env, process.argv.includes('--test'))
  try {
    console.log('Migrations applied', await withDB(p, migrate))
  } finally {
    await p.end()
  }
}
