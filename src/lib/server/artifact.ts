import { z } from 'zod'
import { rows, change } from './db'
import { requireThat } from './access'
import { identifier } from './studio'
import type { Context, Data } from './lesson'
import { owner, progress, type Work } from '../lesson'
export async function history(ctx: Context, id: string) {
  const { s, c, run, design } = ctx
  if (!id || !s.people[id] || (design.group && !s.people[id].team)) return []
  return rows<Work>(
    c,
    'SELECT id,body,summary,sources,status,file_id,parent_id,reason FROM artifact_version WHERE run_id=? AND owner_key=? ORDER BY id DESC',
    [run, owner(design, s.people[id], id)],
  )
}
export async function artifact(ctx: Context, action: string, d: Data) {
  const { s, design, c, a, run } = ctx,
    id = a.id,
    p = s.people[id]
  requireThat(progress(p, s, design).phase === 'C')
  requireThat(d.member === id, 403, 'บัญชีเปลี่ยน กรุณาโหลดใหม่')
  if (action === 'L') {
    p.learned = z.string().trim().min(1).max(3000).parse(d.text)
    return {}
  }
  const versions = await history(ctx, id)
  const latest = versions[0]
  requireThat(
    !p.submitted && (!latest || latest.status === 'DRAFT') && (latest?.id ?? null) === d.base,
    412,
    'มีรุ่นใหม่ กรุณาเปรียบเทียบก่อนบันทึก',
  )
  const key = owner(design, p, id)
  const restore = action === 'restore' ? versions.find((x) => x.id === d.from) : undefined
  if (action === 'restore') requireThat(restore)
  const source = restore ?? d
  const body = z.string().max(12000).parse(source.body)
  const summary = z.string().max(3000).parse(source.summary)
  const sources = z.string().max(3000).parse(source.sources)
  const file = identifier.nullish().parse(source.file_id) ?? null
  if (file && !versions.some((v) => v.file_id === file))
    requireThat(
      (
        await rows(c, 'SELECT id FROM file_object WHERE id=? AND run_id=? AND member_id=? FOR UPDATE', [
          file,
          run,
          id,
        ])
      ).length,
    )
  const submit = action === 'submit'
  if (submit)
    requireThat(
      body.trim() && summary.trim() && sources.trim() && d.checked === true,
      422,
      'กรอกผลงาน สรุป แหล่งอ้างอิง และตรวจโจทย์ให้ครบ',
    )
  const result = await change(
    c,
    'INSERT INTO artifact_version(school_id,run_id,member_id,owner_key,parent_id,file_id,body,summary,sources,status) VALUES (?,?,?,?,?,?,?,?,?,?)',
    [
      a.school_id,
      run,
      id,
      key,
      latest?.id ?? null,
      file,
      body,
      summary,
      sources,
      submit ? 'SUBMITTED' : 'DRAFT',
    ],
  )
  const version = String(result.insertId)
  if (submit)
    for (const [uid, peer] of Object.entries(s.people))
      if (owner(design, peer, uid) === key) peer.submitted = version
  return { version }
}
