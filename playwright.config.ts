import { defineConfig } from '@playwright/test';

const externalBase = process.env.PLAYWRIGHT_BASE_URL;

export default defineConfig({
  testDir: './tests/e2e',
  timeout: 30_000,
  retries: 0,
  use: {
    baseURL: externalBase || 'http://127.0.0.1:4322',
    headless: true,
  },
  webServer: externalBase
    ? undefined
    : {
        command: 'node ./node_modules/astro/astro.js preview --host 127.0.0.1 --port 4322',
        url: 'http://127.0.0.1:4322',
        reuseExistingServer: !process.env.CI,
        timeout: 60_000,
        env: {
          ASTRO_TELEMETRY_DISABLED: '1',
        },
      },
});
