import { defineConfig, devices } from '@playwright/test';

/**
 * Browser smoke tests: build the game, serve it, and play it a little in Chromium, Firefox and
 * WebKit (Safari's engine). Run with `npm run e2e` after `npx playwright install`.
 * PW_CHROMIUM_PATH points Chromium at an existing Chrome instead of a downloaded one.
 */
const chromePath = process.env.PW_CHROMIUM_PATH;

export default defineConfig({
  testDir: 'e2e',
  timeout: 60_000,
  fullyParallel: true,
  reporter: process.env.CI ? 'github' : 'list',
  use: { baseURL: 'http://localhost:4173', viewport: { width: 1100, height: 820 } },
  webServer: {
    command: 'npm run build && npm run preview -- --port 4173 --strictPort',
    url: 'http://localhost:4173',
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
  },
  projects: [
    {
      name: 'chromium',
      use: {
        ...devices['Desktop Chrome'],
        viewport: { width: 1100, height: 820 },
        launchOptions: chromePath ? { executablePath: chromePath } : {},
      },
    },
    {
      name: 'firefox',
      use: { ...devices['Desktop Firefox'], viewport: { width: 1100, height: 820 } },
    },
    {
      name: 'webkit',
      use: { ...devices['Desktop Safari'], viewport: { width: 1100, height: 820 } },
    },
  ],
});
