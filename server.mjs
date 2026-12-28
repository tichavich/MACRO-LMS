import { attachLive } from './src/lib/server/live.ts'
import { createServer } from 'node:http'
import { handler } from './build/handler.js'
const server = createServer(handler)
const stopLive = attachLive(server, process.env)
server.listen(Number(process.env.PORT ?? 3000), process.env.HOST ?? '127.0.0.1')
for (const signal of ['SIGINT', 'SIGTERM'])
  process.once(signal, () => {
    stopLive()
    server.close(() => process.emit('sveltekit:shutdown', signal))
    setTimeout(() => process.exit(1), 5000).unref()
  })
