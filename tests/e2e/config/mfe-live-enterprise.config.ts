import { defineConfig } from '@playwright/test'
import { browserDefaults, sharedConfig } from './shared'

// Explicit opt-in against a pre-started development instance and test data.
export default defineConfig({
  ...sharedConfig,
  testMatch: 'mfe-live-enterprise.spec.ts',
  workers: 1,
  timeout: 45_000,
  expect: { timeout: 15_000 },
  use: { ...browserDefaults, headless: true, serviceWorkers: 'block' },
})
