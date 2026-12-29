import { z } from 'zod'
import { requireThat, audit, sha, type Actor } from './access'
import { rows, change, type DB } from './db'

const days = z.number().int().min(1).max(3650)
const request = z.discriminatedUnion('action', [
  z.object({ action: z.literal('read') }),
  z.object({
    action: z.literal('save'),
    revision: z.number().int().nonnegative(),
    access: days,
    imports: days,
    hold: z.boolean(),
  }),
  z.object({ action: z.literal('preview') }),
  z.object({ action: z.literal('apply'), digest: z.string().length(64), confirmed: z.literal(true) }),
])
export async function retention(c: DB, a: Actor, data: unknown) {
  requireThat(a.role === 'ADMIN')
  const d = request.parse(data),
    school = a.school_id
  // Serialize policy edits and purges, including the first insert.
  if (d.action === 'save') await rows(c, 'SELECT id FROM school WHERE id=? FOR UPDATE', [school])
  const [saved] = await rows(
    c,
    `SELECT * FROM retention_policy WHERE school_id=? ${d.action === 'read' ? '' : 'FOR UPDATE'}`,
    [school],
  )
  const revision = saved?.revision ?? 0
  if (d.action === 'read')
    return {
      revision,
      access: saved?.access_days,
      imports: saved?.import_days,
      hold: !saved || Boolean(saved.hold),
    }
  if (d.action === 'save') {
    requireThat(d.revision === revision, 412, 'นโยบายเปลี่ยนแล้ว กรุณาโหลดหน้าใหม่')
    await change(
      c,
      `INSERT INTO retention_policy(school_id,access_days,import_days,hold) VALUES(?,?,?,?)
 ON DUPLICATE KEY UPDATE revision=revision+1,access_days=VALUES(access_days),import_days=VALUES(import_days),hold=VALUES(hold)`,
      [school, d.access, d.imports, d.hold],
    )
    await audit(c, a, 'retention.policy', [revision + 1, d.access, d.imports, Number(d.hold)].join('/'))
    return { revision: revision + 1 }
  }
  requireThat(saved, 409, 'กรุณากำหนดนโยบายก่อน')
  const lock = d.action === 'apply' ? ' FOR UPDATE' : ''
  // All tables and column names are constants. Keep only row identities for the preview.
  const expired = async (table: string, key: string, scope: string) =>
    rows(
      c,
      `SELECT x.${key} id,x.expires_at FROM ${table} x ${scope}
 AND x.expires_at < UTC_TIMESTAMP()-INTERVAL ? DAY ORDER BY x.${key} LIMIT 500${lock}`,
      [school, saved.access_days],
    )
  const sessions = await expired(
    'session',
    'id',
    'JOIN school_member m ON m.id=x.member_id WHERE m.school_id=?',
  )
  const invites = await expired('invite', 'id', 'WHERE x.school_id=?')
  const consents = await expired(
    'school_consent',
    'source_id',
    'JOIN school_member m ON m.id=x.source_id WHERE m.school_id=?',
  )
  const imports = await rows(
    c,
    `SELECT id,confirmed FROM import_batch WHERE school_id=? AND cleared_at IS NULL AND created_at<UTC_TIMESTAMP()-INTERVAL ? DAY ORDER BY id LIMIT 500${lock}`,
    [school, saved.import_days],
  )
  const counts = {
    sessions: sessions.length,
    invites: invites.length,
    consents: consents.length,
    imports: imports.length,
  }
  const total = Object.values(counts).reduce((n, v) => n + v, 0)
  const digest = sha(
    JSON.stringify([school, a.id, revision, sessions, invites, consents, imports]),
  ).toString('hex')
  if (d.action === 'preview') return { counts, total, digest, hold: Boolean(saved.hold), revision }
  requireThat(!saved.hold, 409, 'โรงเรียนระงับการล้างข้อมูล')
  requireThat(total && digest === d.digest, 412, 'ข้อมูลเปลี่ยน กรุณาตรวจรายการใหม่')
  // Rows are locked above until the API transaction commits. Preserve confirmed import IDs.
  for (const [table, key, list] of [
    ['session', 'id', sessions],
    ['invite', 'id', invites],
    ['school_consent', 'source_id', consents],
  ] as const) {
    if (list.length) await change(c, `DELETE FROM ${table} WHERE ${key} IN (?)`, [list.map((x) => x.id)])
  }
  if (imports.length) {
    const ids = imports.map((x) => x.id)
    await change(
      c,
      "UPDATE import_batch SET snapshot='[]',cleared_at=UTC_TIMESTAMP(3) WHERE school_id=? AND confirmed=1 AND id IN (?)",
      [school, ids],
    )
    await change(c, 'DELETE FROM import_batch WHERE school_id=? AND confirmed=0 AND id IN (?)', [
      school,
      ids,
    ])
  }
  await audit(c, a, 'retention.apply', [revision, ...Object.values(counts)].join('/'))
  return { total }
}
