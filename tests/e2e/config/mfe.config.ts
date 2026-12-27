import { defineConfig } from '@playwright/test'
import { browserDefaults, e2eReport, sharedConfig, workspaceRoot } from './shared'

export default defineConfig({
  ...sharedConfig,
  testMatch: 'mfe-remote.spec.ts',
  timeout: 45_000,
  expect: { timeout: 15_000 },
  fullyParallel: true,
  ...e2eReport('mfe'),
  use: {
    ...browserDefaults,
    headless: true,
    baseURL: 'http://localhost:5080',
    serviceWorkers: 'block',
  },
  webServer: [
    { directory: 'dist-vercel', port: 5080 },
    { directory: 'dist-projectA', port: 5081 },
    { directory: 'dist-projectB', port: 5082 },
  ].map(({ directory, port }) => ({
    command: `node node_modules/serve/build/main.js -s ${directory} -l ${port}`,
    cwd: workspaceRoot,
    url: `http://localhost:${port}`,
    timeout: 60_000,
    reuseExistingServer: !process.env.CI,
  })),
})
