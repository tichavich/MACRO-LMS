import { env } from '$env/dynamic/private'
import { json } from '@sveltejs/kit'
import { actor, requireThat } from '$lib/server/access'
import { tx, change, rows } from '$lib/server/db'
import { identifier } from '$lib/server/studio'
import { accessRun } from '$lib/server/lesson'
import { history } from '$lib/server/artifact'
import { progress } from '$lib/lesson'
import type { RequestHandler } from './$types'
import sharp from 'sharp'
import { PDFDocument } from 'pdf-lib'
const headers = {
  'cache-control': 'private,no-store',
  'x-content-type-options': 'nosniff',
  'content-security-policy': "default-src 'none'; sandbox",
}
export const POST: RequestHandler = async ({ request, url, cookies, params }) => {
  requireThat(request.headers.get('origin') === url.origin && params.id === 'new')
  const data = Buffer.from(await request.arrayBuffer())
  requireThat(data.length <= 400 * 1024, 413, 'ไฟล์เกิน 400 KiB')
  const mime = request.headers.get('content-type')
  requireThat(
    mime && ['application/pdf', 'image/jpeg', 'image/png'].includes(mime),
    415,
    'ใช้ไฟล์ PDF, JPG หรือ PNG',
  )
  return tx(env, async (c) => {
    const a = await actor(c, cookies.get('macro'))
    const ctx = await accessRun(c, a, identifier.parse(params.run))
    requireThat(
      a.id === request.headers.get('x-member') &&
        !ctx.teacher &&
        progress(ctx.s.people[a.id], ctx.s, ctx.design).phase === 'C',
    )
    let content: Buffer = data
    try {
      if (mime === 'application/pdf') {
        if (
          !data.subarray(0, 5).equals(Buffer.from('%PDF-')) ||
          !(await PDFDocument.load(data)).getPageCount()
        )
          throw Error()
      } else {
        const input = sharp(data, { limitInputPixels: 8000000, failOn: 'warning' })
        if ((await input.metadata()).format !== mime.slice(6)) throw Error()
        content = await input.rotate().toBuffer()
      }
    } catch {
      requireThat(false, 415, 'ตรวจรูปแบบไฟล์ไม่ผ่าน')
    }
    const file = await change(
      c,
      'INSERT INTO file_object(school_id,run_id,member_id,mime,content) VALUES (?,?,?,?,?)',
      [a.school_id, params.run, a.id, mime, content],
    )
    return json({ id: String(file.insertId) }, { headers })
  })
}
export const GET: RequestHandler = async ({ cookies, params }) =>
  tx(env, async (c) => {
    const a = await actor(c, cookies.get('macro'))
    const ctx = await accessRun(c, a, identifier.parse(params.run))
    const id = identifier.parse(params.id)
    if (!ctx.teacher) requireThat((await history(ctx, a.id)).some((x) => x.file_id === id))
    const [file] = await rows(
      c,
      'SELECT f.mime,f.content FROM file_object f JOIN artifact_version v ON v.file_id=f.id WHERE f.id=? AND f.run_id=? LIMIT 1',
      [id, params.run],
    )
    requireThat(file)
    return new Response(new Uint8Array(file.content), {
      headers: {
        ...headers,
        'content-type': file.mime,
        'content-disposition': 'attachment; filename="work.' + file.mime.split('/')[1] + '"',
      },
    })
  })
