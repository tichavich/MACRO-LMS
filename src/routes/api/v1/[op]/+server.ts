import { bank } from '$lib/server/bank'
import { summary } from '$lib/server/summary'
import { retention } from '$lib/server/retention'
import { monitor } from '$lib/server/monitor'
import { families, calendar } from '$lib/server/care'
import { choices, consent, accept } from '$lib/server/identity'
import { teaching } from '$lib/server/teaching'
import { id } from '$lib/server/school'
import { members } from '$lib/server/members'
import { schoolAdmin } from '$lib/server/school'
import { manage } from '$lib/server/catalog'
import { registry } from '$lib/server/registry'
import { lesson } from '$lib/server/lesson'
import { studio } from '$lib/server/studio'
import { json, isHttpError } from '@sveltejs/kit'
import { env } from '$env/dynamic/private'
import { randomBytes } from 'node:crypto'
import { hash, verify } from '@node-rs/argon2'
import { z } from 'zod'
import type { RequestHandler } from './$types'
import { tx, rows, change } from '$lib/server/db'
import { actor, requireThat, sha } from '$lib/server/access'
import { roster } from '$lib/server/roster'
const headers = { 'cache-control': 'private, no-store' }
export const POST: RequestHandler = async ({ request, cookies, url, params: { op } }) => {
  try {
    requireThat(
      request.headers.get('origin') === url.origin &&
        request.headers.get('content-type') === 'application/json',
    )
    const d = z.record(z.string(), z.unknown()).parse(await request.json())
    const output = await tx(
      env,
      async (c) => {
        async function start(user: string, member: string) {
          const token = randomBytes(32).toString('hex')
          await change(
            c,
            'INSERT INTO session(user_id,member_id,token_hash,expires_at) VALUES (?,?,?,UTC_TIMESTAMP()+INTERVAL 8 HOUR)',
            [user, member, sha(token)],
          )
          cookies.set('macro', token, {
            path: '/',
            sameSite: 'lax',
            httpOnly: true,
            secure: url.protocol === 'https:',
            maxAge: 28800,
          })
          return { ok: true }
        }
        if (op === 'login') {
          const login = z.string().trim().toLowerCase().min(1).max(191).parse(d.login)
          const password = z.string().max(256).parse(d.password)
          const digest = sha(login)
          requireThat(
            (
              await rows(
                c,
                'SELECT COUNT(*) n FROM login_attempt WHERE login_hash=? AND created_at>UTC_TIMESTAMP()-INTERVAL 10 MINUTE',
                [digest],
              )
            )[0].n < 8,
            429,
            'ลองอีกครั้งใน 10 นาที',
          )
          const [u] = await rows(
            c,
            `SELECT u.*,m.id mid FROM user_account u JOIN school_member m ON u.id=m.user_id WHERE u.login=? AND u.status='ACTIVE' AND m.active ORDER BY m.id LIMIT 1`,
            [login],
          )
          if (!u || !(await verify(u.password_hash.toString(), password))) {
            await change(c, 'INSERT INTO login_attempt(login_hash) VALUES (?)', [digest])
            return null
          }
          const available = await choices(c, u.id)
          if (available.length > 1 && d.member === undefined) return { choices: available }
          const selected =
            d.member === undefined ? available[0] : available.find((x) => x.id === d.member)
          requireThat(selected)
          return start(u.id, selected.id)
        }
        if (op === 'activate') {
          const pw = z.string().min(12).max(256).parse(d.password)
          const [i] = await rows(
            c,
            'SELECT i.id,m.user_id FROM invite i JOIN school_member m ON i.member_id=m.id WHERE digest=? AND m.active AND used_at IS NULL AND expires_at>UTC_TIMESTAMP() FOR UPDATE',
            [sha(z.string().parse(d.token))],
          )
          requireThat(i, 422, 'รหัสหมดอายุหรือใช้ไปแล้ว')
          const linked = await rows(c, 'SELECT id FROM school_member WHERE user_id=? FOR UPDATE', [
            i.user_id,
          ])
          requireThat(linked.length === 1, 422, 'รหัสหมดอายุหรือใช้ไปแล้ว')
          const updated = await change(
            c,
            "UPDATE user_account SET password_hash=?,status='ACTIVE' WHERE id=? AND status IN ('INVITED','ACTIVE')",
            [await hash(pw, { algorithm: 2 }), i.user_id],
          )
          requireThat(updated.affectedRows, 422, 'รหัสหมดอายุหรือใช้ไปแล้ว')
          await change(c, 'UPDATE session SET revoked_at=UTC_TIMESTAMP() WHERE user_id=?', [i.user_id])
          await change(c, 'UPDATE invite SET used_at=UTC_TIMESTAMP() WHERE id=?', [i.id])
          return { ok: true }
        }
        const token = cookies.get('macro')
        if (op === 'logout') {
          await change(c, 'UPDATE session SET revoked_at=UTC_TIMESTAMP() WHERE token_hash=?', [
            sha(token ?? ''),
          ])
          cookies.delete('macro', { path: '/' })
          return { ok: true }
        }
        const a = await actor(c, token)
        const expected = request.headers.get('X-Macro-Member')
        requireThat(!expected || expected === a.id, 401, 'บทบาทเปลี่ยนแล้ว')
        if (op === 'session') return { ok: true }
        if (op === 'identities') return choices(c, a.user_id)
        if (op === 'switch') {
          const member = id.parse(d.member)
          requireThat((await choices(c, a.user_id)).some((x) => x.id === member))
          const old = await change(
            c,
            'UPDATE session SET revoked_at=UTC_TIMESTAMP() WHERE token_hash=? AND revoked_at IS NULL',
            [sha(token ?? '')],
          )
          requireThat(old.affectedRows, 401)
          return start(a.user_id, member)
        }
        if (op === 'consent') return consent(c, a, d)
        if (op === 'accept') return accept(c, a, d)
        if (op === 'families') return families(c, a, d)
        if (op === 'myProgress' || op === 'childProgress') return summary(c, a, op, d)
        if (op === 'retention') return retention(c, a, d)
        if (op === 'monitor') return monitor(c, a, d.retry === undefined ? undefined : id.parse(d.retry))
        if (op === 'calendar') return calendar(c, a, d)
        if (op === 'teaching') return teaching(c, a, d)
        if (op === 'members') return members(c, a, d)
        if (op === 'school') return schoolAdmin(c, a, d)
        if (op === 'catalog') return manage(c, a, d)
        if (['items', 'reconcile', 'download', 'previewExport', 'export'].includes(op))
          return registry(c, a, op, d, request.headers.get('idempotency-key'))
        if (op === 'lesson') return lesson(c, a, d, request.headers.get('idempotency-key'))
        if (op === 'bank') return bank(c, a, d)
        if (['runs', 'versions', 'design', 'open'].includes(op)) return studio(c, a, op, d)
        return roster(c, a, op, d)
      },
      2,
    )
    return output === null
      ? json({ message: 'ชื่อผู้ใช้หรือรหัสผ่านไม่ถูกต้อง' }, { headers, status: 401 })
      : json(output, { headers })
  } catch (e) {
    if (isHttpError(e)) return json(e.body, { headers, status: e.status })
    if (e instanceof z.ZodError || e instanceof SyntaxError)
      return json({ message: 'กรุณาตรวจข้อมูลให้ครบถ้วน' }, { status: 422, headers })
    if ((e as { code?: string }).code === 'ER_DUP_ENTRY')
      return json({ message: 'ข้อมูลซ้ำ' }, { status: 409, headers })
    throw e
  }
}
