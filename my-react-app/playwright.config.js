// Tests in real browsers (e2e/), against the production build and its demo, so they need no account.
//   npm run build && npm run e2e
// Without Playwright's own browsers: E2E_CHANNEL=msedge npm run e2e -- --project=desktop
// E2E_PORT: another port, when 4173 is taken.
import { defineConfig, devices } from '@playwright/test'

const PORT = Number(process.env.E2E_PORT ?? 4173)

export default defineConfig({
  testDir: './e2e',
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  // No retries: a test that sometimes fails is a fault to find.
  reporter: process.env.CI ? [['github'], ['html', { open: 'never' }]] : 'list',
  use: { baseURL: `http://localhost:${PORT}`, trace: 'retain-on-failure', locale: 'cs-CZ' },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 900 }, channel: process.env.E2E_CHANNEL } },
    // The engine of Safari, which nothing else here checks.
    { name: 'iphone', use: { ...devices['iPhone 15'], ...(process.env.E2E_CHANNEL && { browserName: 'chromium', channel: process.env.E2E_CHANNEL }) } },
  ],
  webServer: { command: `npm run preview -- --port ${PORT} --strictPort`, port: PORT, reuseExistingServer: !process.env.CI },
})
