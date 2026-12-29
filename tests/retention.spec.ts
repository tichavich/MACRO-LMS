import { test, expect } from '@playwright/test'
import { fixture, send } from './support'
import { pool, withDB, rows } from '../src/lib/server/db'

test('P12.2 holds, stale previews, redaction, audit and tenant isolation', async ({ page }) => {
  const f = await fixture(),
    admin = await f.login('admin', page.request),
    other = await f.login('admin', undefined, true)
  const a = (await send(admin, 'home')).a,
    b = (await send(other, 'home')).a
  await send(await f.login('teacher'), 'retention', { action: 'read' }, 403)
  const api = (action: string, data: object = {}, status = 200) =>
    send(admin, 'retention', { action, ...data }, status)
  expect(await api('read')).toMatchObject({ revision: 0, hold: true })
  await api('preview', {}, 409)
  const policy = { revision: 0, access: 7, imports: 30, hold: true }
  await api('save', { ...policy, imports: 0 }, 422)
  await api('save', policy)
  await api('save', policy, 412)
  const db = pool(process.env, true)
  try {
    await withDB(db, async (c) => {
      for (const member of [a, b]) {
        await c.query(
          `INSERT INTO session(member_id,user_id,token_hash,expires_at)
 VALUES(?,?,UNHEX(SHA2(UUID(),256)),UTC_TIMESTAMP()-INTERVAL 10 DAY)`,
          [member.id, member.user_id],
        )
        await c.query(
          `INSERT INTO invite(school_id,member_id,digest,expires_at) VALUES(?,?,UNHEX(SHA2(UUID(),256)),UTC_TIMESTAMP()-INTERVAL 8 DAY)`,
          [member.school_id, member.id],
        )
        await c.query(
          `INSERT INTO school_consent(source_id,target_id,role,digest,expires_at) VALUES(?,?,'ADMIN',UNHEX(SHA2(UUID(),256)),UTC_TIMESTAMP()-INTERVAL 8 DAY)`,
          [member.id, member === a ? b.school_id : a.school_id],
        )
        for (const confirmed of [0, 1])
          await c.query(
            `INSERT INTO import_batch(school_id,member_id,revision,snapshot,confirmed,created_at) VALUES(?,?,1,'["private"]',?,UTC_TIMESTAMP()-INTERVAL 40 DAY)`,
            [member.school_id, member.id, confirmed],
          )
      }
      const held = await api('preview')
      expect(held.counts).toEqual({ sessions: 1, invites: 1, consents: 1, imports: 2 })
      expect(JSON.stringify(held)).not.toContain('private')
      await api('apply', { digest: held.digest, confirmed: true }, 409)
      await api('save', { ...policy, revision: 1, hold: false })
      const old = await api('preview')
      await c.query('UPDATE invite SET expires_at=UTC_TIMESTAMP()+INTERVAL 1 HOUR WHERE school_id=?', [
        a.school_id,
      ])
      await api('apply', { digest: old.digest, confirmed: true }, 412)
      const current = await api('preview')
      await api('apply', { digest: current.digest, confirmed: false }, 422)
      await page.goto('/portal?view=monitor')
      await page.getByRole('button', { name: 'ตรวจรายการหมดอายุ' }).click()
      const purge = page.getByRole('button', { name: 'ล้าง 4 รายการ' })
      await expect(purge).toBeDisabled()
      await page.getByLabel(/ยืนยันลบข้อมูล/).check()
      await purge.click()
      await expect(page.getByText('ล้างข้อมูลแล้ว 4 รายการ')).toBeVisible()
      await api('apply', { digest: current.digest, confirmed: true }, 412)
      expect((await api('preview')).total).toBe(0)
      expect(
        await rows(c, 'SELECT snapshot,confirmed FROM import_batch WHERE school_id=?', [a.school_id]),
      ).toEqual([{ snapshot: '[]', confirmed: 1 }])
      expect(
        await rows(c, "SELECT action FROM audit_event WHERE school_id=? AND action='retention.apply'", [
          a.school_id,
        ]),
      ).toHaveLength(1)
      await send(other, 'retention', { action: 'save', ...policy })
      expect((await send(other, 'retention', { action: 'preview' })).total).toBe(5)
      await send(admin, 'home')
    })
  } finally {
    await db.end()
  }
})
