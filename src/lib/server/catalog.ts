import { z } from 'zod'
import { env } from '$env/dynamic/private'
import { error } from '@sveltejs/kit'
import { listing, type Course, type Managed } from '../catalog'
import { rows, change, tx, type DB } from './db'
import { audit, requireThat, type Actor } from './access'

const idSchema = z.string().regex(/^[1-9]\d{0,18}$/)
// Select only the explicit public snapshot. Never join classroom or account data here.
export async function publishedCourses(id?: string): Promise<Course[]> {
  if (id !== undefined && !idSchema.safeParse(id).success) error(404, 'ไม่พบหลักสูตร')
  return tx(env, async (c) => {
    const data = await rows(
      c,
      `SELECT id,published,DATE_FORMAT(published_at + INTERVAL 7 HOUR,'%Y-%m-%d') publishedOn
 FROM course_listing WHERE published_at IS NOT NULL AND published IS NOT NULL
 ${id === undefined ? '' : 'AND id=?'} ORDER BY published_at DESC,id DESC`,
      id === undefined ? [] : [id],
    )
    return data.map((r) => ({
      ...listing.parse(JSON.parse(r.published)),
      id: r.id,
      publishedOn: r.publishedOn,
    }))
  })
}
export function manage(c: DB, a: Actor, d: Record<string, unknown>) {
  requireThat(['TEACHER', 'ADMIN'].includes(a.role))
  return edit(c, a, d)
}
async function edit(c: DB, a: Actor, d: Record<string, unknown>) {
  const action = z.enum(['list', 'create', 'save', 'publish', 'unpublish']).parse(d.action)
  const scope = 'school_id=? AND (owner_id=? OR ?)'
  const args = [a.school_id, a.id, a.role === 'ADMIN']
  if (action === 'list') {
    const records = await rows(
      c,
      'SELECT id,revision,draft,published_at FROM course_listing WHERE ' + scope + ' ORDER BY id DESC',
      args,
    )
    return records.map((r): Managed => ({
      id: r.id,
      revision: r.revision,
      draft: listing.parse(JSON.parse(r.draft)),
      online: !!r.published_at,
    }))
  }
  let id: string
  if (action === 'create') {
    const draft = listing.strict().parse(d.draft)
    id = String(
      (
        await change(c, 'INSERT INTO course_listing(school_id,owner_id,draft) VALUES (?,?,?)', [
          a.school_id,
          a.id,
          JSON.stringify(draft),
        ])
      ).insertId,
    )
  } else {
    id = idSchema.parse(d.id)
    const [current] = await rows(
      c,
      'SELECT draft,revision FROM course_listing WHERE ' + scope + ' AND id=? FOR UPDATE',
      [...args, id],
    )
    requireThat(current, 404, 'ไม่พบหลักสูตร')
    requireThat(current.revision === d.revision, 412, 'ข้อมูลเปลี่ยนแล้ว กรุณาโหลดใหม่ก่อนดำเนินการ')
    if (action === 'save') {
      const draft = listing.strict().parse(d.draft)
      await change(c, 'UPDATE course_listing SET draft=?, revision=revision+1 WHERE id=?', [
        JSON.stringify(draft),
        id,
      ])
    } else if (action === 'publish') {
      requireThat(d.confirmed === true, 422, 'กรุณาตรวจข้อมูลก่อนเผยแพร่')
      const snapshot = listing.parse(JSON.parse(current.draft))
      await change(
        c,
        'UPDATE course_listing SET published=?,published_at=UTC_TIMESTAMP(3),revision=revision+1 WHERE id=?',
        [JSON.stringify(snapshot), id],
      )
    } else {
      await change(
        c,
        'UPDATE course_listing SET published=NULL,published_at=NULL,revision=revision+1 WHERE id=?',
        [id],
      )
    }
  }
  await audit(c, a, 'catalog.' + action, id)
  return { id }
}
