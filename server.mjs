import { createServer } from 'node:http'
import { handler } from './build/handler.js'
const server = createServer(handler)
server.listen(Number(process.env.PORT ?? 3000), process.env.HOST ?? '127.0.0.1')
for (const signal of ['SIGINT', 'SIGTERM'])
  process.once(signal, () => {
    server.close(() => process.emit('sveltekit:shutdown', signal))
    setTimeout(() => process.exit(1), 5000).unref()
  })
