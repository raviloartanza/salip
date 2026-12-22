import { defineConfig, devices } from '@playwright/test'

const baseURL = 'http://127.0.0.1:3210'
const chrome = devices['Desktop Chrome']
const touch = { ...chrome, hasTouch: true, isMobile: true }

// The three sizes of the workspace's Quality bar.
export default defineConfig({
  testDir: 'e2e',
  forbidOnly: !!process.env.CI,
  reporter: process.env.CI ? [['list'], ['github']] : 'list',
  use: { baseURL, trace: 'retain-on-failure' },
  projects: [
    { name: 'laptop', use: { ...chrome, viewport: { width: 1440, height: 900 } } },
    { name: 'tablet', use: { ...touch, viewport: { width: 820, height: 1180 } } },
    { name: 'phone', use: { ...touch, viewport: { width: 390, height: 844 } } },
  ],
  webServer: { command: 'node scripts/serve-build.mjs', url: baseURL, reuseExistingServer: false },
})
