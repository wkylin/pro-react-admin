import path from 'node:path'
import process from 'node:process'
import { spawn } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { applyWorkspaceEnv } from '../build/load-env.js'
import {
  prepareLocalEnterpriseDemo,
  reclaimLocalEnterpriseDemoLock,
  shouldUseLocalEnterpriseDemo,
} from './enterprise-demo.mjs'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const watch = process.argv.includes('--watch')

applyWorkspaceEnv('development', root, process.env)
process.env.NODE_ENV = 'development'
process.env.TRACKING_STORE ||= 'memory'

const customEnterprise =
  Boolean(process.env.ENTERPRISE_DB_PATH) ||
  Boolean(process.env.ENTERPRISE_API_TARGET) ||
  Boolean(process.env.APP_BASE_URL) ||
  [
    'ENTERPRISE_BOOTSTRAP_TENANT',
    'ENTERPRISE_BOOTSTRAP_TENANT_NAME',
    'ENTERPRISE_BOOTSTRAP_NAME',
    'ENTERPRISE_BOOTSTRAP_EMAIL',
    'ENTERPRISE_BOOTSTRAP_PASSWORD',
  ].some((key) => process.env[key])

if (!customEnterprise) {
  process.env.REACT_APP_USE_MOCK = 'false'
  if (shouldUseLocalEnterpriseDemo(root, process.env)) {
    await reclaimLocalEnterpriseDemoLock(path.join(root, 'api/data/enterprise-demo.sqlite'))
    const demo = await prepareLocalEnterpriseDemo(root, process.env)
    if (demo) {
      console.log(
        `Local Enterprise demo: tenant=${demo.account.tenantId}, email=${demo.account.email}, password=${demo.account.password}; SQLite=${demo.databasePath}`
      )
    }
  } else {
    process.env.ENTERPRISE_ENABLED = 'true'
  }
}

const args = [
  ...(watch ? ['--watch'] : []),
  '--env-file-if-exists=.env.development.local',
  'apps/admin-api/src/bootstrap/self-hosted.cjs',
]
const child = spawn(process.execPath, args, { cwd: root, env: process.env, stdio: 'inherit' })
for (const signal of ['SIGINT', 'SIGTERM']) {
  process.on(signal, () => child.kill(signal))
}
child.on('exit', (code, signal) => {
  process.exitCode = code ?? (signal === 'SIGINT' ? 130 : 143)
})
