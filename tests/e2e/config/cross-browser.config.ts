import { defineConfig, devices } from '@playwright/test'
import enterpriseApiConfig from './enterprise-api.config'
import { e2eReport } from './shared'

export default defineConfig({
  ...enterpriseApiConfig,
  ...e2eReport('cross-browser'),
  grep: /@cross-browser/,
  projects: [
    { name: 'firefox', use: { ...devices['Desktop Firefox'] } },
    { name: 'webkit', use: { ...devices['Desktop Safari'] } },
  ],
})
