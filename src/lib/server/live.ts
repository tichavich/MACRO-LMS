import { WebSocketServer, WebSocket } from 'ws'
import { createHash } from 'node:crypto'
import type { Server } from 'node:http'
import { pool, withDB, rows } from './db.ts'
type Settings = Record<string, string | undefined>
export function attachLive(server: Server, env: Settings) {
  const sockets = new WebSocketServer({ noServer: true, maxPayload: 256 })
  let db: ReturnType<typeof pool> | undefined
  async function versions(tokens: Buffer[], run: string) {
    db ??= pool(env)
    return withDB(db, async (c) => {
      const matches = await rows<{ token_hash: Buffer; revision: string; roster: string }>(
        c,
        `SELECT t.token_hash,r.revision,s.revision AS roster FROM session t
 JOIN user_account u ON t.user_id=u.id
 JOIN school_member m ON m.id=t.member_id AND m.user_id=t.user_id
 JOIN school s ON s.id=m.school_id
 JOIN unit_run r ON r.school_id=s.id
 JOIN class_member cm ON cm.class_id=r.class_id AND cm.member_id=m.id
 WHERE r.id=? AND t.token_hash IN (?) AND t.expires_at>UTC_TIMESTAMP() AND t.revoked_at IS NULL
 AND m.active AND u.status='ACTIVE' AND cm.active AND (m.role='TEACHER' OR
 (m.role='STUDENT' AND EXISTS(SELECT 1 FROM run_enrollment e WHERE e.run_id=r.id AND e.member_id=m.id)))`,
        [run, tokens],
      )
      return new Map(matches.map((v) => [v.token_hash.toString('hex'), v.revision + '-' + v.roster]))
    })
  }
  type Client = { ws: WebSocket; token: Buffer; last: string }
  const rooms = new Map<string, Set<Client>>()
  function notify(client: Client, run: string, revision: string) {
    if (client.last === revision || client.ws.readyState !== WebSocket.OPEN) return
    client.last = revision
    client.ws.send(JSON.stringify({ type: 'lesson.changed', run, revision }))
  }
  function watch(run: string) {
    const clients = new Set<Client>()
    rooms.set(run, clients)
    let busy = false,
      previous = '',
      changes = 0
    const timer = setInterval(async () => {
      if (!clients.size) {
        clearInterval(timer)
        rooms.delete(run)
        return
      }
      if (busy) return
      busy = true
      // Only the sockets in this snapshot were checked by this query.
      const batch = [...clients]
      try {
        const allowed = await versions(
          batch.map((c) => c.token),
          run,
        )
        const revision = allowed.values().next().value
        for (const client of batch) {
          if (!allowed.has(client.token.toString('hex'))) client.ws.close(1008, 'Access expired')
        }
        if (!revision) return
        // All authorised sessions in one run see the same revision pair. Coalesce
        // a burst until two consecutive samples agree, or five ticks have elapsed.
        changes = revision === previous ? 0 : changes + 1
        previous = revision
        if (changes > 0 && changes < 5) return
        changes = 0
        for (const client of batch) {
          const current = allowed.get(client.token.toString('hex'))
          if (current) notify(client, run, current)
        }
      } catch {
        for (const client of batch) client.ws.close(1011)
      } finally {
        busy = false
      }
    }, 200)
    timer.unref()
    return clients
  }
  server.on('upgrade', async (req, socket, head) => {
    const run = /^\/live\/([1-9]\d{0,18})$/.exec(req.url ?? '')?.[1]
    if (!run) {
      if (env.NODE_ENV !== 'development') socket.destroy()
      return
    }
    const reject = () => socket.end('HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n')
    const origin = env.ORIGIN ?? 'http://' + req.headers.host
    const secret = /(?:^|;\s*)macro=([a-f0-9]{64})(?:;|$)/.exec(req.headers.cookie ?? '')?.[1]
    if (req.headers.origin !== origin || !secret) return reject()
    const token = createHash('sha256').update(secret).digest()
    socket.on('error', () => socket.destroy())
    try {
      const current = (await versions([token], run)).get(token.toString('hex'))
      if (!current) return reject()
      sockets.handleUpgrade(req, socket, head, (ws) => {
        const clients = rooms.get(run) ?? watch(run)
        const client = { ws, token, last: '' }
        clients.add(client)
        notify(client, run, current)
        ws.on('error', () => ws.terminate())
        ws.on('message', () => ws.close(1008))
        ws.once('close', () => clients.delete(client))
      })
    } catch {
      reject()
    }
  })
  function close() {
    server.removeListener('close', close)
    for (const ws of sockets.clients) ws.terminate()
    sockets.close()
    void db?.end()
  }
  server.once('close', close)
  return close
}
