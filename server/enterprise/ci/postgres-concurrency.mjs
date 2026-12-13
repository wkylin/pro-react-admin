import assert from 'node:assert/strict'
import process from 'node:process'
import { test } from 'node:test'
import pg from 'pg'
import {
  migratePostgresEnterpriseDatabase,
  POSTGRES_SCHEMA_VERSION,
  verifyPostgresEnterpriseDatabase,
} from '../postgres-schema.mts'
import { PostgresEnterpriseService } from '../postgres-service.mts'
import { PostgresEnterpriseStore } from '../postgres-store.mts'

function openCiStore() {
  // Only the disposable GitHub Actions service is eligible. Never accept a database URL.
  assert.equal(process.env.GITHUB_ACTIONS, 'true', 'This test requires the Actions PostgreSQL service')
  const port = Number(process.env.ENTERPRISE_CI_POSTGRES_PORT)
  assert.ok(Number.isInteger(port) && port > 1024 && port <= 65535, 'Missing Actions service port')
  const pool = new pg.Pool({
    host: '127.0.0.1',
    port,
    database: 'enterprise_ci',
    user: 'enterprise_ci',
    password: 'ephemeral_ci_only',
    ssl: false,
    max: 2,
    connectionTimeoutMillis: 5000,
    statement_timeout: 10000,
  })
  return new PostgresEnterpriseStore('', pool)
}

function race(store, operation) {
  const ready = Promise.withResolvers()
  const connections = new Set()
  const run = () =>
    store
      .transaction(async () => {
        // Acquire both serializable snapshots before either operation can write. Retries pass straight through.
        const { pid } = await store.one('SELECT pg_backend_pid() AS pid, pg_current_snapshot()')
        connections.add(pid)
        if (connections.size === 2) ready.resolve()
        await ready.promise
        return operation()
      })
      .finally(ready.resolve)
  return [run(), run()]
}

test('PostgreSQL migration and concurrent proposal and approval each apply once', async (t) => {
  const store = openCiStore()
  t.after(() => store.close())
  const version = POSTGRES_SCHEMA_VERSION
  assert.deepEqual(await migratePostgresEnterpriseDatabase(store), { version, applied: true })
  assert.deepEqual(await migratePostgresEnterpriseDatabase(store), { version, applied: false })
  assert.deepEqual(await verifyPostgresEnterpriseDatabase(store), { version })

  const service = new PostgresEnterpriseService(store)
  const tenantId = 'ci'
  const admin = { email: 'admin@ci.test', password: 'AdminPassword123!' }
  const reviewer = { email: 'reviewer@ci.test', password: 'ReviewerPassword123!' }
  const signIn = async (credentials) => service.authenticate((await service.login({ tenantId, ...credentials })).token)
  await service.bootstrap({ tenantId, tenantName: 'CI', name: 'Admin', ...admin })
  const actor = await signIn(admin)
  const role = await service.write(actor, 'roles', 'create', undefined, {
    name: 'Reader',
    code: 'reader',
    permissions: ['user:read'],
  })
  await service.write(actor, 'users', 'create', undefined, {
    ...reviewer,
    name: 'Reviewer',
    role: actor.user.role,
    status: 'active',
  })
  const approver = await signIn(reviewer)
  const change = { permissions: ['user:read', 'role:read'] }
  const target = { kind: 'role', targetId: role.id, change }
  const { fingerprint } = await service.previewAccess(actor, target)
  const proposal = { ...target, fingerprint, reason: 'Reader needs role visibility' }
  const [first, second] = await Promise.all(race(store, () => service.proposeAccess(actor, proposal)))
  assert.equal(first.id, second.id)
  assert.equal(first.status, 'pending')
  assert.equal(second.status, 'pending')
  assert.equal((await service.listAccessRequests(actor, { status: 'pending' })).total, 1)
  const audit = () => store.all(`SELECT action, "recordId" FROM audit WHERE resource='access_requests' ORDER BY seq`)
  const proposed = { action: 'access_propose', recordId: first.id }
  assert.deepEqual(await audit(), [proposed])

  const approve = () => service.decideAccess(approver, first.id, { decision: 'approve', reason: 'Reviewed' })
  const decisions = await Promise.allSettled(race(store, approve))
  const success = decisions.find((outcome) => outcome.status === 'fulfilled')
  const conflict = decisions.find((outcome) => outcome.status === 'rejected')
  assert.equal(success?.value.status, 'approved')
  assert.equal(conflict?.reason.status, 409)
  assert.equal(conflict.reason.code, 'access_request_closed')
  assert.deepEqual((await service.getOne(actor, 'roles', role.id)).permissions, change.permissions)
  assert.deepEqual(await audit(), [proposed, { action: 'access_approved', recordId: first.id }])
})
