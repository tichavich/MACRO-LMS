import { test, expect } from '@playwright/test'
import { learning, work, play } from './support'

test('T03 T12 mandatory work alone cannot unlock C, unrelated users cannot open lessons', async ({
  page,
}) => {
  const f = await learning()
  await f.map()
  const p = f.players[0]
  for (const q of [1, 2, 3]) await p('quest', { q, text: 'คำตอบ ' + q })
  expect(await p('view')).toMatchObject({ phase: 'A2', elective: 1, missing: [] })
  await p('submit', { ...work, member: f.ids[0] }, 403)
  for (const name of ['another', 'unrelated']) {
    const client = await f.login(name, page.request)
    await play(client, f.run)('view', {}, 403)
    expect((await page.goto('/learn/' + f.run))?.status()).toBe(403)
    await expect(page.getByText('นักเรียน 0001')).toHaveCount(0)
  }
})
test('T09 separate local drafts when a device changes hands offline', async ({ page }) => {
  const f = await learning(false, false, 2)
  await f.complete()
  const url = '/learn/' + f.run
  await f.login('0001', page.request)
  await page.goto(url)
  const body = page.getByLabel('ผลงาน', { exact: true })
  await page.getByLabel(/เก็บร่างออฟไลน์/).check()
  await page.context().setOffline(true)
  await body.fill('ร่างส่วนตัวผู้เรียนคนแรก')
  await expect(page.getByText('เก็บร่างในเครื่องแล้ว')).toBeVisible()
  await page.goto('about:blank')
  await page.context().setOffline(false)
  await f.login('0002', page.request)
  await page.goto(url)
  await expect(body).toHaveValue('')
  await expect(page.getByText('ร่างส่วนตัวผู้เรียนคนแรก')).toHaveCount(0)
  expect((await f.players[1]('view')).works).toEqual([])
  await f.login('0001', page.request)
  await page.reload()
  await expect(body).toHaveValue('ร่างส่วนตัวผู้เรียนคนแรก')
})

import { send, origin, graded, mapping } from './support'
import { pool, rows, withDB } from '../src/lib/server/db'
import { execFileSync } from 'node:child_process'
import sharp from 'sharp'
test('T25 worker removes expired temporary files but keeps attached evidence', async () => {
  const f = await learning()
  await f.complete()
  const member = f.ids[0]
  const image = await sharp({ create: { width: 4, height: 4, channels: 3, background: '#123456' } })
    .png()
    .toBuffer()
  async function upload() {
    const r = await f.clients[0].post(origin + '/files/' + f.run + '/new', {
      headers: { origin, 'x-member': member, 'content-type': 'image/png' },
      data: image,
    })
    expect(r.ok()).toBeTruthy()
    return (await r.json()).id
  }
  const keep = await upload(),
    remove = await upload()
  await f.players[0]('draft', { ...work, member, file_id: keep })
  const db = pool(process.env, true)
  try {
    await withDB(db, async (c) => {
      await c.query(
        'UPDATE file_object SET created_at=UTC_TIMESTAMP()-INTERVAL 2 DAY WHERE run_id=? AND id IN (?,?)',
        [f.run, keep, remove],
      )
      execFileSync(process.execPath, ['src/worker/index.ts', '--once'], {
        env: { ...process.env, DB_NAME: process.env.TEST_DB_NAME },
      })
      expect(
        (await rows(c, 'SELECT id FROM file_object WHERE run_id=?', [f.run])).map((x) => String(x.id)),
      ).toEqual([String(keep)])
    })
  } finally {
    await db.end()
  }
})
test('T30 two distinct teachers confirm one export concurrently', async () => {
  const f = await graded()
  const assistant = (await send(await f.login('assistant'), 'home')).a.id
  await send(await f.login('admin'), 'teaching', {
    action: 'assign',
    room: f.rooms[0].id,
    teacher: assistant,
    lead: false,
    confirm: false,
    export: true,
  })
  const clients = [f.teacher, await f.login('assistant')]
  const data = { run: f.run, mapping }
  const previews = await Promise.all(clients.map((c) => send(c, 'previewExport', data)))
  expect(previews[0].digest).toBe(previews[1].digest)
  const results = await Promise.all(
    clients.map((c, i) =>
      c.post(origin + '/api/v1/export', {
        headers: { origin, 'Idempotency-Key': 'two-teachers-' + i },
        data: { ...data, digest: previews[i].digest },
      }),
    ),
  )
  expect(results.map((r) => r.status()).sort()).toEqual([200, 412])
  expect(await send(await f.login('registrar'), 'items')).toHaveLength(1)
})
