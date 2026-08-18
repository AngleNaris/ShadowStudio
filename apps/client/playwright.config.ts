import { defineConfig } from '@playwright/test';

const host = '127.0.0.1';
const port = 18768;
const baseURL = `http://${host}:${port}`;

export default defineConfig({
  testDir: './tests',
  fullyParallel: false,
  workers: 1,
  reporter: 'line',
  timeout: 30_000,
  expect: {
    timeout: 5_000,
  },
  outputDir: '../../output/playwright/client-e2e-artifacts',
  use: {
    baseURL,
    browserName: 'chromium',
    channel: 'chrome',
    headless: true,
    viewport: {
      width: 1920,
      height: 1080,
    },
    screenshot: 'only-on-failure',
    trace: 'retain-on-failure',
    video: 'off',
  },
  webServer: {
    command: `npm run dev -- --host ${host} --port ${port} --strictPort`,
    url: baseURL,
    reuseExistingServer: false,
    timeout: 30_000,
    stdout: 'pipe',
    stderr: 'pipe',
  },
});
