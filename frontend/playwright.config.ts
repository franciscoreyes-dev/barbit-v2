import { defineConfig } from '@playwright/test'

const baseURL = process.env.WEB_URL || 'http://127.0.0.1:54173'
const api = process.env.VITE_API_URL || 'http://127.0.0.1:53002'
export default defineConfig({
  testDir: './e2e',
  timeout: 60000,
  workers: 1,
  use: { baseURL, browserName:'chromium', channel: process.env.PLAYWRIGHT_CHANNEL, timezoneId:'America/Los_Angeles', locale:'en-GB' },
  webServer: process.env.WEB_URL ? undefined : [
    {
      command: 'node dist/index.js',
      cwd: '../backend',
      env: { PORT: new URL(api).port, FRONTEND_URL: baseURL, DEMO_MODE:'true', NOTIFICATION_TRANSPORT:'fake' },
      url: api + '/health',
    },
    { command: 'npm run preview -- --host 127.0.0.1 --port 54173 --strictPort', url: baseURL },
  ],
})
