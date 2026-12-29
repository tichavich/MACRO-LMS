import { test, expect } from '@playwright/test'
import { learning, origin, work } from './support'
import sharp from 'sharp'
test('T04 T09 T12 T15 T24 T25 group history, private upload and L', async ({ page }) => {
  const {
    complete,
    run,
    ids: [member, b],
    players: [p, peer],
    clients: [client],
    login,
    teacher,
  } = await learning(true, false, 2)
  await complete()
  const upload = (data: Buffer) =>
    client.post(origin + '/files/' + run + '/new', {
      headers: { origin, 'x-member': member, 'content-type': 'image/png' },
      data,
    })
  expect((await upload(Buffer.from('test'))).status()).toBe(415)
  expect((await upload(Buffer.alloc(420000))).status()).toBe(413)
  const image = await sharp({ create: { width: 4, height: 4, channels: 3, background: '#123456' } })
    .png()
    .toBuffer()
  const file_id = (await (await upload(image)).json()).id
  const path = origin + '/files/' + run + '/' + file_id
  expect((await client.get(path)).status()).toBe(403)
  let base = null
  for (let i = 0; i < 12; i++)
    base = (await p('draft', { ...work, base, member, file_id, body: work.body + i })).version
  expect((await teacher.get(path)).status()).toBe(200)
  for (const role of ['another', '0003', 'parent'])
    expect((await (await login(role)).get(path)).status()).toBe(403)
  await peer('draft', { ...work, member: b }, 412)
  await peer('draft', { ...work, member, base }, 403)
  const versions = (await peer('view')).works
  expect(versions).toHaveLength(12)
  base = (await peer('restore', { base, member: b, from: versions[11].id })).version
  await login('0001', page.request)
  await page.goto('/learn/' + run)
  await expect(page.getByLabel('ผลงาน', { exact: true })).toHaveValue(work.body + '0')
  await page.getByLabel(/เก็บร่างออฟไลน์/).check()
  await page.context().setOffline(true)
  await page.getByLabel('ผลงาน', { exact: true }).fill('ร่างทดลองออฟไลน์')
  await expect(page.getByText('เก็บร่างในเครื่องแล้ว')).toBeVisible()
  await expect
    .poll(() =>
      page.evaluate(async () => {
        const db = await new Promise<IDBDatabase>((resolve) => {
          const req = indexedDB.open('keyval-store')
          req.onsuccess = () => resolve(req.result)
        })
        return new Promise<string>((resolve) => {
          const req = db.transaction('keyval').objectStore('keyval').getAll()
          req.onsuccess = () => {
            const record = req.result[0]
            resolve(
              record?.cipher instanceof ArrayBuffer &&
                record.iv.length === 12 &&
                record.expires > Date.now() &&
                !('body' in record) &&
                !('key' in record)
                ? 'encrypted'
                : 'missing',
            )
          }
        })
      }),
    )
    .toBe('encrypted')
  await page.context().setOffline(false)
  await expect.poll(async () => (await p('view')).works[0].body).toBe('ร่างทดลองออฟไลน์')
  base = (await p('view')).works[0].id
  const submit = { ...work, base, member }
  const res = await p('submit', submit, 200, 'same-key')
  expect(await p('submit', submit, 200, 'same-key')).toEqual(res)
  await p('L', { member, text: 'เรียนรู้การแบ่ง' })
  expect((await p('view')).phase).toBe('R')
  expect((await peer('view')).phase).toBe('C')
  await peer('L', { member: b, text: 'เรียนรู้การเทียบ' })
  expect(await peer('view')).toMatchObject({ phase: 'R', p: { w: 'วิธีแบ่ง 1', submitted: res.version } })
})

import { PDFDocument } from 'pdf-lib'
test('P12.3 static files only, no author metadata, authorized draft keys and local removal', async ({
  page,
}) => {
  const f = await learning(false, false, 2)
  await f.complete()
  const member = f.ids[0]
  await f.players[1]('draftKey', { member }, 403)
  await f.teach('draftKey', { member }, 403)
  const upload = (data: Buffer, ext = 'pdf') =>
    f.clients[0].post(origin + '/files/' + f.run + '/new', {
      headers: {
        origin,
        'content-type': 'application/pdf',
        'x-member': member,
        'x-file-extension': ext,
      },
      data,
    })
  const pdf = await PDFDocument.create()
  pdf.addPage()
  pdf.setAuthor('Mock author')
  const plain = Buffer.from(await pdf.save())
  expect((await upload(plain, 'png')).status()).toBe(415)
  const res = await upload(plain)
  expect(res.status()).toBe(200)
  const file_id = (await res.json()).id
  pdf.addJavaScript('test', 'void 0')
  expect((await upload(Buffer.from(await pdf.save()))).status()).toBe(415)
  await f.players[0]('draft', { ...work, member, file_id })
  const download = await f.teacher.get(origin + '/files/' + f.run + '/' + file_id)
  expect(download.headers()['content-disposition']).toContain('attachment')
  expect((await PDFDocument.load(await download.body())).getAuthor()).toBeUndefined()
  await f.login('0001', page.request)
  await page.goto('/learn/' + f.run)
  const toggle = page.getByLabel(/เก็บร่างออฟไลน์/)
  await toggle.check()
  await page.context().setOffline(true)
  await page.getByLabel('ผลงาน', { exact: true }).fill('ทดสอบล้างร่าง')
  await expect(page.getByText('เก็บร่างในเครื่องแล้ว')).toBeVisible()
  await toggle.uncheck()
  await expect(page.getByText('ลบร่างในเครื่องแล้ว')).toBeVisible()
  expect(
    await page.evaluate(
      () =>
        new Promise<number>((resolve, reject) => {
          const req = indexedDB.open('keyval-store')
          req.onerror = () => reject(req.error)
          req.onsuccess = () => {
            const count = req.result.transaction('keyval').objectStore('keyval').count()
            count.onsuccess = () => resolve(count.result)
          }
        }),
    ),
  ).toBe(0)
  await page.goto('about:blank')
  await page.context().setOffline(false)
  await page.goto('/learn/' + f.run)
  expect((await f.players[0]('view')).works.map((w: typeof work) => w.body)).toEqual([work.body])
  await expect(toggle).toBeEnabled()
  await expect(page.getByLabel('ผลงาน', { exact: true })).toHaveValue(work.body)
})

test('P12.3 an expired device draft is discarded on next open', async ({ page }) => {
  const f = await learning()
  await f.complete()
  await f.login('0001', page.request)
  const now = Date.now()
  await page.clock.setFixedTime(new Date(now))
  await page.goto('/learn/' + f.run)
  const local = page.getByLabel(/เก็บร่างออฟไลน์/)
  await local.check()
  await page.context().setOffline(true)
  const body = page.getByLabel('ผลงาน', { exact: true })
  await body.fill('หมดอายุ')
  await expect(page.getByText('เก็บร่างในเครื่องแล้ว')).toBeVisible()
  await page.goto('about:blank')
  await page.clock.setFixedTime(new Date(now + 86401000))
  await page.context().setOffline(false)
  await page.goto('/learn/' + f.run)
  await expect(local).toBeEnabled()
  await expect(local).not.toBeChecked()
  expect((await f.players[0]('view')).works).toEqual([])
  await expect(body).toHaveValue('')
})
