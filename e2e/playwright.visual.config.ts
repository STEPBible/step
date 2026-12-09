import { defineConfig, devices } from '@playwright/test';

/**
 * Visual regression tests (`toHaveScreenshot`). Separate from playwright.config.ts
 * so that `npm test` (and CI) never runs them. Use `npm run test:visual` /
 * `npm run test:visual:update`, which run this config inside a pinned Docker
 * image (scripts/visual.mjs). See "Visual tests" in README.md.
 *
 * Everything is Chromium only: one browser on one pinned image is what makes
 * the baselines reproducible. Cross-browser behaviour is covered by the
 * behaviour tests.
 */
export default defineConfig({
  testDir: './tests/visual',
  testMatch: /\.visual\.ts$/,
  timeout: 90_000,
  expect: {
    timeout: 15_000,
    toHaveScreenshot: {
      // Small, explicit slack. The image pins Chromium, fonts and the OS, so
      // runs on one machine are identical, but the same image on an Apple
      // Silicon (arm64) and an Intel/AMD (amd64) host can anti-alias a few edge
      // pixels differently. 0.05% of a 1440x900 screen is ~650 pixels. A run of the amd64
      // image under emulation matched baselines made on arm64 exactly, so this is
      // headroom, not a need; it is small enough that a changed button, line of text
      // or 1-2px shift of a visible element still fails.
      maxDiffPixelRatio: 0.0005,
      // Per-pixel colour distance (0-1) before a pixel counts as different.
      threshold: 0.15,
      animations: 'disabled',
      caret: 'hide',
      scale: 'css',
    },
  },
  // One flat tree, no per-OS suffix: Docker is the only rendering platform.
  // e.g. snapshots/screens.visual.ts/home-passage-desktop.png
  snapshotPathTemplate: '{snapshotDir}/{testFileName}/{arg}-{projectName}{ext}',
  snapshotDir: './snapshots',
  fullyParallel: true,
  retries: 0,
  workers: 3,
  reporter: [['list'], ['html', { open: 'never' }]],
  use: {
    baseURL: process.env.STEP_URL ?? 'http://localhost:8989',
    trace: 'retain-on-failure',
    // A fixed locale / timezone / colour scheme keeps dates and fonts the same everywhere.
    locale: 'en-US',
    timezoneId: 'UTC',
    colorScheme: 'light',
    reducedMotion: 'reduce',
  },
  projects: [
    {
      name: 'desktop',
      use: { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 },
    },
    {
      // Android profile so STEP's user-agent check treats it as a touch device (see start.jsp).
      name: 'mobile',
      use: { ...devices['Pixel 7'], viewport: { width: 375, height: 812 }, deviceScaleFactor: 1 },
    },
  ],
});
