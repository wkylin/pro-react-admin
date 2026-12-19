import { spawnSync } from 'node:child_process'

// Preview has no Sentry release token. The default demo works without source-map upload.
const token = process.env.SENTRY_AUTH_TOKEN
const uploadSentry = process.env.VERCEL_ENV === 'production' && token && token !== '[SENSITIVE]'
const env = {
  ...process.env,
  BUILD_TOOL: 'webpack',
  PROJECT: 'showcase',
  PUBLIC_URL: '/',
  REACT_APP_USE_MOCK: 'true',
  APP_BASE_URL: '',
  ...(uploadSentry ? { SENTRY_SOURCE_MAP: 'map', BUILD_GOAL: 'production' } : {}),
}

console.log(`[vercel] Building default demo with webpack showcase build${uploadSentry ? ' and Sentry upload' : ''}`)
const result = spawnSync('pnpm', ['--filter', '@pro-react-admin/showcase', 'build'], {
  env,
  stdio: 'inherit',
  shell: process.platform === 'win32',
})
if (result.error) throw result.error
if (result.status !== 0) process.exit(result.status ?? 1)
