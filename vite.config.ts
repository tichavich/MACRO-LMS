import { attachLive } from './src/lib/server/live.ts'
import { loadEnv } from 'vite'
import { sveltekit } from '@sveltejs/kit/vite'
import tailwindcss from '@tailwindcss/vite'
import { defineConfig } from 'vite'
export default defineConfig({
  plugins: [
    tailwindcss(),
    sveltekit(),
    {
      name: 'macro-live',
      configureServer(server) {
        if (server.httpServer)
          attachLive(server.httpServer as import('node:http').Server, {
            ...loadEnv('development', process.cwd(), ''),
            ...process.env,
            NODE_ENV: 'development',
          })
      },
    },
  ],
})
