import { defineConfig } from '@playwright/test'
import { existsSync } from 'node:fs'
import { target } from './src/lib/server/db'
if (existsSync('.env')) process.loadEnvFile('.env')
const baseURL = 'http://127.0.0.1:4319'
export default defineConfig({
  workers: 1,
  reporter: process.env.GITHUB_ACTIONS ? [['list'], ['github']] : 'list',
  testDir: 'tests',
  testMatch: '**/*.spec.ts',
  webServer: {
    command: 'node server.mjs',
    url: baseURL + '/health/ready',
    env: { HOST: '127.0.0.1', PORT: '4319', ORIGIN: baseURL, DB_NAME: target(process.env, true) },
  },
  use: { baseURL, launchOptions: { executablePath: process.env.CHROMIUM_PATH } },
})
