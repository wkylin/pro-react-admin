import { spawnSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'

// Preview has no Sentry release token. The default demo works without source-map upload.
const token = process.env.SENTRY_AUTH_TOKEN
const uploadSentry = process.env.VERCEL_ENV === 'production' && token && token !== '[SENSITIVE]'
// Vercel's 2 vCPU build container reports 8 GB RAM; cap V8's old space so the
// webpack graph plus worker/native tool memory cannot trip the container OOM killer.
const inheritedNodeOptions = process.env.NODE_OPTIONS || ''
const vercelHeapCap =
  process.env.VERCEL === '1' && !/--max-old-space-size=/.test(inheritedNodeOptions) ? '--max-old-space-size=3072' : ''
const env = {
  ...process.env,
  NODE_OPTIONS: [inheritedNodeOptions, vercelHeapCap].filter(Boolean).join(' '),
  BUILD_TOOL: 'webpack',
  PROJECT: 'showcase',
  PUBLIC_URL: '/',
  REACT_APP_USE_MOCK: 'true',
  APP_BASE_URL: '',
  ...(uploadSentry ? { SENTRY_SOURCE_MAP: 'map', SENTRY_UPLOAD_SOFT_FAIL: '1', BUILD_GOAL: 'production' } : {}),
}

console.log(`[vercel] Building default demo with webpack showcase build${uploadSentry ? ' and Sentry upload' : ''}`)
// Run the app build script directly with Node so Vercel's Build phase does not
// depend on the default preinstalled pnpm shim (which may be older than engines.pnpm).
const result = spawnSync(process.execPath, [path.resolve('scripts/run-app.mjs'), 'build'], {
  cwd: path.resolve('apps/showcase'),
  env,
  stdio: 'inherit',
})
if (result.error) throw result.error
if (result.status !== 0) process.exit(result.status ?? 1)

if (uploadSentry) {
  // The Sentry plugin deletes maps after a successful upload; remove any that
  // remain when the soft-failed upload could not finish so they are never served.
  const removeMaps = (directory) => {
    if (!fs.existsSync(directory)) return
    for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
      const target = path.join(directory, entry.name)
      if (entry.isDirectory()) removeMaps(target)
      else if (entry.name.endsWith('.map')) fs.rmSync(target, { force: true })
    }
  }
  removeMaps(path.resolve('dist'))
}
