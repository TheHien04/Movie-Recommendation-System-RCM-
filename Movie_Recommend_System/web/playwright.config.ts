import { defineConfig, devices } from '@playwright/test'
import { existsSync } from 'node:fs'
import { createServer, type AddressInfo } from 'node:net'
import { resolve } from 'node:path'

async function getFreePort(exclude?: number): Promise<number> {
  const server = createServer()
  await new Promise<void>((resolveListen, reject) => {
    server.once('error', reject)
    server.listen(0, '127.0.0.1', resolveListen)
  })
  const { port } = server.address() as AddressInfo
  await new Promise<void>((resolveClose) => server.close(() => resolveClose()))
  return port === exclude ? getFreePort(exclude) : port
}

const API_PORT = Number(process.env.CINEMATE_E2E_API_PORT) || await getFreePort()
process.env.CINEMATE_E2E_API_PORT = String(API_PORT)
const PORT = Number(process.env.CINEMATE_E2E_WEB_PORT) || await getFreePort(API_PORT)
process.env.CINEMATE_E2E_WEB_PORT = String(PORT)
const VENV_PYTHON = resolve('../../.venv/bin/python')
const PYTHON = process.env.PYTHON || (existsSync(VENV_PYTHON) ? VENV_PYTHON : 'python3')

export default defineConfig({
  testDir: 'e2e',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  workers: 1,
  reporter: process.env.CI ? 'github' : 'list',
  use: {
    baseURL: `http://127.0.0.1:${PORT}`,
    trace: 'on-first-retry',
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  webServer: [
    {
      command: `cd ../backend && "${PYTHON}" app.py`,
      url: `http://127.0.0.1:${API_PORT}/api/health`,
      reuseExistingServer: false,
      timeout: 120_000,
      env: {
        ...process.env,
        FLASK_ENV: 'testing',
        DATABASE_URL: 'sqlite:///:memory:',
        PORT: String(API_PORT),
        CORS_ORIGINS: `http://127.0.0.1:${PORT},http://localhost:5173,http://127.0.0.1:5173`,
        FRONTEND_URL: `http://127.0.0.1:${PORT}`,
        ADMIN_API_KEY: 'ci-admin-key',
        SECRET_KEY: 'ci-secret-key-with-at-least-thirty-two-bytes',
      },
    },
    {
      command: `npm run dev -- --host 127.0.0.1 --port ${PORT} --strictPort --bypass-lock`,
      url: `http://127.0.0.1:${PORT}`,
      reuseExistingServer: false,
      timeout: 60_000,
      env: {
        ...process.env,
        VITE_API_PROXY_TARGET: `http://127.0.0.1:${API_PORT}`,
      },
    },
  ],
})
