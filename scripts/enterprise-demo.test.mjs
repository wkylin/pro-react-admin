import test from 'node:test'
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import demoAccount from '../config/enterprise-demo.json' with { type: 'json' }
import { databaseLockPath } from '../server/src/enterprise/database-lock.mts'
import { openEnterpriseService } from '../server/src/enterprise/runtime.cjs'
import { migrateEnterpriseDatabase } from '../server/src/enterprise/database-ops.mts'
import {
  prepareLocalEnterpriseDemo,
  reclaimLocalEnterpriseDemoLock,
  shouldUseLocalEnterpriseDemo,
  validateLocalEnterpriseDemoMode,
} from './enterprise-demo.mjs'

test('an explicit local demo enables the default API while preserving mock authentication', async (t) => {
  const root = mkdtempSync(path.join(tmpdir(), 'enterprise-default-demo-'))
  t.after(() => rmSync(root, { recursive: true, force: true }))
  const env = {
    NODE_ENV: 'development',
    REACT_APP_USE_MOCK: 'true',
    ENTERPRISE_LOCAL_DEMO: 'true',
    TRACKING_API_PORT: '5279',
  }
  const demo = await prepareLocalEnterpriseDemo(root, env)
  assert.ok(demo, 'the explicit local mode must provision a separate demo API')
  assert.equal(env.REACT_APP_USE_MOCK, 'true')
  assert.equal(env.ENTERPRISE_ENABLED, 'true')
  assert.equal(env.TRACKING_API_PORT, '5279')
  assert.equal(env.ENTERPRISE_DB_PATH, path.join(root, 'api/data/enterprise-demo.sqlite'))
  const service = openEnterpriseService(env)
  try {
    const session = await service.login({
      tenantId: demoAccount.tenantId,
      email: demoAccount.email,
      password: demoAccount.password,
    })
    assert.equal(session.tenantId, demoAccount.tenantId)
  } finally {
    service.store.close()
  }
})

test('the explicit local mode is validated before development startup normalizes NODE_ENV', () => {
  assert.equal(validateLocalEnterpriseDemoMode('showcase', { ENTERPRISE_LOCAL_DEMO: 'true' }), true)
  for (const flag of [undefined, 'false', '1']) {
    assert.equal(validateLocalEnterpriseDemoMode('showcase', { ENTERPRISE_LOCAL_DEMO: flag }), false)
  }
  for (const project of ['admin', 'project-a']) {
    assert.throws(() => validateLocalEnterpriseDemoMode(project, { ENTERPRISE_LOCAL_DEMO: 'true' }), /only.*showcase/)
  }
  for (const env of [{ NODE_ENV: 'production' }, { VERCEL: '1' }]) {
    assert.throws(
      () => validateLocalEnterpriseDemoMode('showcase', { ...env, ENTERPRISE_LOCAL_DEMO: 'true' }),
      /local development/
    )
  }
})

test('mock startup without the explicit flag never provisions or enables an Enterprise API', async (t) => {
  const root = mkdtempSync(path.join(tmpdir(), 'enterprise-default-disabled-'))
  t.after(() => rmSync(root, { recursive: true, force: true }))
  for (const flag of [undefined, 'false', '1']) {
    const env = { NODE_ENV: 'development', REACT_APP_USE_MOCK: 'true', ENTERPRISE_LOCAL_DEMO: flag }
    assert.equal(await prepareLocalEnterpriseDemo(root, env), null)
    assert.equal(env.ENTERPRISE_ENABLED, undefined)
  }
  assert.equal(existsSync(path.join(root, 'api/data')), false)
})

test('explicit local mode fails closed for production, external APIs and custom Enterprise data', async (t) => {
  const root = mkdtempSync(path.join(tmpdir(), 'enterprise-default-protected-'))
  t.after(() => rmSync(root, { recursive: true, force: true }))
  for (const protectedSetting of [
    { NODE_ENV: 'production' },
    { VERCEL: '1' },
    { ENTERPRISE_DB_PATH: ':memory:' },
    { ENTERPRISE_API_TARGET: 'https://enterprise.example.test' },
    { APP_BASE_URL: 'https://api.example.test' },
    { ENTERPRISE_BOOTSTRAP_TENANT: 'custom' },
    { ENTERPRISE_BOOTSTRAP_TENANT_NAME: 'Custom' },
    { ENTERPRISE_BOOTSTRAP_NAME: 'Custom' },
    { ENTERPRISE_BOOTSTRAP_EMAIL: 'custom@example.test' },
    { ENTERPRISE_BOOTSTRAP_PASSWORD: 'custom-password' },
  ]) {
    const env = {
      NODE_ENV: 'development',
      REACT_APP_USE_MOCK: 'true',
      ENTERPRISE_LOCAL_DEMO: 'true',
      ...protectedSetting,
    }
    assert.equal(shouldUseLocalEnterpriseDemo(root, env), false)
    await assert.rejects(prepareLocalEnterpriseDemo(root, env), /ENTERPRISE_LOCAL_DEMO/)
    assert.equal(env.ENTERPRISE_ENABLED, undefined)
  }
  assert.equal(existsSync(path.join(root, 'api/data')), false)
  await migrateEnterpriseDatabase(path.join(root, 'api/data/enterprise.sqlite'))
  const env = { NODE_ENV: 'development', REACT_APP_USE_MOCK: 'true', ENTERPRISE_LOCAL_DEMO: 'true' }
  await assert.rejects(prepareLocalEnterpriseDemo(root, env), /existing enterprise.sqlite/)
  assert.equal(env.ENTERPRISE_ENABLED, undefined)
  assert.equal(existsSync(path.join(root, 'api/data/enterprise-demo.sqlite')), false)
})

test('a failed local demo setup never enables the API', async (t) => {
  const root = mkdtempSync(path.join(tmpdir(), 'enterprise-default-failed-'))
  t.after(() => rmSync(root, { recursive: true, force: true }))
  const env = {
    NODE_ENV: 'development',
    REACT_APP_USE_MOCK: 'true',
    ENTERPRISE_LOCAL_DEMO: 'true',
    ENTERPRISE_TOTP_KEY: 'invalid-fixture',
  }
  await assert.rejects(prepareLocalEnterpriseDemo(root, env), /ENTERPRISE_TOTP_KEY/)
  assert.equal(env.ENTERPRISE_ENABLED, undefined)
})

test('local Enterprise starter provisions a persistent demo tenant and authenticator key', async (t) => {
  const root = mkdtempSync(path.join(tmpdir(), 'enterprise-demo-'))
  t.after(() => rmSync(root, { recursive: true, force: true }))
  const env = { NODE_ENV: 'development', REACT_APP_USE_MOCK: 'false' }
  const first = await prepareLocalEnterpriseDemo(root, env)
  assert.equal(first.seeded, true)
  assert.equal(env.REACT_APP_ENTERPRISE_LOCAL_DEMO, 'true')
  assert.equal(env.HOST, '127.0.0.1')
  assert.equal(existsSync(first.databasePath), true)
  const keyPath = path.join(root, 'api/data/enterprise-demo-totp.key')
  assert.match(readFileSync(keyPath, 'utf8'), /^[0-9a-f]{64}$/)
  const key = env.ENTERPRISE_TOTP_KEY

  const service = openEnterpriseService(env)
  try {
    const session = await service.login({
      tenantId: demoAccount.tenantId,
      email: demoAccount.email,
      password: demoAccount.password,
    })
    assert.equal(session.tenantId, demoAccount.tenantId)
    const principal = service.authenticate(session.token)
    assert.ok(service.permissions(principal).roles.some((role) => role.code === 'platform-admin'))
  } finally {
    service.store.close()
  }

  const restartedEnv = { NODE_ENV: 'development', REACT_APP_USE_MOCK: 'false' }
  const second = await prepareLocalEnterpriseDemo(root, restartedEnv)
  assert.equal(second.seeded, false)
  assert.equal(restartedEnv.ENTERPRISE_TOTP_KEY, key)
  assert.equal(second.databasePath, first.databasePath)
})

test('a second local Enterprise starter gets its own database while the first instance holds the default file', async (t) => {
  const root = mkdtempSync(path.join(tmpdir(), 'enterprise-demo-parallel-'))
  t.after(() => rmSync(root, { recursive: true, force: true }))
  const firstEnv = { NODE_ENV: 'development', REACT_APP_USE_MOCK: 'false', TRACKING_API_PORT: '5200' }
  const first = await prepareLocalEnterpriseDemo(root, firstEnv)
  const firstService = openEnterpriseService(firstEnv)
  try {
    const secondEnv = { NODE_ENV: 'development', REACT_APP_USE_MOCK: 'false', TRACKING_API_PORT: '5201' }
    const second = await prepareLocalEnterpriseDemo(root, secondEnv)
    assert.equal(second.databasePath, path.join(root, 'api/data/enterprise-demo-5201.sqlite'))
    assert.equal(second.seeded, true)
    assert.notEqual(second.databasePath, first.databasePath)
    const secondService = openEnterpriseService(secondEnv)
    try {
      const session = await secondService.login({
        tenantId: demoAccount.tenantId,
        email: demoAccount.email,
        password: demoAccount.password,
      })
      assert.equal(session.tenantId, demoAccount.tenantId)
    } finally {
      secondService.store.close()
    }
  } finally {
    firstService.store.close()
  }
})

function processIsAlive(pid) {
  try {
    process.kill(pid, 0)
    return true
  } catch (error) {
    return error?.code !== 'ESRCH'
  }
}

function delay(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

async function waitFor(check, timeoutMs = 5000) {
  const deadline = Date.now() + timeoutMs
  while (Date.now() < deadline) {
    if (check()) return
    await delay(50)
  }
  throw new Error('timed out waiting for the demo lock holder')
}

function stopProcess(pid) {
  if (!pid || !processIsAlive(pid)) return
  try {
    process.kill(pid, 'SIGKILL')
  } catch {
    // The holder may already have exited.
  }
}

test('startup drops a demo lock left by a stopped process and reuses that database', async (t) => {
  const root = mkdtempSync(path.join(tmpdir(), 'enterprise-demo-stale-lock-'))
  t.after(() => rmSync(root, { recursive: true, force: true }))
  const databasePath = path.join(root, 'api/data/enterprise-demo.sqlite')
  mkdirSync(path.dirname(databasePath), { recursive: true })
  const holder = spawn(process.execPath, ['-e', 'process.exit(0)'], { stdio: 'ignore' })
  const deadPid = await new Promise((resolve, reject) => {
    holder.once('exit', () => resolve(holder.pid))
    holder.once('error', reject)
  })
  assert.equal(processIsAlive(deadPid), false)
  writeFileSync(
    databaseLockPath(databasePath),
    JSON.stringify({ pid: deadPid, token: 'stale-token', startedAt: new Date().toISOString() })
  )

  const env = { NODE_ENV: 'development', REACT_APP_USE_MOCK: 'false', TRACKING_API_PORT: '5200' }
  const demo = await prepareLocalEnterpriseDemo(root, env)
  assert.equal(demo.databasePath, databasePath)
  assert.equal(existsSync(databaseLockPath(databasePath)), false)
})

test('startup stops a previous dev API that still holds the demo database', async (t) => {
  const root = mkdtempSync(path.join(tmpdir(), 'enterprise-demo-live-api-'))
  t.after(() => rmSync(root, { recursive: true, force: true }))
  const databasePath = path.join(root, 'api/data/enterprise-demo.sqlite')
  const lockPath = databaseLockPath(databasePath)
  mkdirSync(path.dirname(lockPath), { recursive: true })
  const serverPath = path.join(root, 'apps/admin-api/src/bootstrap/self-hosted.cjs')
  mkdirSync(path.dirname(serverPath), { recursive: true })
  writeFileSync(
    serverPath,
    `const fs = require('node:fs')
fs.writeFileSync(${JSON.stringify(lockPath)}, JSON.stringify({
  pid: process.pid,
  token: 'held-by-test',
  startedAt: new Date().toISOString(),
}))
process.on('SIGTERM', () => setTimeout(() => process.exit(0), 30))
setInterval(() => {}, 1000)
`
  )
  const wrapper = spawn(process.execPath, ['--watch', serverPath], { stdio: 'ignore' })
  t.after(() => stopProcess(wrapper.pid))
  await waitFor(() => existsSync(lockPath))
  const ownerPid = JSON.parse(readFileSync(lockPath, 'utf8')).pid
  t.after(() => stopProcess(ownerPid))

  assert.equal(await reclaimLocalEnterpriseDemoLock(databasePath), 'stopped')
  assert.equal(processIsAlive(ownerPid), false)
  assert.equal(processIsAlive(wrapper.pid), false)
  assert.equal(existsSync(lockPath), false)

  const env = { NODE_ENV: 'development', REACT_APP_USE_MOCK: 'false', TRACKING_API_PORT: '5200' }
  const demo = await prepareLocalEnterpriseDemo(root, env)
  assert.equal(demo.databasePath, databasePath)
})

test('startup force-stops a dev API that ignores SIGTERM', async (t) => {
  const root = mkdtempSync(path.join(tmpdir(), 'enterprise-demo-stubborn-api-'))
  t.after(() => rmSync(root, { recursive: true, force: true }))
  const databasePath = path.join(root, 'api/data/enterprise-demo.sqlite')
  const lockPath = databaseLockPath(databasePath)
  mkdirSync(path.dirname(lockPath), { recursive: true })
  const serverPath = path.join(root, 'apps/admin-api/src/bootstrap/self-hosted.cjs')
  mkdirSync(path.dirname(serverPath), { recursive: true })
  writeFileSync(
    serverPath,
    `const fs = require('node:fs')
fs.writeFileSync(${JSON.stringify(lockPath)}, JSON.stringify({
  pid: process.pid,
  token: 'stubborn',
  startedAt: new Date().toISOString(),
}))
process.on('SIGTERM', () => {})
setInterval(() => {}, 1000)
`
  )
  const api = spawn(process.execPath, [serverPath], { stdio: 'ignore' })
  t.after(() => stopProcess(api.pid))
  await waitFor(() => existsSync(lockPath))

  assert.equal(await reclaimLocalEnterpriseDemoLock(databasePath, { termTimeoutMs: 200, killTimeoutMs: 2000 }), 'stopped')
  assert.equal(processIsAlive(api.pid), false)
  assert.equal(existsSync(lockPath), false)
})

test('startup leaves a non-API lock holder running and uses another demo file', async (t) => {
  const root = mkdtempSync(path.join(tmpdir(), 'enterprise-demo-foreign-lock-'))
  t.after(() => rmSync(root, { recursive: true, force: true }))
  const databasePath = path.join(root, 'api/data/enterprise-demo.sqlite')
  const lockPath = databaseLockPath(databasePath)
  mkdirSync(path.dirname(lockPath), { recursive: true })
  const holder = spawn(
    process.execPath,
    [
      '-e',
      `require('node:fs').writeFileSync(process.argv[1], JSON.stringify({ pid: process.pid, token: 'foreign', startedAt: new Date().toISOString() }))
setInterval(() => {}, 1000)`,
      lockPath,
    ],
    { stdio: 'ignore' }
  )
  t.after(() => stopProcess(holder.pid))
  await waitFor(() => existsSync(lockPath))

  const env = { NODE_ENV: 'development', REACT_APP_USE_MOCK: 'false', TRACKING_API_PORT: '5200' }
  const demo = await prepareLocalEnterpriseDemo(root, env)
  assert.equal(demo.databasePath, path.join(root, 'api/data/enterprise-demo-5200.sqlite'))
  assert.equal(processIsAlive(holder.pid), true)
  assert.equal(JSON.parse(readFileSync(lockPath, 'utf8')).pid, holder.pid)
})

test('local Enterprise starter does not provision custom or production databases', async (t) => {
  const root = mkdtempSync(path.join(tmpdir(), 'enterprise-custom-'))
  t.after(() => rmSync(root, { recursive: true, force: true }))
  for (const env of [
    { NODE_ENV: 'production' },
    { NODE_ENV: 'development', VERCEL: '1' },
    { NODE_ENV: 'development', REACT_APP_USE_MOCK: 'true' },
    { NODE_ENV: 'development', ENTERPRISE_DB_PATH: ':memory:' },
    { NODE_ENV: 'development', ENTERPRISE_BOOTSTRAP_TENANT: 'acme' },
    { NODE_ENV: 'development', APP_BASE_URL: 'https://api.example.com' },
  ]) {
    assert.equal(shouldUseLocalEnterpriseDemo(root, env), false)
    assert.equal(await prepareLocalEnterpriseDemo(root, env), null)
  }
  assert.equal(existsSync(path.join(root, 'api/data/enterprise-demo.sqlite')), false)

  await migrateEnterpriseDatabase(path.join(root, 'api/data/enterprise.sqlite'))
  assert.equal(shouldUseLocalEnterpriseDemo(root, { NODE_ENV: 'development' }), false)
})
