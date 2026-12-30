import { z } from 'zod'
import { questionSchema } from '../design'
import { change, rows, type DB } from './db'
import { audit, requireThat, sha, type Actor } from './access'
import { identifier } from './studio'

export async function bank(c: DB, a: Actor, data: unknown) {
  requireThat(a.role === 'TEACHER')
  const d = z
    .discriminatedUnion('action', [
      z.strictObject({ action: z.literal('save'), question: questionSchema }),
      z.strictObject({ action: z.literal('archive'), id: identifier }),
      z.strictObject({
        action: z.literal('list'),
        search: z.string().trim().max(120).default(''),
        before: identifier.optional(),
      }),
    ])
    .parse(data)
  const owner = [a.school_id, a.id]
  if (d.action === 'save') {
    const payload = JSON.stringify(d.question)
    const result = await change(
      c,
      `INSERT INTO question_bank(school_id,author_id,question,fingerprint)
 VALUES (?,?,?,?) ON DUPLICATE KEY UPDATE id=LAST_INSERT_ID(id),archived=FALSE`,
      [...owner, payload, sha(payload)],
    )
    const id = String(result.insertId)
    await audit(c, a, 'bankSave', id)
    return { id }
  }
  if (d.action === 'archive') {
    const update = await change(
      c,
      'UPDATE question_bank SET archived=TRUE WHERE school_id=? AND author_id=? AND id=? AND NOT archived',
      [...owner, d.id],
    )
    requireThat(update.affectedRows)
    await audit(c, a, 'bankArchive', d.id)
    return { ok: true }
  }
  const list = await rows(
    c,
    `SELECT id,question FROM question_bank WHERE school_id=? AND author_id=? AND NOT archived
 AND LOCATE(?,JSON_UNQUOTE(JSON_EXTRACT(question,'$.prompt')))>0 ` +
      (d.before ? 'AND id<? ' : '') +
      'ORDER BY id DESC LIMIT 11',
    [...owner, d.search, ...(d.before ? [d.before] : [])],
  )
  return {
    items: list.slice(0, 10).map((r) => ({ id: r.id, question: JSON.parse(r.question) })),
    more: list.length > 10,
  }
}
