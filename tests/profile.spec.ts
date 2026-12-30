import { test, expect, type Page, type APIRequestContext } from '@playwright/test'
import { WebSocket } from 'ws'
import { once } from 'node:events'
import { fractions } from '../src/lib/design'
import { send, origin, play } from './support'
import { newSchool } from './new-school'

function report(name: string, values: number[], target: number) {
  const ordered = values.map(Math.round).sort((a, b) => a - b)
  console.log(name, {
    n: ordered.length,
    medianMs: ordered[Math.ceil(ordered.length / 2) - 1],
    p95Ms: ordered[Math.ceil(ordered.length * 0.95) - 1],
    maxMs: ordered.at(-1),
    targetMs: target,
  })
}
async function connect(client: APIRequestContext, run: string) {
  const cookie = (await client.storageState()).cookies.find((c) => c.name === 'macro')
  const socket = new WebSocket(origin.replace('http', 'ws') + '/live/' + run, {
    origin,
    headers: { cookie: 'macro=' + cookie?.value },
  })
  await once(socket, 'message')
  return socket
}
// Explicit local probe. Keep timing observations separate from correctness gates.
if (process.env.P10_PROFILE === '1')
  test('P10.5 simultaneous board, team updates and cold lesson', async ({ browser }) => {
    test.setTimeout(180000)
    const { login, room } = await newSchool(35)
    const teacher = await login('teacher')
    const version = (
      await send(teacher, 'design', { design: { ...fractions(), group: true, quiz: false } })
    ).id
    const run = (await send(teacher, 'open', { version, classId: room, due: '2030-12-31' })).id
    const teach = play(teacher, run)
    const students: APIRequestContext[] = []
    const sockets: WebSocket[] = []
    const screens: Page[] = []
    try {
      const cold: number[] = []
      for (let i = 1; i <= 35; i++) {
        const client = await login(String(i).padStart(4, '0'))
        students.push(client)
        if (i <= 5) {
          const ctx = await browser.newContext({
            storageState: await client.storageState(),
            viewport: { width: 360, height: 800 },
          })
          const page = await ctx.newPage()
          const cdp = await ctx.newCDPSession(page)
          await cdp.send('Network.enable')
          await cdp.send('Network.emulateNetworkConditions', {
            offline: false,
            latency: 150,
            downloadThroughput: 1600000 / 8,
            uploadThroughput: 750000 / 8,
            connectionType: 'cellular3g',
          })
          const start = performance.now()
          await page.goto('/learn/' + run, { waitUntil: 'commit' })
          await page.getByText('อ่านแล้ว', { exact: true }).click()
          cold.push(performance.now() - start)
          await expect(page.getByText('อ่านแล้ว', { exact: true })).toBeHidden()
          await ctx.close()
        }
      }
      report('3G', cold, 5000)
      const players = students.map((c) => play(c, run))
      const ids = (await teach('view')).roster.map((m: { id: string }) => m.id)
      expect(ids).toHaveLength(35)
      for (const p of players) {
        await p('read')
        await p('kw', { k: 'ทำอาหาร', w: 'แบ่งเท่าไร' })
      }
      for (const client of [...students, teacher]) sockets.push(await connect(client, run))
      // Optional second run with five real renderers, separate from the 36-socket baseline.
      if (process.env.P13_DOM === '1') {
        for (const client of students.slice(0, 5)) {
          const page = await browser.newPage({ storageState: await client.storageState() })
          screens.push(page)
          await page.goto('/learn/' + run)
          await expect(page.getByText('กระดานคำถาม')).toBeVisible()
        }
      }
      async function burst(group: boolean) {
        // Wait for a visible layout and two animation frames. Includes browser IPC.
        async function render(page: Page, start: number) {
          await page.waitForFunction(
            (team) => {
              const rows = Array.from(document.querySelectorAll<HTMLParagraphElement>('main p')).filter(
                (p) =>
                  p.getClientRects().length > 0 &&
                  (team
                    ? /บทบาท \d+ · 25%/.test(p.innerText)
                    : p.innerText.includes('ต้องแบ่งส่วนผสมอย่างไรให้เพียงพอสำหรับทุกคน ')),
              )
              return rows.length === (team ? 5 : 35)
            },
            group,
            { timeout: 15000 },
          )
          await page.evaluate(
            () =>
              new Promise<void>((resolve) =>
                requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
              ),
          )
          return performance.now() - start
        }
        if (group) for (const page of screens) await expect(page.getByText('ขั้นปัจจุบัน · A2')).toBeVisible()
        const start = performance.now()
        const times = Array<number>(36).fill(0)
        let reads = 0
        let failure: unknown
        const listeners = sockets.map((socket, i) => {
          const check = async () => {
            try {
              reads++
              const view = await (players[i] ?? teach)('view')
              const ready = group
                ? view.peers.length === 5 &&
                  view.peers.every((x: { percent: number }) => x.percent === 25)
                : view.questions.length === 35
              if (ready && !times[i]) times[i] = performance.now() - start
            } catch (e) {
              failure = e
            }
          }
          socket.on('message', check)
          return check
        })
        try {
          const painted = Promise.allSettled(screens.map((page) => render(page, start)))
          await Promise.all(
            players.map((p, i) =>
              group
                ? p('quest', { q: 1, text: 'คำตอบ ' + i })
                : p('question', { text: 'ต้องแบ่งส่วนผสมอย่างไรให้เพียงพอสำหรับทุกคน ' + i }),
            ),
          )
          await expect
            .poll(() => times.filter(Boolean).length, { timeout: 15000, intervals: [50, 100, 200] })
            .toBe(36)
          if (failure) throw failure
          report(group ? 'team' : 'board', times, group ? 3000 : 2000)
          console.log(group ? 'team socket reads' : 'board socket reads', reads)
          if (screens.length) {
            const rendered = (await painted).map((r) => {
              if (r.status === 'rejected') throw r.reason
              return r.value
            })
            report(group ? 'team DOM' : 'board DOM', rendered, group ? 3000 : 2000)
          }
        } finally {
          sockets.forEach((s, i) => s.off('message', listeners[i]))
        }
      }
      await burst(false)
      await teach('topics', { topics: ['แบ่ง', 'เทียบ', 'ใช้จริง'] })
      await Promise.all(players.map((p) => p('vote', { index: 0 })))
      await teach('close')
      await teach('map', { mapping: [0, 1, 1, 2, 2] })
      for (const [i, student] of ids.entries()) {
        await teach('diagnose', { student, score: null, text: 'K/W' })
        await teach('team', { student, team: 'กลุ่ม ' + Math.floor(i / 5), text: 'บทบาท ' + i })
      }
      await burst(true)
    } finally {
      for (const s of sockets) s.terminate()
      await Promise.all(screens.map((page) => page.close()))
      await Promise.all([...students, teacher].map((c) => c.dispose()))
    }
  })
