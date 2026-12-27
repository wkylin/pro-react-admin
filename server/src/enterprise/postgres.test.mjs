import assert from 'node:assert/strict'
import { Buffer } from 'node:buffer'
import { createHash } from 'node:crypto'
import { after, before, test } from 'node:test'
import { PGlite } from '@electric-sql/pglite'
import express from 'express'
import WebSocket from 'ws'
import { PostgresEnterpriseStore } from './postgres-store.mts'
import { migratePostgresEnterpriseDatabase, verifyPostgresEnterpriseDatabase } from './postgres-schema.mts'
import { PostgresEnterpriseService } from './postgres-service.mts'
import { createPostgresEnterpriseEventsServer } from './postgres-events.mts'
import { createEnterpriseRouter } from './router.cjs'
import { totpAtStep } from './totp.mts'
import { verifyApprovalContract } from './access-contract.mjs'
import { verifyCrmContract } from './crm-contract.mjs'

async function rollbackDepartmentHierarchy(testStore) {
  await testStore.run('DELETE FROM enterprise_schema_migrations WHERE version=12')
  await testStore.query('DROP TABLE IF EXISTS mfe_test_tasks')
  await testStore.query('DROP TABLE IF EXISTS mfe_requirements')
  await testStore.run('DELETE FROM enterprise_schema_migrations WHERE version=11')
  await testStore.query('DROP INDEX IF EXISTS departments_tenant_parent')
  await testStore.query('ALTER TABLE departments DROP COLUMN IF EXISTS parent_id')
}

async function rollbackOperations2027(testStore) {
  await testStore.run('DELETE FROM enterprise_schema_migrations WHERE version=10')
  await testStore.query('DROP TABLE IF EXISTS crm_relations')
  await testStore.query('DROP TABLE IF EXISTS crm_tasks')
  await testStore.query('DROP TABLE IF EXISTS crm_contacts')
  await testStore.query('DROP TABLE IF EXISTS crm_transfer_requests')
  await testStore.query('DROP TABLE IF EXISTS scim_credentials')
  await testStore.query('DROP TABLE IF EXISTS audit_webhook_outbox')
  await testStore.query('DROP TABLE IF EXISTS audit_webhooks')
  await testStore.query('DROP TABLE IF EXISTS audit_archives')
  await testStore.query('DROP TABLE IF EXISTS audit_chain_heads')
  await testStore.query('DROP TABLE IF EXISTS invitations')
  await testStore.query('DROP TABLE IF EXISTS departments')
  await testStore.query('ALTER TABLE users DROP COLUMN IF EXISTS department_id')
  await testStore.query('ALTER TABLE audit DROP COLUMN IF EXISTS prev_hash')
  await testStore.query('ALTER TABLE audit DROP COLUMN IF EXISTS entry_hash')
  await testStore.query('ALTER TABLE crm_customers DROP COLUMN IF EXISTS phone')
  await testStore.query('ALTER TABLE crm_customers DROP COLUMN IF EXISTS merged_into_id')
  await testStore.query('ALTER TABLE access_request_attachments DROP COLUMN IF EXISTS content')
}

const db = new PGlite()
let transactionQueue = Promise.resolve()
const pool = {
  async query(sql, values) {
    return db.query(sql, values)
  },
  async connect() {
    const previous = transactionQueue
    let unlock
    transactionQueue = new Promise((resolve) => {
      unlock = resolve
    })
    await previous
    return {
      query: (sql, values) => db.query(sql, values),
      release() {
        unlock()
      },
    }
  },
  async end() {
    await db.close()
  },
}
const store = new PostgresEnterpriseStore('', pool)
const service = new PostgresEnterpriseService(store, { totpKey: Buffer.alloc(32, 7) })
let server
let base

test('transaction retries serialization errors and rejects when retry budget is exhausted', async () => {
  const stubPool = {
    async connect() {
      return { async query() {}, release() {} }
    },
    async end() {},
  }
  const retryStore = new PostgresEnterpriseStore('', stubPool)
  let attempts = 0
  assert.equal(
    await retryStore.transaction(() => {
      attempts += 1
      if (attempts < 3) throw Object.assign(new Error('conflict'), { code: '40001' })
      return 'ok'
    }),
    'ok'
  )
  assert.equal(attempts, 3)
  attempts = 0
  await assert.rejects(
    retryStore.transaction(() => {
      attempts += 1
      throw Object.assign(new Error('conflict'), { code: '40001' })
    }),
    (error) => error.code === '40001'
  )
  assert.equal(attempts, 3)
})

test('public search quota is shared and atomic across concurrent clients', async () => {
  const hash = (value) => createHash('sha256').update(value).digest('hex')
  const globalKey = hash('public-tavily-global')
  for (let index = 0; index < 5; index += 1) await service.chargeDemoSearchLimit('same-ip')
  await assert.rejects(service.chargeDemoSearchLimit('same-ip'), (error) => error.code === 'login_rate_limited')
  assert.equal((await store.one('SELECT attempts FROM login_rate_limits WHERE client_key=?', globalKey)).attempts, 5)
  const attempts = await Promise.allSettled(
    Array.from({ length: 35 }, (_, index) => service.chargeDemoSearchLimit(`client-${index}`))
  )
  assert.equal(attempts.filter((result) => result.status === 'fulfilled').length, 25)
  assert.equal(
    attempts.filter((result) => result.status === 'rejected' && result.reason.code === 'tavily_quota_exceeded').length,
    10
  )
  for (const [index, result] of attempts.entries()) {
    if (result.status === 'rejected')
      assert.equal(
        await store.one(
          'SELECT client_key FROM login_rate_limits WHERE client_key=?',
          hash(`public-tavily-ip:client-${index}`)
        ),
        undefined
      )
  }
  await assert.rejects(
    service.chargeDemoSearchLimit('new-ip-after-quota'),
    (error) => error.code === 'tavily_quota_exceeded'
  )
  assert.equal(
    await store.one(
      'SELECT client_key FROM login_rate_limits WHERE client_key=?',
      hash('public-tavily-ip:new-ip-after-quota')
    ),
    undefined
  )
  assert.equal((await store.one('SELECT attempts FROM login_rate_limits WHERE client_key=?', globalKey)).attempts, 30)
})

before(async () => {
  await migratePostgresEnterpriseDatabase(store)
  await verifyPostgresEnterpriseDatabase(store)
  const app = express()
  app.use(express.json())
  app.use('/api', createEnterpriseRouter(service, { loginLimiter: (ip, limit) => service.chargeLoginLimit(ip, limit) }))
  server = app.listen(0)
  await new Promise((resolve) => server.once('listening', resolve))
  base = `http://127.0.0.1:${server.address().port}/api`
})
after(async () => {
  if (server) await new Promise((resolve) => server.close(resolve))
  await store.close()
})

async function request(path, { method = 'GET', token, tenant = 'acme', body, headers = {} } = {}) {
  const response = await fetch(base + path, {
    method,
    headers: {
      ...(body ? { 'content-type': 'application/json' } : {}),
      'x-session-transport': 'bearer',
      ...(token ? { authorization: `Bearer ${token}`, 'x-tenant-id': tenant } : {}),
      ...headers,
    },
    body: body ? JSON.stringify(body) : undefined,
  })
  return { status: response.status, body: response.status === 204 ? undefined : await response.json() }
}

test('migration is idempotent and Enterprise API persists auth, RBAC, tenant and audit data', async () => {
  assert.deepEqual(await migratePostgresEnterpriseDatabase(store), { version: 12, applied: false })
  await service.bootstrap({
    tenantId: 'acme',
    tenantName: 'Acme',
    name: 'Admin',
    email: 'admin@acme.test',
    password: 'StrongPassword123!',
  })
  await service.grantPlatformAdmin('acme', 'admin@acme.test')
  const login = await request('/auth/login', {
    method: 'POST',
    body: { tenantId: 'acme', email: 'admin@acme.test', password: 'StrongPassword123!' },
  })
  assert.equal(login.status, 200)
  assert.ok(login.body.token)
  const token = login.body.token
  const oldClientTicket = await request('/events/ticket', { method: 'POST', token })
  assert.equal(oldClientTicket.status, 503)
  const firstTicket = await request('/events/ticket', {
    method: 'POST',
    token,
    headers: { 'x-event-transport': 'resource-stream-v1' },
  })
  assert.equal(firstTicket.status, 201)
  assert.equal(firstTicket.body.path, '/api/resource-stream')
  assert.ok(firstTicket.body.expiresAt > Date.now())
  assert.equal((await service.consumeEventTicket(firstTicket.body.ticket))?.tenantId, 'acme')
  assert.equal(await service.consumeEventTicket(firstTicket.body.ticket), null)

  let notify
  const stream = createPostgresEnterpriseEventsServer(service, {
    origins: new Set(['http://localhost']),
    listen: async (callback) => {
      notify = callback
      return { close: async () => undefined }
    },
  })
  await new Promise((resolve) => stream.listen(0, resolve))
  const streamTicket = await request('/events/ticket', {
    method: 'POST',
    token,
    headers: { 'x-event-transport': 'resource-stream-v1' },
  })
  const socket = new WebSocket(`ws://127.0.0.1:${stream.address().port}/api/resource-stream`, 'pro-admin-events-v1', {
    origin: 'http://localhost',
  })
  const messages = []
  const ready = new Promise((resolve, reject) => {
    const timeout = setTimeout(() => reject(new Error('WebSocket did not become ready')), 5_000)
    socket.on('message', (payload) => {
      const message = JSON.parse(payload.toString())
      messages.push(message)
      if (message.type === 'ready') {
        clearTimeout(timeout)
        resolve()
      }
    })
  })
  socket.on('open', () => socket.send(JSON.stringify({ type: 'authenticate', ticket: streamTicket.body.ticket })))
  await ready
  assert.ok(messages.some((message) => message.type === 'reset'))
  const nextSeq = String(Number(messages.find((message) => message.type === 'ready').latestEventId) + 1)
  notify({ tenantId: 'acme', seq: nextSeq, resource: 'roles', action: 'create' })
  await new Promise((resolve, reject) => {
    const timeout = setTimeout(() => reject(new Error('WebSocket did not deliver role event')), 5_000)
    const check = () => {
      if (messages.some((message) => message.type === 'resource.invalidate' && message.resource === 'roles')) {
        clearTimeout(timeout)
        resolve()
      }
    }
    socket.on('message', check)
    check()
  })
  assert.ok(messages.some((message) => message.type === 'resource.invalidate' && message.resource === 'audit'))
  const socketClosed = new Promise((resolve) => socket.once('close', resolve))
  socket.close()
  await socketClosed
  await new Promise((resolve) => stream.close(resolve))
  const current = await request('/permissions/current', { token })
  assert.equal(current.status, 200)
  assert.ok(current.body.permissions.includes('tenant:*'))
  const created = await request('/admin/tenants', {
    method: 'POST',
    token,
    body: {
      tenantId: 'other',
      name: 'Other',
      adminName: 'Other Admin',
      adminEmail: 'admin@other.test',
      adminPassword: 'OtherPassword123!',
    },
  })
  assert.equal(created.status, 201)
  assert.equal(created.body.id, 'other')
  const tenants = await request('/admin/tenants', { token })
  assert.equal(tenants.status, 200)
  assert.equal(tenants.body.total, 2)
  const spoofedTenant = await request('/admin/users', { token, tenant: 'other' })
  assert.equal(spoofedTenant.status, 403)
  const role = await request('/admin/roles', {
    method: 'POST',
    token,
    body: { name: 'Reader', code: 'reader', permissions: ['user:read'] },
  })
  assert.equal(role.status, 201)
  const user = await request('/admin/users', {
    method: 'POST',
    token,
    body: { name: 'Alice', email: 'alice@acme.test', role: 'reader', status: 'active', password: 'AlicePassword123!' },
  })
  assert.equal(user.status, 201)
  const userLogin = await request('/auth/login', {
    method: 'POST',
    body: { tenantId: 'acme', email: 'alice@acme.test', password: 'AlicePassword123!' },
  })
  assert.equal(userLogin.status, 200)
  const forbidden = await request('/admin/roles', { token: userLogin.body.token })
  assert.equal(forbidden.status, 403)
  const reviewer = await request('/admin/users', {
    method: 'POST',
    token,
    body: {
      name: 'Reviewer',
      email: 'reviewer@acme.test',
      role: 'tenant-admin',
      status: 'active',
      password: 'ReviewerPassword123!',
    },
  })
  assert.equal(reviewer.status, 201)
  const reviewerLogin = await request('/auth/login', {
    method: 'POST',
    body: { tenantId: 'acme', email: 'reviewer@acme.test', password: 'ReviewerPassword123!' },
  })
  assert.equal(reviewerLogin.status, 200)
  const beforeEvents = await request('/events/poll', { token })
  assert.equal(beforeEvents.status, 200)
  const preview = await request('/admin/access-requests/preview', {
    method: 'POST',
    token,
    body: { kind: 'role', targetId: role.body.id, change: { permissions: ['user:read', 'role:read'] } },
  })
  assert.equal(preview.status, 200)
  const proposal = await request('/admin/access-requests', {
    method: 'POST',
    token,
    body: {
      kind: 'role',
      targetId: role.body.id,
      change: { permissions: ['user:read', 'role:read'] },
      reason: 'Reader needs role visibility',
      fingerprint: preview.body.fingerprint,
    },
  })
  assert.equal(proposal.status, 201)
  const selfReview = await request(`/admin/access-requests/${proposal.body.id}/decision`, {
    method: 'POST',
    token,
    body: { decision: 'approve', reason: 'self review' },
  })
  assert.equal(selfReview.status, 403)
  const approved = await request(`/admin/access-requests/${proposal.body.id}/decision`, {
    method: 'POST',
    token: reviewerLogin.body.token,
    body: { decision: 'approve', reason: 'approved' },
  })
  assert.equal(approved.status, 200)
  assert.equal(approved.body.status, 'approved')
  const events = await request(`/events/poll?cursor=${beforeEvents.body.cursor}`, { token })
  assert.equal(events.status, 200)
  assert.ok(events.body.resources.includes('roles'))
  assert.ok(events.body.resources.includes('access_requests'))
  const noNewEvents = await request(`/events/poll?cursor=${events.body.cursor}`, { token })
  assert.deepEqual(noNewEvents.body.resources, [])
  const visible = await request('/admin/roles', { token: userLogin.body.token })
  assert.equal(visible.status, 200)
  const setup = await request('/auth/totp/setup', { method: 'POST', token, body: { password: 'StrongPassword123!' } })
  assert.equal(setup.status, 200)
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'
  let bits = 0,
    value = 0
  const bytes = []
  for (const letter of setup.body.secret) {
    value = (value << 5) | alphabet.indexOf(letter)
    bits += 5
    if (bits >= 8) {
      bytes.push((value >>> (bits -= 8)) & 255)
    }
  }
  const code = totpAtStep(Buffer.from(bytes), Math.floor(Date.now() / 30_000))
  const confirmed = await request('/auth/totp/confirm', { method: 'POST', token, body: { code } })
  assert.equal(confirmed.status, 200)
  assert.equal(confirmed.body.recoveryCodes.length, 10)
  const needsTotp = await request('/auth/login', {
    method: 'POST',
    body: { tenantId: 'acme', email: 'admin@acme.test', password: 'StrongPassword123!' },
  })
  assert.equal(needsTotp.body.totpRequired, true)
  const recovered = await request('/auth/login', {
    method: 'POST',
    body: {
      tenantId: 'acme',
      email: 'admin@acme.test',
      password: 'StrongPassword123!',
      recoveryCode: confirmed.body.recoveryCodes[0],
    },
  })
  assert.equal(recovered.status, 200)
  assert.ok(recovered.body.token)
  const reused = await request('/auth/login', {
    method: 'POST',
    body: {
      tenantId: 'acme',
      email: 'admin@acme.test',
      password: 'StrongPassword123!',
      recoveryCode: confirmed.body.recoveryCodes[0],
    },
  })
  assert.equal(reused.status, 401)
  const status = await request('/auth/totp', { token: recovered.body.token })
  assert.equal(status.body.recoveryCodesRemaining, 9)
  const audit = await request('/admin/audit', { token, body: undefined })
  assert.equal(audit.status, 200)
  assert.ok(audit.body.total >= 5)
  assert.ok(audit.body.items.some((item) => item.recordId))
  const logout = await request('/auth/session', { method: 'DELETE', token: userLogin.body.token })
  assert.equal(logout.status, 204)
  const expired = await request('/auth/session', { token: userLogin.body.token })
  assert.equal(expired.status, 401)
  await assert.rejects(store.run('DELETE FROM audit'), /audit_append_only/)
  for (let index = 0; index < 20; index += 1) await service.chargeLoginLimit('test-client', 20)
  await assert.rejects(service.chargeLoginLimit('test-client', 20), /login_rate_limited/)
})

test('PostgreSQL CRM contract', async (t) => {
  await verifyCrmContract(t, service)
})

test('PostgreSQL approval contract', async (t) => {
  await verifyApprovalContract(t, service)
})

test('password reset on PostgreSQL is applied only by another administrator', async () => {
  const { hashPassword } = await import('./domain.mts')
  const reviewerId = 'reset-reviewer-user'
  const principalId = 'reset-reviewer-principal'
  await store.run('INSERT INTO principals (id, created_at) VALUES (?, ?)', principalId, new Date().toISOString())
  await store.run(
    'INSERT INTO users (id,tenant_id,name,email,role,status,password_hash,principal_id) VALUES (?,?,?,?,?,?,?,?)',
    reviewerId,
    'acme',
    'Reviewer',
    'reset-reviewer@acme.test',
    'tenant-admin',
    'active',
    await hashPassword('ReviewerPassword1'),
    principalId
  )
  const unknown = await request('/auth/password-resets', {
    method: 'POST',
    body: { tenantId: 'acme', email: 'missing@acme.test' },
  })
  assert.equal(unknown.status, 200)
  assert.deepEqual(unknown.body, { accepted: true })
  const accepted = await request('/auth/password-resets', {
    method: 'POST',
    body: { tenantId: 'acme', email: 'admin@acme.test' },
  })
  assert.equal(accepted.status, 200)
  const reviewerLogin = await request('/auth/login', {
    method: 'POST',
    body: { tenantId: 'acme', email: 'reset-reviewer@acme.test', password: 'ReviewerPassword1' },
  })
  assert.equal(reviewerLogin.status, 200)
  const listed = await request('/admin/password-resets?status=pending', { token: reviewerLogin.body.token })
  assert.equal(listed.status, 200)
  assert.equal(listed.body.total, 1)
  const approved = await request(`/admin/password-resets/${listed.body.items[0].id}/decision`, {
    method: 'POST',
    token: reviewerLogin.body.token,
    body: { decision: 'approve', reason: 'verified identity', password: 'ReplacementPassword1' },
  })
  assert.equal(approved.status, 200)
  assert.equal(approved.body.status, 'approved')
  assert.equal(JSON.stringify(approved.body).includes('ReplacementPassword1'), false)
  const oldLogin = await request('/auth/login', {
    method: 'POST',
    body: { tenantId: 'acme', email: 'admin@acme.test', password: 'StrongPassword123!' },
  })
  assert.equal(oldLogin.status, 401)
  const nextLogin = await request('/auth/login', {
    method: 'POST',
    body: {
      tenantId: 'acme',
      email: 'admin@acme.test',
      password: 'ReplacementPassword1',
      recoveryCode: undefined,
    },
  })
  assert.equal(nextLogin.status, 200)
  assert.equal(nextLogin.body.totpRequired, true)
})

test('schema v1 and v2 upgrade to v5 without changing existing rows', async () => {
  const isolated = new PGlite()
  const testPool = {
    query: (sql, values) => isolated.query(sql, values),
    connect: async () => ({ query: (sql, values) => isolated.query(sql, values), release() {} }),
    end: () => isolated.close(),
  }
  const testStore = new PostgresEnterpriseStore('', testPool)
  try {
    await migratePostgresEnterpriseDatabase(testStore)
    await testStore.run("INSERT INTO tenants VALUES ('legacy','Legacy','active')")
    await rollbackDepartmentHierarchy(testStore)
    await rollbackOperations2027(testStore)
    await testStore.run('DELETE FROM enterprise_schema_migrations WHERE version=9')
    await testStore.query('DROP TABLE access_request_attachments')
    await testStore.query('DROP TABLE access_request_comments')
    await testStore.query('ALTER TABLE access_requests DROP COLUMN IF EXISTS workflow_json')
    await testStore.query('ALTER TABLE access_requests DROP CONSTRAINT IF EXISTS access_requests_kind_check')
    await testStore.query(
      "ALTER TABLE access_requests ADD CONSTRAINT access_requests_kind_check CHECK (kind IN ('role', 'user'))"
    )
    await testStore.run('DELETE FROM enterprise_schema_migrations WHERE version=8')
    await testStore.query('DROP TABLE notifications')
    await testStore.query('ALTER TABLE access_requests DROP COLUMN IF EXISTS expires_at')
    await testStore.query('ALTER TABLE access_requests DROP CONSTRAINT IF EXISTS access_requests_status_check')
    await testStore.query(
      "ALTER TABLE access_requests ADD CONSTRAINT access_requests_status_check CHECK (status IN ('pending', 'approved', 'rejected', 'stale'))"
    )
    await testStore.run('DELETE FROM enterprise_schema_migrations WHERE version=7')
    await testStore.query('DROP TABLE oidc_login_states')
    await testStore.query('DROP TABLE identity_bindings')
    await testStore.run('DELETE FROM enterprise_schema_migrations WHERE version=6')
    await testStore.query('DROP TABLE password_reset_requests')
    await testStore.run('DELETE FROM enterprise_schema_migrations WHERE version=5')
    await testStore.query('DROP TABLE assistant_audit')
    await testStore.run('DELETE FROM enterprise_schema_migrations WHERE version=4')
    await testStore.query('DROP TABLE crm_follow_ups,crm_opportunities,crm_customers')
    await testStore.run('DELETE FROM enterprise_schema_migrations WHERE version=3')
    assert.deepEqual(await verifyPostgresEnterpriseDatabase(testStore, { allowPrevious: true }), { version: 2 })
    await assert.rejects(verifyPostgresEnterpriseDatabase(testStore), /needs migration/)
    assert.deepEqual(await migratePostgresEnterpriseDatabase(testStore), { version: 12, applied: true })
    await rollbackDepartmentHierarchy(testStore)
    await rollbackOperations2027(testStore)
    await testStore.run('DELETE FROM enterprise_schema_migrations WHERE version=9')
    await testStore.query('DROP TABLE access_request_attachments')
    await testStore.query('DROP TABLE access_request_comments')
    await testStore.query('ALTER TABLE access_requests DROP COLUMN IF EXISTS workflow_json')
    await testStore.query('ALTER TABLE access_requests DROP CONSTRAINT IF EXISTS access_requests_kind_check')
    await testStore.query(
      "ALTER TABLE access_requests ADD CONSTRAINT access_requests_kind_check CHECK (kind IN ('role', 'user'))"
    )
    await testStore.run('DELETE FROM enterprise_schema_migrations WHERE version=8')
    await testStore.query('DROP TABLE notifications')
    await testStore.query('ALTER TABLE access_requests DROP COLUMN IF EXISTS expires_at')
    await testStore.query('ALTER TABLE access_requests DROP CONSTRAINT IF EXISTS access_requests_status_check')
    await testStore.query(
      "ALTER TABLE access_requests ADD CONSTRAINT access_requests_status_check CHECK (status IN ('pending', 'approved', 'rejected', 'stale'))"
    )
    await testStore.run('DELETE FROM enterprise_schema_migrations WHERE version=7')
    await testStore.query('DROP TABLE oidc_login_states')
    await testStore.query('DROP TABLE identity_bindings')
    await testStore.run('DELETE FROM enterprise_schema_migrations WHERE version=6')
    await testStore.query('DROP TABLE password_reset_requests')
    await testStore.run('DELETE FROM enterprise_schema_migrations WHERE version=5')
    await testStore.query('DROP TABLE assistant_audit')
    await testStore.run('DELETE FROM enterprise_schema_migrations WHERE version=4')
    await testStore.query('DROP TABLE crm_follow_ups,crm_opportunities,crm_customers')
    await testStore.run('DELETE FROM enterprise_schema_migrations WHERE version=3')
    await testStore.query('DROP TRIGGER audit_notify_insert ON audit')
    await testStore.query('DROP FUNCTION enterprise_notify_audit()')
    await testStore.query('DROP TABLE event_ticket_limits')
    await testStore.query('DROP TABLE event_tickets')
    await testStore.run('DELETE FROM enterprise_schema_migrations WHERE version=2')
    assert.deepEqual(await verifyPostgresEnterpriseDatabase(testStore, { allowPrevious: true }), { version: 1 })
    await assert.rejects(verifyPostgresEnterpriseDatabase(testStore), /needs migration/)
    assert.deepEqual(await migratePostgresEnterpriseDatabase(testStore), { version: 12, applied: true })
    assert.deepEqual(await verifyPostgresEnterpriseDatabase(testStore), { version: 12 })
    assert.deepEqual(await testStore.one("SELECT name FROM tenants WHERE id='legacy'"), { name: 'Legacy' })
  } finally {
    await testStore.close()
  }
})

test('schema v4 keeps CRM available before the password-reset migration', async () => {
  const isolated = new PGlite()
  const testPool = {
    query: (sql, values) => isolated.query(sql, values),
    connect: async () => ({ query: (sql, values) => isolated.query(sql, values), release() {} }),
    end: () => isolated.close(),
  }
  const testStore = new PostgresEnterpriseStore('', testPool)
  try {
    await migratePostgresEnterpriseDatabase(testStore)
    const current = new PostgresEnterpriseService(testStore, { totpKey: Buffer.alloc(32, 7) })
    await current.bootstrap({
      tenantId: 'crm-v4',
      tenantName: 'CRM v4',
      name: 'Admin',
      email: 'admin@crm-v4.test',
      password: 'StrongPassword123!',
    })
    await rollbackDepartmentHierarchy(testStore)
    await rollbackOperations2027(testStore)
    await testStore.run('DELETE FROM enterprise_schema_migrations WHERE version=9')
    await testStore.query('DROP TABLE access_request_attachments')
    await testStore.query('DROP TABLE access_request_comments')
    await testStore.query('ALTER TABLE access_requests DROP COLUMN IF EXISTS workflow_json')
    await testStore.query('ALTER TABLE access_requests DROP CONSTRAINT IF EXISTS access_requests_kind_check')
    await testStore.query(
      "ALTER TABLE access_requests ADD CONSTRAINT access_requests_kind_check CHECK (kind IN ('role', 'user'))"
    )
    await testStore.run('DELETE FROM enterprise_schema_migrations WHERE version=8')
    await testStore.query('DROP TABLE notifications')
    await testStore.query('ALTER TABLE access_requests DROP COLUMN IF EXISTS expires_at')
    await testStore.query('ALTER TABLE access_requests DROP CONSTRAINT IF EXISTS access_requests_status_check')
    await testStore.query(
      "ALTER TABLE access_requests ADD CONSTRAINT access_requests_status_check CHECK (status IN ('pending', 'approved', 'rejected', 'stale'))"
    )
    await testStore.run('DELETE FROM enterprise_schema_migrations WHERE version=7')
    await testStore.query('DROP TABLE oidc_login_states')
    await testStore.query('DROP TABLE identity_bindings')
    await testStore.run('DELETE FROM enterprise_schema_migrations WHERE version=6')
    await testStore.query('DROP INDEX IF EXISTS sessions_id')
    await testStore.query('DROP INDEX IF EXISTS audit_tenant_request')
    await testStore.query(
      'ALTER TABLE sessions DROP COLUMN IF EXISTS id, DROP COLUMN IF EXISTS csrf_hash, DROP COLUMN IF EXISTS created_at, DROP COLUMN IF EXISTS last_seen_at, DROP COLUMN IF EXISTS ip_address, DROP COLUMN IF EXISTS user_agent'
    )
    await testStore.query(
      'ALTER TABLE audit DROP COLUMN IF EXISTS request_id, DROP COLUMN IF EXISTS principal_id, DROP COLUMN IF EXISTS ip_address, DROP COLUMN IF EXISTS user_agent, DROP COLUMN IF EXISTS outcome, DROP COLUMN IF EXISTS before_json, DROP COLUMN IF EXISTS after_json'
    )
    await testStore.query('DROP TABLE password_reset_requests')
    await testStore.run('DELETE FROM enterprise_schema_migrations WHERE version=5')
    assert.deepEqual(await verifyPostgresEnterpriseDatabase(testStore, { allowPrevious: true }), { version: 4 })

    const previous = new PostgresEnterpriseService(testStore, {
      schemaVersion: 4,
      totpKey: Buffer.alloc(32, 7),
    })
    const login = await previous.login({
      tenantId: 'crm-v4',
      email: 'admin@crm-v4.test',
      password: 'StrongPassword123!',
    })
    const principal = await previous.authenticate(login.token)
    const customers = await previous.listCrm(principal, 'customers', { page: 1, pageSize: 1 })
    assert.equal(customers.total, 0)
    await previous.writeCrm(principal, 'customers', undefined, {
      company: 'Legacy Search Co',
      contact: 'Visible Legacy',
      email: 'private-legacy@example.test',
    })
    const emailHidden = {
      ...principal,
      role: { ...principal.role, permissions: ['crm:read', 'deny:crm:email'] },
    }
    assert.equal((await previous.listCrm(principal, 'customers', { search: 'private-legacy@' })).total, 1)
    assert.equal((await previous.listCrm(emailHidden, 'customers', { search: 'private-legacy@' })).total, 0)
    assert.equal((await previous.listCrm(emailHidden, 'customers', { search: 'Legacy Search Co' })).total, 1)
    await assert.rejects(
      previous.requestPasswordReset({ tenantId: 'crm-v4', email: 'admin@crm-v4.test' }),
      (error) => error.status === 503 && error.code === 'password_reset_migration_required'
    )
  } finally {
    await testStore.close()
  }
})
