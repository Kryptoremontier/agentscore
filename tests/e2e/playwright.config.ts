/**
 * Playwright config for the screenshot harness (`npm run shots`).
 *
 * Deliberately NOT part of `npm test` — vitest only picks up `src/**` and CI
 * never invokes Playwright, so CI stays fast and never downloads a browser.
 * One-time local setup: `npx playwright install chromium`.
 *
 * Runs against `next dev` on localhost with whatever `.env.local` is present
 * (testnet config) — no Vercel, no SSO. If a dev server is already running on
 * :3000 it is reused, not restarted (and its `.next` cache is left alone).
 *
 * A clean run needs four things (Etap 13):
 *  - every route stays compiled after the warm-up (`SHOTS_KEEP_ROUTES=1`, next.config.js);
 *  - a shot acts only after the page is interactive (`<html data-hydrated>`, HydrationMarker);
 *  - every wait has a cap, and a cap that runs out leaves a PNG and names the requests still open;
 *  - the run stays under the indexer's 75 requests per minute per IP: the server's requests and
 *    the pages' take turns in one queue (indexer-pacer.cjs), instead of a 429 for whichever shot
 *    fell into a spent minute.
 */
import { defineConfig } from '@playwright/test'
import path from 'node:path'

const REPO_ROOT = path.resolve(__dirname, '../..')

// One date folder per run, shared by every worker (workers inherit process.env).
process.env.SHOTS_DATE ??= new Date().toISOString().slice(0, 10)

const PORT = Number(process.env.SHOTS_PORT ?? 3000)
const BASE_URL = `http://localhost:${PORT}`
const PACER_PORT = Number(process.env.SHOTS_PACER_PORT ?? 3199)

export default defineConfig({
  testDir: '.',
  testMatch: 'screenshots.spec.ts',
  // Pre-compiles every route so the per-wait 10 s caps measure data, not `next dev` compilation.
  globalSetup: path.join(__dirname, 'warmup.ts'),
  outputDir: path.join(REPO_ROOT, 'test-results'),
  // `next dev` compiles each route on first hit — cold routes routinely take 20–40s.
  timeout: 180_000,
  expect: { timeout: 15_000 },
  fullyParallel: true,
  workers: 2,
  retries: 0,
  reporter: [['list']],
  use: {
    baseURL: BASE_URL,
    colorScheme: 'dark',
    locale: 'en-US',
    timezoneId: 'UTC',
    deviceScaleFactor: 1,
    // A machine whose Chromium is not the one this Playwright version downloads (a sandbox's
    // preinstalled browser): PW_EXECUTABLE_PATH points at it. Unset = Playwright's own.
    launchOptions: process.env.PW_EXECUTABLE_PATH ? { executablePath: process.env.PW_EXECUTABLE_PATH } : {},
  },
  projects: [
    {
      name: 'desktop',
      use: { browserName: 'chromium', viewport: { width: 1440, height: 900 } },
    },
    {
      name: 'mobile',
      use: {
        browserName: 'chromium',
        viewport: { width: 390, height: 844 },
        isMobile: true,
        hasTouch: true,
      },
    },
  ],
  // What the run asked of the indexer, minute by minute.
  globalTeardown: path.join(__dirname, 'pacer-report.ts'),
  webServer: [
    {
      // One queue for every indexer request of the run, the server's and the pages' (indexer-pacer.cjs).
      command: 'node tests/e2e/indexer-pacer.cjs',
      cwd: REPO_ROOT,
      url: `http://127.0.0.1:${PACER_PORT}/`,
      reuseExistingServer: true,
      timeout: 30_000,
      stdout: 'ignore',
      stderr: 'pipe',
    },
    {
      // Plain `next dev`, not `npm run dev` — the npm script wipes `.next` first.
      command: `npx next dev -p ${PORT}`,
      // What the warm-up compiled stays compiled (next.config.js), and the server's indexer requests
      // take their turn in the queue. A server you started yourself is reused as it is: start it
      // with `npm run shots:server`, or every route compiles again mid-run and nothing is paced.
      // SHOTS_RECORDED_GITHUB (Etap 14c): GitHub's answers about the seeds, recorded (indexer-pace-server.cjs 5).
      // SHOTS_STAND_IN: the two stand-in items of Etap 11 (against-standin.cjs), for the `standin-*` shots.
      env: { SHOTS_KEEP_ROUTES: '1', SHOTS_STAND_IN: '1', SHOTS_RECORDED_GITHUB: '1', NODE_OPTIONS: '--require ./tests/e2e/indexer-pace-server.cjs' },
      cwd: REPO_ROOT,
      // Ready = the server answers a route that reads nothing. Asking for the landing here rendered
      // it once more, cold, beside the warm-up's first page.
      url: `${BASE_URL}/api/v1`,
      reuseExistingServer: true,
      timeout: 180_000,
      stdout: 'ignore',
      stderr: 'pipe',
    },
  ],
})
