import { WebSocketServer, WebSocket } from 'ws'
import { createHash } from 'node:crypto'
import type { Server } from 'node:http'
import { pool, withDB, rows } from './db.ts'
type Settings = Record<string, string | undefined>
export function attachLive(server: Server, env: Settings) {
  const sockets = new WebSocketServer({ noServer: true, maxPayload: 256 })
  let db: ReturnType<typeof pool> | undefined
  async function version(token: Buffer, run: string) {
    db ??= pool(env)
    return withDB(db, async (c) => {
      const [v] = await rows(
        c,
        `SELECT r.revision,s.revision AS roster FROM session t
 JOIN user_account u ON t.user_id=u.id
 JOIN school_member m ON m.id=t.member_id AND m.user_id=t.user_id
 JOIN school s ON s.id=m.school_id
 JOIN unit_run r ON r.school_id=s.id
 JOIN class_member cm ON cm.class_id=r.class_id AND cm.member_id=m.id
 WHERE r.id=? AND t.token_hash=? AND t.expires_at>UTC_TIMESTAMP() AND t.revoked_at IS NULL
 AND m.active AND u.status='ACTIVE' AND cm.active AND (m.role='TEACHER' OR
 (m.role='STUDENT' AND EXISTS(SELECT 1 FROM run_enrollment e WHERE e.run_id=r.id AND e.member_id=m.id)))`,
        [run, token],
      )
      return v && String(v.revision) + '-' + v.roster
    })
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
      const current = await version(token, run)
      if (!current) return reject()
      sockets.handleUpgrade(req, socket, head, (ws) => {
        let last = '',
          busy = false
        function send(revision: string) {
          if (last === revision || ws.readyState !== WebSocket.OPEN) return
          last = revision
          ws.send(JSON.stringify({ type: 'lesson.changed', run, revision }))
        }
        send(current)
        const timer = setInterval(async () => {
          if (busy) return
          busy = true
          try {
            const latest = await version(token, run)
            if (!latest) ws.close(1008, 'Access expired')
            else send(latest)
          } catch {
            ws.close(1011)
          } finally {
            busy = false
          }
        }, 650)
        ws.on('error', () => ws.terminate())
        ws.on('message', () => ws.close(1008))
        ws.once('close', () => clearInterval(timer))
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
