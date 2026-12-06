import { defineConfig, devices } from '@playwright/test';

const PORT = 3301;

// Prefetching, static exports and production redirects only exist in a production build.
export default defineConfig({
  testDir: './tests/prod',
  outputDir: './tests/.results-prod',
  fullyParallel: true,
  workers: 3,
  timeout: 60_000,
  retries: 1,
  reporter: 'list',
  use: {
    baseURL: `http://localhost:${PORT}`,
    ...devices['Desktop Chrome'],
  },
  webServer: {
    command: `pnpm next build && pnpm next start -p ${PORT}`,
    env: { VERCEL_ENV: 'production' },
    url: `http://localhost:${PORT}`,
    reuseExistingServer: true,
    timeout: 600_000,
  },
});
