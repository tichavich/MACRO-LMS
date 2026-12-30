import { test, expect } from '@playwright/test'
import { learning, play, send } from './support'
test('T01–03 T20 T22 T23 live board, quotas, quiz resume', async ({ page, browser }) => {
  const {
    login,
    run,
    players: [p],
    map,
    teach,
    ids,
  } = await learning(false, true, 2)
  await login('teacher', page.request)
  await page.goto('/learn/' + run)
  await expect(page.getByText('กระดานคำถาม')).toBeVisible()
  const second = await browser.newContext()
  const other = await second.newPage()
  await login('0001', other.request)
  await other.goto('/learn/' + run)
  const text = 'วิธีคิดของเราเหมือนกันหรือไม่'
  await other.getByRole('textbox').first().fill(text)
  await other.getByText('ส่งคำถาม').click()
  await expect(page.getByText(text)).toBeVisible({ timeout: 2000 })
  await p('like', { index: 0 })
  await p('like', { index: 0 })
  expect((await p('view')).questions[0].likes).toBe(1)
  await p('L', { text }, 403)
  await map()
  await p('vote', { index: 1 }, 409)
  expect((await p('view')).phase).toBe('A2')
  await p('hint', { q: 3, level: 1 })
  await p('hint', { q: 3, level: 1 })
  for (const q of [1, 2, 4, 5]) await p('quest', { q, text })
  const view = await p('view')
  expect(view).toMatchObject({ percent: 75, missing: [3], p: { hints: { 3: 1 } } })
  await expect(other.getByText('ไป Q3')).toBeVisible()
  await p('quest', { q: 3, text })
  await p('start')
  await p('answer', { text: '1/2' })
  const quiz = (await p('view')).p.quiz
  expect(quiz.score).toBeUndefined()
  const again = play(await login('0001'), run)
  await again('start')
  expect((await again('view')).p.quiz).toEqual(quiz)
  await again('finish')
  await p('finish', {}, 403)
  expect((await p('view')).phase).toBe('C')
  expect((await teach('view', { student: ids[0] })).p.vote).toBeUndefined()
  const b = play(await login('0002'), run)
  for (const q of [1, 2, 3]) await b('quest', { q, text })
  expect((await b('view')).elective).toBe(1)
  await b('draft', { text }, 403)
  await second.close()
})
test('T16 WebSocket revokes a suspended account without sharing student data', async ({
  page,
  browser,
}) => {
  const { run, login, ids, players } = await learning(false, false, 2)
  const admin = await login('admin')
  await login('0001', page.request)
  const frames: string[] = []
  const live = page.waitForEvent('websocket')
  page.on('websocket', (s) => s.on('framereceived', (f) => frames.push(String(f.payload))))
  await page.goto('/learn/' + run)
  const socket = await live
  await expect.poll(() => frames.length).toBeGreaterThan(0)
  expect(Object.keys(JSON.parse(frames[0])).sort()).toEqual(['revision', 'run', 'type'])
  const peer = await browser.newPage()
  await login('0002', peer.request)
  const connected = peer.waitForEvent('websocket')
  await peer.goto('/learn/' + run)
  const peerSocket = await connected
  await expect(peer.getByText('กระดานคำถาม')).toBeVisible()
  const closed = socket.waitForEvent('close', { timeout: 3500 })
  await send(admin, 'suspend', { id: ids[0] })
  await closed
  await expect(page).toHaveURL(/login/)
  // Revoking one member in a poll batch must not close the other sockets.
  const count = frames.length
  const next = peerSocket.waitForEvent('framereceived', { timeout: 3500 })
  const text = 'ทำอย่างไรให้แต่ละจานมีปริมาณเท่ากัน'
  await players[1]('question', { text })
  await next
  await expect(peer.getByText('ฉัน · ' + text)).toBeVisible()
  expect(peerSocket.isClosed()).toBe(false)
  expect(frames).toHaveLength(count)
  await peer.close()
})
