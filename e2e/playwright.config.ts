import { defineConfig, devices } from '@playwright/test';

/**
 * Browser tests for STEP. They run against an already-running STEP server
 * (default http://localhost:8989). Override with STEP_URL.
 *
 * Projects:
 *  - desktop-chromium / desktop-webkit: mouse behaviour (hover, click)
 *  - mobile-chromium: touch behaviour. STEP decides it is a touch device from the
 *    user agent (see start.jsp), so this uses an Android device profile.
 */
export default defineConfig({
  testDir: './tests',
  timeout: 60_000,
  expect: { timeout: 10_000 },
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  // The local Tomcat is single-instance; too many parallel workers make the
  // first passage load slow. Keep it modest.
  workers: process.env.CI ? 2 : 4,
  reporter: [['list'], ['html', { open: 'never' }]],
  use: {
    baseURL: process.env.STEP_URL ?? 'http://localhost:8989',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    // STEP_VIDEO=1 (see scripts/record.mjs) records every test, slowed down (STEP_SLOWMO ms per action), for PR descriptions.
    launchOptions: process.env.STEP_VIDEO ? { slowMo: Number(process.env.STEP_SLOWMO ?? 400) } : {},
    video: process.env.STEP_VIDEO ? { mode: 'on', size: { width: 1400, height: 900 } } : 'off',
  },
  projects: [
    {
      name: 'desktop-chromium',
      use: { ...devices['Desktop Chrome'], viewport: { width: 1400, height: 900 } },
      testIgnore: /\.touch\.spec\.ts$/,
    },
    {
      name: 'desktop-webkit',
      use: { ...devices['Desktop Safari'], viewport: { width: 1400, height: 900 } },
      testIgnore: /\.touch\.spec\.ts$/,
    },
    {
      name: 'mobile-chromium',
      use: { ...devices['Pixel 7'] },
      testMatch: /\.touch\.spec\.ts$/,
    },
  ],
});
