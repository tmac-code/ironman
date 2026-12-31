import { defineConfig } from '@playwright/test'

const baseURL = process.env.GAME_URL || 'http://127.0.0.1:4173'

export default defineConfig({
  testDir: 'tests/e2e',
  timeout: 60_000,
  workers: 1,
  expect: { timeout: 10_000 },
  use: {
    baseURL,
    browserName: 'chromium',
    hasTouch: true,
    isMobile: true,
    viewport: { width: 390, height: 844 },
    locale: 'zh-CN',
    screenshot: 'only-on-failure',
    trace: { mode: 'retain-on-failure', snapshots: true, screenshots: false },
    actionTimeout: 12_000,
    launchOptions: {
      args: ['--enable-unsafe-swiftshader', '--use-angle=swiftshader'],
    },
  },
  webServer: process.env.GAME_URL
    ? undefined
    : {
        command: 'npm run preview -- --host 127.0.0.1 --port 4173 --strictPort',
        url: baseURL,
        reuseExistingServer: false,
      },
})
