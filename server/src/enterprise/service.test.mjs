import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { createRequire } from 'node:module'
import { EnterpriseStore } from './store.mts'
import { EnterpriseService } from './service.mts'
import { createEnterpriseRouter } from './router.cjs'
import { openEnterpriseService } from './runtime.cjs'
import { base32, decryptTotpSecret, totpAtStep } from './totp.mts'
import { verifyApprovalContract } from './access-contract.mjs'
import { verifyCrmContract } from './crm-contract.mjs'

const require = createRequire(import.meta.url)
const express = require('express')
const adminPassword = 'Integration-password-42'
const totpKey = Buffer.alloc(32, 42)
async function fixture(t) {
  const directory = await mkdtemp(path.join(tmpdir(), 'pro-admin-api-'))
  let store = new EnterpriseStore(path.join(directory, 'business.sqlite'))
  let server
  t.after(async () => {
    if (server) await new Promise((resolve, reject) => server.close((error) => (error ? reject(error) : resolve())))
    store.close()
    await rm(directory, { recursive: true, force: true })
  })
  let now = Date.now()
  const service = new EnterpriseService(store, { now: () => now, totpKey })
  await service.bootstrap({
    tenantId: 'alpha',
    tenantName: 'Alpha',
    name: 'Admin A',
    email: 'admin@example.com',
    password: adminPassword,
  })
  await service.bootstrap({
    tenantId: 'beta',
    tenantName: 'Beta',
    name: 'Admin B',
    email: 'admin@example.com',
    password: adminPassword,
  })
  const app = express()
  app.use(express.json())
  app.use('/api', createEnterpriseRouter(service))
  app.use((_req, res) => res.status(404).json({ error: 'not_found' }))
  server = await new Promise((resolve, reject) => {
    const listening = app.listen(0, '127.0.0.1', (error) => (error ? reject(error) : resolve(listening)))
    listening.once('error', reject)
  })
  const base = `http://127.0.0.1:${server.address().port}/api`
  async function request(method, endpoint, token, body, tenant, extraHeaders = {}) {
    const response = await fetch(base + endpoint, {
      method,
      headers: {
        'Content-Type': 'application/json',
        'X-Session-Transport': 'bearer',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...(tenant ? { 'X-Tenant-ID': tenant } : {}),
        ...extraHeaders,
      },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    })
    return {
      status: response.status,
      body: response.status === 204 ? undefined : await response.json(),
      headers: response.headers,
    }
  }
  async function login(tenantId = 'alpha', address = 'admin@example.com', secret = adminPassword) {
    const result = await request('POST', '/auth/login', undefined, { tenantId, email: address, password: secret })
    assert.equal(result.status, 200)
    return result.body
  }
  const admin = await login()
  async function createMember(permissions = ['home:read', 'user:read']) {
    const role = await request('POST', '/admin/roles', admin.token, { name: 'Reader', code: 'reader', permissions })
    assert.equal(role.status, 201)
    const member = await request('POST', '/admin/users', admin.token, {
      name: 'Reader',
      email: 'reader@example.com',
      role: 'reader',
      status: 'active',
      password: adminPassword,
    })
    assert.equal(member.status, 201)
    return { user: member.body, role: role.body, session: await login('alpha', 'reader@example.com') }
  }
  return {
    request,
    login,
    admin,
    service,
    createMember,
    base,
    advance: (elapsed) => {
      now += elapsed
    },
    currentTime: () => now,
    reopen: () => {
      store.close()
      store = new EnterpriseStore(path.join(directory, 'business.sqlite'))
      service.store = store
    },
  }
}

test('SQLite CRM contract', async (t) => {
  const store = new EnterpriseStore(':memory:')
  t.after(() => store.close())
  await verifyCrmContract(t, new EnterpriseService(store))
})

test('authenticated CRM endpoints persist across a SQLite reopen', async (t) => {
  const f = await fixture(t)
  const base = '/admin/crm'
  const token = f.admin.token
  assert.equal((await f.request('GET', base + '/customers')).status, 401)
  const customer = await f.request('POST', base + '/customers', token, {
    company: 'Example',
    contact: 'Chen',
    email: 'chen@example.test',
  })
  assert.equal(customer.status, 201)
  const customerId = customer.body.id
  const follow = await f.request('POST', base + '/follow-ups', token, {
    customerId,
    kind: 'meeting',
    content: 'Discuss quote',
  })
  assert.equal(follow.status, 201)
  const opportunity = await f.request('POST', base + '/opportunities', token, {
    customerId,
    title: 'New project',
    amount: 123,
    expectedCloseOn: '2028-01-01',
  })
  assert.equal(opportunity.status, 201)
  f.reopen()
  const path = base + '/opportunities/' + opportunity.body.id
  const patch = { expectedStage: 'discovery', stage: 'proposal' }
  assert.equal((await f.request('PATCH', path, token, patch)).status, 200)
  assert.equal((await f.request('PATCH', path, token, patch)).status, 409)
  assert.equal((await f.request('GET', path, token)).body.stage, 'proposal')
  assert.equal((await f.request('GET', base + '/follow-ups?customerId=' + customerId, token)).body.total, 1)
})

test('SQLite approval contract', async (t) => {
  const store = new EnterpriseStore(':memory:')
  t.after(() => store.close())
  await verifyApprovalContract(t, new EnterpriseService(store))
})

test('tenant-bound sessions isolate list, record, write, audit and spoofed headers', async (t) => {
  const f = await fixture(t),
    beta = await f.login('beta')
  const alphaUsers = await f.request('GET', '/admin/users', f.admin.token)
  assert.equal(alphaUsers.body.total, 1)
  assert.equal(alphaUsers.body.items[0].name, 'Admin A')
  assert.equal((await f.request('GET', '/admin/users', f.admin.token, undefined, 'beta')).status, 403)
  assert.equal((await f.request('GET', `/admin/users/${beta.user.id}`, f.admin.token)).status, 404)
  assert.equal(
    (await f.request('PATCH', `/admin/users/${beta.user.id}`, f.admin.token, { name: 'Spoofed' })).status,
    404
  )
  assert.equal((await f.request('DELETE', `/admin/users/${beta.user.id}`, f.admin.token)).status, 404)
  assert.equal((await f.request('POST', '/admin/users', f.admin.token, { tenantId: 'beta' })).status, 400)
  const audit = await f.request('GET', '/admin/audit', beta.token)
  assert.deepEqual(new Set(audit.body.items.map((row) => row.recordId)), new Set(['beta', beta.user.id]))
  assert.equal(alphaUsers.headers.get('cache-control'), 'no-store')
})
test('audit list filters, request correlation fields, and export follow the same query', async (t) => {
  const f = await fixture(t)
  const listed = await f.request('GET', '/admin/audit?page=1&pageSize=50', f.admin.token)
  assert.equal(listed.status, 200)
  const loginRow = listed.body.items.find((row) => row.action === 'login')
  assert.ok(loginRow?.requestId)
  assert.equal(loginRow.outcome, 'success')
  const action = loginRow.action
  const filtered = await f.request(
    'GET',
    `/admin/audit?page=1&pageSize=50&filters[action]=${encodeURIComponent(action)}`,
    f.admin.token
  )
  assert.equal(filtered.status, 200)
  assert.ok(filtered.body.total >= 1)
  assert.ok(filtered.body.items.every((row) => row.action === action))
  const denied = await f.request('GET', '/admin/audit?outcome=denied', f.admin.token)
  assert.equal(denied.status, 200)
  const exported = await f.request(
    'GET',
    `/admin/audit/export?format=json&filters[action]=${encodeURIComponent(action)}`,
    f.admin.token
  )
  assert.equal(exported.status, 200)
  assert.equal(exported.body.total, filtered.body.total)
  assert.equal(exported.body.items.length, filtered.body.total)
  assert.equal((await f.request('GET', '/admin/audit?from=not-a-date', f.admin.token)).status, 400)
  assert.equal((await f.request('GET', '/admin/users?filters[action]=update', f.admin.token)).status, 400)
})

test('only a designated platform administrator can manage tenant records', async (t) => {
  const f = await fixture(t)
  assert.equal((await f.request('GET', '/admin/tenants', f.admin.token)).status, 403)
  f.service.grantPlatformAdmin('alpha', 'admin@example.com')
  const grants = await f.request('GET', '/permissions/current', f.admin.token)
  assert.ok(grants.body.roles.some((role) => role.code === 'platform-admin' && role.permissions.includes('tenant:*')))

  const initial = await f.request('GET', '/admin/tenants?page=1&pageSize=10', f.admin.token)
  assert.equal(initial.status, 200)
  assert.deepEqual(
    initial.body.items.map((row) => row.id),
    ['alpha', 'beta']
  )
  assert.equal((await f.request('GET', '/admin/tenants/beta', f.admin.token)).body.name, 'Beta')
  assert.equal((await f.request('GET', '/admin/tenants?sort=name%3BDROP', f.admin.token)).status, 400)

  const created = await f.request('POST', '/admin/tenants', f.admin.token, {
    tenantId: 'gamma',
    name: 'Gamma',
    adminName: 'Admin G',
    adminEmail: 'gamma@example.com',
    adminPassword,
  })
  assert.equal(created.status, 201)
  assert.equal(created.body.id, 'gamma')
  assert.equal(created.body.adminEmail, 'gamma@example.com')
  assert.equal(JSON.stringify(created.body).includes(adminPassword), false)
  assert.equal(
    (await f.request('POST', '/admin/tenants', f.admin.token, { tenantId: 'gamma', name: 'Duplicate' })).status,
    400
  )
  const gamma = await f.login('gamma', 'gamma@example.com')
  assert.equal((await f.request('GET', '/admin/tenants', gamma.token)).status, 403)
  assert.equal((await f.request('PATCH', '/admin/tenants/beta', gamma.token, { name: 'No' })).status, 403)
  assert.equal((await f.request('POST', '/admin/tenants', gamma.token, {})).status, 403)
  assert.equal(
    (
      await f.request('POST', '/admin/roles', f.admin.token, {
        name: 'Platform',
        code: 'platform',
        permissions: ['tenant:read'],
      })
    ).status,
    403
  )
  assert.throws(
    () => f.service.revokePlatformAdmin('alpha', 'admin@example.com'),
    (error) => error.status === 409
  )

  const updated = await f.request('PATCH', '/admin/tenants/gamma', f.admin.token, { name: 'Gamma Team' })
  assert.equal(updated.status, 200)
  assert.equal(updated.body.name, 'Gamma Team')
  assert.equal((await f.request('DELETE', '/admin/tenants/alpha', f.admin.token)).status, 409)
  assert.equal((await f.request('DELETE', '/admin/tenants/gamma', f.admin.token)).status, 204)
  assert.equal((await f.request('GET', '/auth/session', gamma.token)).status, 401)
  assert.equal((await f.request('GET', '/admin/tenants/gamma', f.admin.token)).body.status, 'disabled')
  assert.equal((await f.request('PATCH', '/admin/tenants/gamma', f.admin.token, { status: 'active' })).status, 200)
  assert.equal((await f.login('gamma', 'gamma@example.com')).tenantId, 'gamma')
  f.service.grantPlatformAdmin('gamma', 'gamma@example.com')
  assert.ok(f.service.revokePlatformAdmin('gamma', 'gamma@example.com'))
  f.service.grantPlatformAdmin('gamma', 'gamma@example.com')
  assert.equal((await f.request('DELETE', '/admin/tenants/gamma', f.admin.token)).status, 204)
  assert.throws(
    () => f.service.revokePlatformAdmin('alpha', 'admin@example.com'),
    (error) => error.status === 409
  )
})

test('enterprise TOTP requires password, encrypted enrollment, one-time login codes and recovery', async (t) => {
  const f = await fixture(t)
  const endpoint = '/auth/totp'
  assert.deepEqual((await f.request('GET', endpoint, f.admin.token)).body, {
    enabled: false,
    available: true,
    recoveryCodesRemaining: 0,
  })
  assert.equal((await f.request('POST', `${endpoint}/setup`, f.admin.token, { password: 'wrong' })).status, 401)
  const setup = await f.request('POST', `${endpoint}/setup`, f.admin.token, { password: adminPassword })
  assert.equal(setup.status, 200)
  assert.match(setup.body.uri, /^otpauth:\/\/totp\//)
  const principal = f.service.store.one(
    'SELECT principal_id FROM users WHERE tenant_id=? AND id=?',
    'alpha',
    f.admin.user.id
  )
  const row = f.service.store.one('SELECT * FROM totp_credentials WHERE principal_id=?', principal.principal_id)
  assert.ok(row)
  const secret = decryptTotpSecret(row.secret_ciphertext, totpKey, principal.principal_id)
  assert.equal(setup.body.secret, base32(secret))
  assert.ok(!row.secret_ciphertext.includes(setup.body.secret))
  assert.throws(() => new EnterpriseService(f.service.store), /ENTERPRISE_TOTP_KEY/)
  assert.throws(() => new EnterpriseService(f.service.store, { totpKey: Buffer.alloc(32, 1) }), /cannot decrypt/)
  assert.equal((await f.request('POST', `${endpoint}/confirm`, f.admin.token, { code: 'not-a-code' })).status, 401)
  const code = () => totpAtStep(secret, Math.floor(f.currentTime() / 30000))
  const confirmed = await f.request('POST', `${endpoint}/confirm`, f.admin.token, { code: code() })
  assert.equal(confirmed.status, 200)
  assert.equal(confirmed.body.recoveryCodes.length, 10)
  assert.equal((await f.request('GET', endpoint, f.admin.token)).body.recoveryCodesRemaining, 10)

  const passwordOnly = await f.request('POST', '/auth/login', undefined, {
    tenantId: 'alpha',
    email: 'admin@example.com',
    password: adminPassword,
  })
  assert.deepEqual(passwordOnly.body, { totpRequired: true })
  assert.equal(
    (
      await f.request('POST', '/auth/login', undefined, {
        tenantId: 'alpha',
        email: 'admin@example.com',
        password: adminPassword,
        totpCode: code(),
      })
    ).status,
    401
  )
  f.advance(31_000)
  const nextCode = code()
  assert.equal(
    (
      await f.request('POST', '/auth/login', undefined, {
        tenantId: 'alpha',
        email: 'admin@example.com',
        password: adminPassword,
        totpCode: nextCode,
      })
    ).status,
    200
  )
  assert.equal(
    (
      await f.request('POST', '/auth/login', undefined, {
        tenantId: 'alpha',
        email: 'admin@example.com',
        password: adminPassword,
        totpCode: nextCode,
      })
    ).status,
    401
  )

  const firstRecovery = confirmed.body.recoveryCodes[0]
  assert.equal(
    (
      await f.request('POST', '/auth/login', undefined, {
        tenantId: 'alpha',
        email: 'admin@example.com',
        password: adminPassword,
        recoveryCode: firstRecovery,
      })
    ).status,
    200
  )
  assert.equal(
    (
      await f.request('POST', '/auth/login', undefined, {
        tenantId: 'alpha',
        email: 'admin@example.com',
        password: adminPassword,
        recoveryCode: firstRecovery,
      })
    ).status,
    401
  )
  assert.equal((await f.request('GET', endpoint, f.admin.token)).body.recoveryCodesRemaining, 9)

  f.advance(31_000)
  const rotated = await f.request('POST', `${endpoint}/recovery`, f.admin.token, {
    password: adminPassword,
    totpCode: code(),
  })
  assert.equal(rotated.status, 200)
  assert.equal(rotated.body.recoveryCodes.length, 10)
  assert.equal(
    (
      await f.request('POST', '/auth/login', undefined, {
        tenantId: 'alpha',
        email: 'admin@example.com',
        password: adminPassword,
        recoveryCode: confirmed.body.recoveryCodes[1],
      })
    ).status,
    401
  )
  assert.equal(
    (
      await f.request('POST', `${endpoint}/disable`, f.admin.token, {
        password: 'wrong',
        recoveryCode: rotated.body.recoveryCodes[0],
      })
    ).status,
    401
  )
  assert.equal(
    (
      await f.request('POST', `${endpoint}/disable`, f.admin.token, {
        password: adminPassword,
        recoveryCode: rotated.body.recoveryCodes[0],
      })
    ).status,
    200
  )
  assert.equal((await f.request('GET', endpoint, f.admin.token)).body.enabled, false)
  assert.equal(
    (
      await f.request('POST', '/auth/login', undefined, {
        tenantId: 'alpha',
        email: 'admin@example.com',
        password: adminPassword,
      })
    ).status,
    200
  )
})

test('one enterprise principal shares TOTP across linked tenants and second-factor attempts are limited', async (t) => {
  const f = await fixture(t)
  const alpha = f.service.store.one(
    'SELECT principal_id FROM users WHERE tenant_id=? AND id=?',
    'alpha',
    f.admin.user.id
  )
  f.service.store.run('UPDATE users SET principal_id=? WHERE tenant_id=?', alpha.principal_id, 'beta')
  const beta = await f.login('beta')
  const setup = await f.request('POST', '/auth/totp/setup', f.admin.token, { password: adminPassword })
  assert.equal(setup.status, 200)
  const row = f.service.store.one('SELECT * FROM totp_credentials WHERE principal_id=?', alpha.principal_id)
  const secret = decryptTotpSecret(row.secret_ciphertext, totpKey, alpha.principal_id)
  const code = () => totpAtStep(secret, Math.floor(f.currentTime() / 30000))
  assert.equal((await f.request('POST', '/auth/totp/confirm', f.admin.token, { code: code() })).status, 200)
  assert.equal((await f.request('GET', '/auth/session', beta.token)).status, 401)
  assert.deepEqual(
    (
      await f.request('POST', '/auth/login', undefined, {
        tenantId: 'beta',
        email: 'admin@example.com',
        password: adminPassword,
      })
    ).body,
    { totpRequired: true }
  )
  for (let attempt = 0; attempt < 10; attempt++) {
    assert.equal(
      (
        await f.request('POST', '/auth/login', undefined, {
          tenantId: 'beta',
          email: 'admin@example.com',
          password: adminPassword,
          totpCode: 'xxxxxx',
        })
      ).status,
      401
    )
  }
  assert.equal(
    (
      await f.request('POST', '/auth/login', undefined, {
        tenantId: 'beta',
        email: 'admin@example.com',
        password: adminPassword,
        totpCode: code(),
      })
    ).status,
    429
  )
  f.advance(10 * 60_000 + 30_000)
  assert.equal(
    (
      await f.request('POST', '/auth/login', undefined, {
        tenantId: 'beta',
        email: 'admin@example.com',
        password: adminPassword,
        totpCode: code(),
      })
    ).status,
    200
  )
})
test('an authenticated identity can switch only to an active linked tenant membership', async (t) => {
  const f = await fixture(t)
  const alphaUser = f.service.store.one('SELECT id,principal_id FROM users WHERE tenant_id=?', 'alpha')
  const betaUser = f.service.store.one('SELECT id,principal_id FROM users WHERE tenant_id=?', 'beta')
  assert.notEqual(alphaUser.principal_id, betaUser.principal_id)

  // This is an operator-provisioned identity link. The public API intentionally cannot create one.
  f.service.store.run(
    'UPDATE users SET principal_id=? WHERE tenant_id=? AND id=?',
    alphaUser.principal_id,
    'beta',
    betaUser.id
  )
  assert.equal(f.service.store.one('SELECT id FROM principals WHERE id=?', betaUser.principal_id), undefined)

  const switched = await f.request('POST', '/auth/session/tenant', f.admin.token, { tenantId: 'beta' })
  assert.equal(switched.status, 200)
  assert.equal(switched.body.tenantId, 'beta')
  assert.equal((await f.request('GET', '/auth/session', f.admin.token)).body.tenantId, 'beta')
  assert.equal((await f.request('GET', '/admin/users', f.admin.token)).body.items[0].id, betaUser.id)
  assert.equal((await f.request('GET', '/admin/users', f.admin.token, undefined, 'alpha')).status, 403)

  const switchedBack = await f.request('POST', '/auth/session/tenant', f.admin.token, { tenantId: 'alpha' })
  assert.equal(switchedBack.status, 200)
  assert.equal(switchedBack.body.tenantId, 'alpha')
  assert.equal((await f.request('POST', '/auth/session/tenant', f.admin.token, { tenantId: 'missing' })).status, 403)
  assert.equal(
    (await f.request('POST', '/auth/session/tenant', f.admin.token, { tenantId: 'beta', principalId: 'spoof' })).status,
    400
  )
})
test('RBAC enforces direct requests; client roles and GitHub/demo tokens cannot grant access', async (t) => {
  const f = await fixture(t),
    member = await f.createMember()
  assert.equal((await f.request('GET', '/admin/users', member.session.token)).status, 200)
  assert.equal((await f.request('GET', '/admin/roles', member.session.token)).status, 403)
  assert.equal(
    (await f.request('POST', '/admin/users', member.session.token, { name: 'Bypass', user_role: 'tenant-admin' }))
      .status,
    403
  )
  assert.equal(
    (await f.request('GET', '/permissions/current', member.session.token)).body.permissions.includes('*:*'),
    false
  )
  for (const token of [undefined, 'admin@test.com', 'gho_unknown', 'x'.repeat(43)])
    assert.equal((await f.request('GET', '/admin/users', token)).status, 401)
})
test('role resource scopes filter lists and reject records outside the selected set', async (t) => {
  const f = await fixture(t)
  const role = await f.request('POST', '/admin/roles', f.admin.token, {
    name: 'Selected user reader',
    code: 'selected-user-reader',
    permissions: ['home:read', 'user:read'],
    scopes: { user: { mode: 'restricted', ids: [f.admin.user.id] }, role: { mode: 'deny', ids: [] } },
  })
  assert.equal(role.status, 201)
  const user = await f.request('POST', '/admin/users', f.admin.token, {
    name: 'Scoped reader',
    email: 'scoped@example.com',
    role: role.body.code,
    status: 'active',
    password: adminPassword,
  })
  assert.equal(user.status, 201)
  const session = await f.login('alpha', 'scoped@example.com')
  const list = await f.request('GET', '/admin/users', session.token)
  assert.equal(list.status, 200)
  assert.deepEqual(
    list.body.items.map(({ id }) => id),
    [f.admin.user.id]
  )
  assert.equal((await f.request('GET', `/admin/users/${f.admin.user.id}`, session.token)).status, 200)
  assert.equal((await f.request('GET', `/admin/users/${user.body.id}`, session.token)).status, 403)
  assert.equal((await f.request('GET', '/admin/roles', session.token)).status, 403)
  assert.ok(
    (await f.request('GET', '/permissions/current', session.token)).body.routes.includes('/administration/users')
  )

  const denied = await f.request('PATCH', `/admin/roles/${role.body.id}`, f.admin.token, {
    scopes: { user: { mode: 'deny', ids: [] }, role: { mode: 'deny', ids: [] } },
  })
  assert.equal(denied.status, 200)
  assert.equal((await f.request('GET', '/admin/users', session.token)).status, 403)
  assert.ok(
    !(await f.request('GET', '/permissions/current', session.token)).body.routes.includes('/administration/users')
  )
})
test('a delegated operator cannot manufacture stronger roles, assign admins or modify stronger users', async (t) => {
  const f = await fixture(t),
    member = await f.createMember(['home:read', 'role:*', 'user:*'])
  const escalation = await f.request('POST', '/admin/roles', member.session.token, {
    name: 'Root',
    code: 'root',
    permissions: ['*:*'],
  })
  assert.equal(escalation.status, 403)
  assert.equal(
    (await f.request('PATCH', `/admin/users/${member.user.id}`, member.session.token, { role: 'tenant-admin' })).status,
    403
  )
  assert.equal(
    (await f.request('PATCH', `/admin/users/${f.admin.user.id}`, member.session.token, { name: 'Hijacked' })).status,
    403
  )
  const role = await f.request('POST', '/admin/roles', member.session.token, {
    name: 'Other reader',
    code: 'other-reader',
    permissions: ['user:read'],
  })
  assert.equal(role.status, 409)
  const empty = await f.request('POST', '/admin/roles', member.session.token, {
    name: 'Other reader',
    code: 'other-reader',
    permissions: [],
  })
  assert.equal(empty.status, 201)
  const change = { kind: 'role', targetId: empty.body.id, change: { permissions: ['user:read'] } }
  const preview = await f.request('POST', '/admin/access-requests/preview', member.session.token, change)
  assert.equal(preview.status, 200)
  const proposal = await f.request('POST', '/admin/access-requests', member.session.token, {
    ...change,
    reason: 'Give the reader access to users',
    fingerprint: preview.body.fingerprint,
  })
  assert.equal(proposal.status, 201)
  assert.equal(
    (
      await f.request('POST', `/admin/access-requests/${proposal.body.id}/decision`, member.session.token, {
        decision: 'approve',
        reason: 'Self approval is not permitted',
      })
    ).status,
    403
  )
  const approved = await f.request('POST', `/admin/access-requests/${proposal.body.id}/decision`, f.admin.token, {
    decision: 'approve',
    reason: 'Reviewed delegated grant',
  })
  assert.equal(approved.status, 200)
  assert.equal(approved.body.status, 'approved')
  assert.deepEqual((await f.request('GET', `/admin/roles/${empty.body.id}`, f.admin.token)).body.permissions, [
    'user:read',
  ])
})
test('access requests are tenant isolated and stale previews cannot apply', async (t) => {
  const f = await fixture(t)
  const operator = await f.createMember(['home:read', 'role:*', 'user:read', 'access:read', 'access:approve'])
  const role = await f.request('POST', '/admin/roles', operator.session.token, {
    name: 'Pending role',
    code: 'pending-role',
    permissions: [],
  })
  assert.equal(role.status, 201)
  const change = { kind: 'role', targetId: role.body.id, change: { permissions: ['user:read'] } }
  const preview = await f.request('POST', '/admin/access-requests/preview', operator.session.token, change)
  assert.equal(preview.status, 200)
  assert.equal(
    (
      await f.request('POST', '/admin/access-requests', operator.session.token, {
        ...change,
        reason: 'Old preview',
        fingerprint: 'x'.repeat(64),
      })
    ).status,
    409
  )
  const proposal = await f.request('POST', '/admin/access-requests', operator.session.token, {
    ...change,
    reason: 'Let the role list users',
    fingerprint: preview.body.fingerprint,
  })
  assert.equal(proposal.status, 201)
  const beta = await f.login('beta')
  assert.equal((await f.request('GET', '/admin/access-requests', beta.token)).body.total, 0)
  assert.equal(
    (
      await f.request('POST', `/admin/access-requests/${proposal.body.id}/decision`, beta.token, {
        decision: 'approve',
        reason: 'Other tenant',
      })
    ).status,
    404
  )
  assert.equal(
    (
      await f.request('PATCH', `/admin/roles/${role.body.id}`, f.admin.token, {
        permissions: ['home:read'],
      })
    ).status,
    409
  )
  assert.equal(
    (
      await f.request('PATCH', `/admin/roles/${role.body.id}`, f.admin.token, {
        name: 'Renamed while pending',
      })
    ).status,
    200
  )
  const stale = await f.request('POST', `/admin/access-requests/${proposal.body.id}/decision`, f.admin.token, {
    decision: 'approve',
    reason: 'Checked',
  })
  assert.equal(stale.status, 200)
  assert.equal(stale.body.status, 'stale')
  assert.deepEqual((await f.request('GET', `/admin/roles/${role.body.id}`, f.admin.token)).body.permissions, [])
  assert.equal(
    (
      await f.request('POST', `/admin/access-requests/${proposal.body.id}/decision`, f.admin.token, {
        decision: 'approve',
        reason: 'Again',
      })
    ).status,
    409
  )
})
test('an independent reviewer can activate a user while direct activation is blocked', async (t) => {
  const f = await fixture(t)
  const reviewer = await f.createMember(['home:read', 'user:read', 'access:read', 'access:approve'])
  const target = await f.request('POST', '/admin/users', f.admin.token, {
    name: 'Pending member',
    email: 'pending@example.com',
    role: reviewer.role.code,
    status: 'disabled',
    password: adminPassword,
  })
  assert.equal(target.status, 201)
  assert.equal(
    (
      await f.request('PATCH', `/admin/users/${target.body.id}`, f.admin.token, {
        status: 'active',
      })
    ).status,
    409
  )
  const change = { kind: 'user', targetId: target.body.id, change: { role: reviewer.role.code, status: 'active' } }
  const preview = await f.request('POST', '/admin/access-requests/preview', f.admin.token, change)
  assert.equal(preview.status, 200)
  const proposal = await f.request('POST', '/admin/access-requests', f.admin.token, {
    ...change,
    reason: 'Onboard new team member',
    fingerprint: preview.body.fingerprint,
  })
  assert.equal(proposal.status, 201)
  assert.equal(
    (
      await f.request('POST', `/admin/access-requests/${proposal.body.id}/decision`, f.admin.token, {
        decision: 'approve',
        reason: 'Self review',
      })
    ).status,
    403
  )
  const approved = await f.request(
    'POST',
    `/admin/access-requests/${proposal.body.id}/decision`,
    reviewer.session.token,
    {
      decision: 'approve',
      reason: 'Account verified',
    }
  )
  assert.equal(approved.status, 200)
  assert.equal(approved.body.status, 'approved')
  assert.equal((await f.request('GET', `/admin/users/${target.body.id}`, f.admin.token)).body.status, 'active')
  assert.equal(
    (
      await f.request('POST', '/auth/login', undefined, {
        tenantId: 'alpha',
        email: 'pending@example.com',
        password: adminPassword,
      })
    ).status,
    200
  )
})
test('role revocation is effective on the next server request, with an already-issued session', async (t) => {
  const f = await fixture(t),
    member = await f.createMember()
  const change = await f.request('PATCH', `/admin/roles/${member.role.id}`, f.admin.token, {
    permissions: ['home:read'],
  })
  assert.equal(change.status, 200)
  assert.equal((await f.request('GET', '/admin/users', member.session.token)).status, 403)
  assert.deepEqual((await f.request('GET', '/permissions/current', member.session.token)).body.permissions, [
    'home:read',
  ])
})
test('disable, delete, password reset, logout, expiry and disabled tenants revoke real sessions', async (t) => {
  const f = await fixture(t),
    member = await f.createMember()
  assert.equal(
    (await f.request('PATCH', `/admin/users/${member.user.id}`, f.admin.token, { status: 'disabled' })).status,
    200
  )
  assert.equal((await f.request('GET', '/admin/users', member.session.token)).status, 401)
  assert.equal(
    (
      await f.request('POST', '/auth/login', undefined, {
        tenantId: 'alpha',
        email: 'reader@example.com',
        password: adminPassword,
      })
    ).status,
    401
  )
  await f.request('PATCH', `/admin/users/${member.user.id}`, f.admin.token, { status: 'active' })
  const active = await f.login('alpha', 'reader@example.com')
  const newPassword = 'Changed-password-123'
  await f.request('PATCH', `/admin/users/${member.user.id}`, f.admin.token, { password: newPassword })
  assert.equal((await f.request('GET', '/auth/session', active.token)).status, 401)
  assert.equal(
    (
      await f.request('POST', '/auth/login', undefined, {
        tenantId: 'alpha',
        email: 'reader@example.com',
        password: adminPassword,
      })
    ).status,
    401
  )
  const reset = await f.login('alpha', 'reader@example.com', newPassword)
  assert.equal((await f.request('DELETE', '/auth/session', reset.token)).status, 204)
  assert.equal((await f.request('GET', '/auth/session', reset.token)).status, 401)
  const beforeDelete = await f.login('alpha', 'reader@example.com', newPassword)
  assert.equal((await f.request('DELETE', `/admin/users/${member.user.id}`, f.admin.token)).status, 204)
  assert.equal((await f.request('GET', '/auth/session', beforeDelete.token)).status, 401)
  const beta = await f.login('beta')
  f.service.store.run('UPDATE tenants SET status=? WHERE id=?', 'disabled', 'beta')
  assert.equal((await f.request('GET', '/auth/session', beta.token)).status, 401)
  f.advance(8 * 60 * 60 * 1000 + 1)
  assert.equal((await f.request('GET', '/auth/session', f.admin.token)).status, 401)
})
test('last administrator and built-in role stay valid; assigned roles cannot be deleted or renamed', async (t) => {
  const f = await fixture(t),
    member = await f.createMember()
  assert.equal(
    (await f.request('PATCH', `/admin/users/${f.admin.user.id}`, f.admin.token, { status: 'disabled' })).status,
    409
  )
  assert.equal((await f.request('DELETE', `/admin/users/${f.admin.user.id}`, f.admin.token)).status, 409)
  assert.equal(
    (await f.request('PATCH', `/admin/users/${f.admin.user.id}`, f.admin.token, { role: 'reader' })).status,
    409
  )
  assert.equal((await f.request('DELETE', `/admin/roles/${member.role.id}`, f.admin.token)).status, 409)
  assert.equal(
    (await f.request('PATCH', `/admin/roles/${member.role.id}`, f.admin.token, { code: 'renamed' })).status,
    409
  )
  const roles = await f.request('GET', '/admin/roles', f.admin.token)
  const builtin = roles.body.items.find((role) => role.code === 'tenant-admin')
  assert.equal((await f.request('PATCH', `/admin/roles/${builtin.id}`, f.admin.token, { permissions: [] })).status, 409)
})
test('audit failure rolls back both business changes and session revocation; audit is append-only', async (t) => {
  const f = await fixture(t),
    member = await f.createMember()
  const before = await f.request('GET', '/admin/audit', f.admin.token)
  f.service.store.db.exec(
    "CREATE TRIGGER reject_audit BEFORE INSERT ON audit WHEN NEW.action='update' BEGIN SELECT RAISE(ABORT, 'test_audit_unavailable'); END;"
  )
  const actor = f.service.authenticate(f.admin.token)
  await assert.rejects(
    f.service.write(actor, 'users', 'update', member.user.id, { status: 'disabled' }),
    /test_audit_unavailable/
  )
  assert.equal((await f.request('GET', '/admin/users', member.session.token)).status, 200)
  assert.equal((await f.request('GET', '/admin/audit', f.admin.token)).body.total, before.body.total)
  assert.throws(() => f.service.store.run('DELETE FROM audit'), /audit_append_only/)
  assert.throws(() => f.service.store.run('UPDATE audit SET actor=?', 'tampered'), /audit_append_only/)
  assert.equal((await f.request('POST', '/admin/audit', f.admin.token, {})).status, 404)
})
test('a session revoked while a password is hashing cannot commit a pending mutation', async (t) => {
  const f = await fixture(t),
    member = await f.createMember()
  const actor = f.service.authenticate(f.admin.token)
  const pending = f.service.write(actor, 'users', 'update', member.user.id, { password: 'Some-new-password-123' })
  f.service.logout(actor)
  await assert.rejects(pending, (error) => error.status === 401)
  await f.login('alpha', 'reader@example.com')
})
test('persistent data, audit and hashed sessions survive reopen without leaking credentials', async (t) => {
  const f = await fixture(t),
    member = await f.createMember()
  const row = f.service.store.one('SELECT password_hash FROM users WHERE id=?', member.user.id)
  assert.match(row.password_hash, /^scrypt:/)
  assert.equal(JSON.stringify(f.service.store.all('SELECT * FROM sessions')).includes(f.admin.token), false)
  f.reopen()
  const users = await f.request('GET', '/admin/users', f.admin.token)
  assert.equal(users.body.total, 2)
  assert.equal(JSON.stringify(users.body).includes('password'), false)
  assert.ok((await f.request('GET', '/admin/audit', f.admin.token)).body.total >= 4)
  await assert.rejects(
    f.service.bootstrap({
      tenantId: 'alpha',
      tenantName: 'Alpha',
      name: 'Reset',
      email: 'reset@example.com',
      password: adminPassword,
    }),
    (error) => error.status === 409
  )
})
test('pagination, search, sorting, fields and references reject malformed or injected input', async (t) => {
  const f = await fixture(t),
    member = await f.createMember()
  for (const query of ['page=0', 'pageSize=201', 'sort=name%3BDROP%20TABLE%20users', 'order=sideways', 'page=1&page=2'])
    assert.equal((await f.request('GET', `/admin/users?${query}`, f.admin.token)).status, 400)
  const filtered = await f.request(
    'GET',
    '/admin/users?page=1&pageSize=1&search=reader&sort=email&order=desc',
    f.admin.token
  )
  assert.equal(filtered.body.total, 1)
  assert.equal(filtered.body.items[0].id, member.user.id)
  assert.equal(
    (await f.request('PATCH', `/admin/users/${member.user.id}`, f.admin.token, { role: 'missing' })).status,
    400
  )
  assert.equal(
    (
      await f.request('POST', '/admin/roles', f.admin.token, {
        code: 'bad',
        name: 'Bad',
        permissions: ['invented:read'],
      })
    ).status,
    400
  )
  assert.equal(
    (await f.request('PATCH', `/admin/users/${member.user.id}`, f.admin.token, { email: 'ADMIN@example.com' })).status,
    409
  )
  assert.equal((await f.request('GET', '/admin/users', f.admin.token)).body.total, 2)
})
test('login rate limits rejected attempts and sets retry metadata', async (t) => {
  const f = await fixture(t)
  // Fixture has one login. Invalid bodies still consume a rate-limit attempt before domain validation.
  for (let attempt = 0; attempt < 19; attempt++)
    assert.equal((await f.request('POST', '/auth/login', undefined, {})).status, 400)
  const blocked = await f.request('POST', '/auth/login', undefined, {})
  assert.equal(blocked.status, 429)
  assert.ok(Number(blocked.headers.get('retry-after')) > 0)
})
test('password reset is accepted anonymously and applied only by another administrator', async (t) => {
  const f = await fixture(t)
  const nextPassword = 'Replacement-password-42'
  const unknown = await f.request('POST', '/auth/password-resets', undefined, {
    tenantId: 'alpha',
    email: 'missing@example.com',
  })
  assert.equal(unknown.status, 200)
  assert.deepEqual(unknown.body, { accepted: true })
  assert.equal((await f.request('GET', '/admin/password-resets')).status, 401)

  const sole = await f.request('POST', '/auth/password-resets', undefined, {
    tenantId: 'beta',
    email: 'admin@example.com',
  })
  assert.equal(sole.status, 200)
  assert.deepEqual(sole.body, { accepted: true })
  const beta = await f.login('beta')
  const betaList = await f.request('GET', '/admin/password-resets', beta.token, undefined, 'beta')
  assert.equal(betaList.status, 200)
  assert.equal(betaList.body.total, 0)

  const reviewer = await f.request('POST', '/admin/users', f.admin.token, {
    name: 'Reviewer',
    email: 'reviewer@example.com',
    role: 'tenant-admin',
    status: 'active',
    password: adminPassword,
  })
  assert.equal(reviewer.status, 201)
  const requested = await f.request('POST', '/auth/password-resets', undefined, {
    tenantId: 'alpha',
    email: 'admin@example.com',
    password: 'should-not-be-accepted',
  })
  assert.equal(requested.status, 400)
  const accepted = await f.request('POST', '/auth/password-resets', undefined, {
    tenantId: 'alpha',
    email: 'admin@example.com',
  })
  assert.equal(accepted.status, 200)
  assert.deepEqual(accepted.body, { accepted: true })
  const again = await f.request('POST', '/auth/password-resets', undefined, {
    tenantId: 'alpha',
    email: 'admin@example.com',
  })
  assert.equal(again.status, 200)
  const listed = await f.request('GET', '/admin/password-resets?status=pending', f.admin.token)
  assert.equal(listed.status, 200)
  assert.equal(listed.body.total, 1)
  assert.equal(listed.body.items[0].email, 'admin@example.com')
  assert.equal(JSON.stringify(listed.body).includes(nextPassword), false)
  const requestId = listed.body.items[0].id

  const self = await f.request('POST', `/admin/password-resets/${requestId}/decision`, f.admin.token, {
    decision: 'approve',
    reason: 'self',
    password: nextPassword,
  })
  assert.equal(self.status, 403)
  const short = await f.request(
    'POST',
    `/admin/password-resets/${requestId}/decision`,
    (await f.login('alpha', 'reviewer@example.com')).token,
    { decision: 'approve', reason: 'too short', password: 'short' }
  )
  assert.equal(short.status, 400)
  const reviewerSession = await f.login('alpha', 'reviewer@example.com')
  const approved = await f.request('POST', `/admin/password-resets/${requestId}/decision`, reviewerSession.token, {
    decision: 'approve',
    reason: 'verified identity',
    password: nextPassword,
  })
  assert.equal(approved.status, 200)
  assert.equal(approved.body.status, 'approved')
  assert.equal(JSON.stringify(approved.body).includes(nextPassword), false)
  assert.equal((await f.request('GET', '/auth/session', f.admin.token)).status, 401)
  assert.equal(
    (
      await f.request('POST', '/auth/login', undefined, {
        tenantId: 'alpha',
        email: 'admin@example.com',
        password: adminPassword,
      })
    ).status,
    401
  )
  const restored = await f.login('alpha', 'admin@example.com', nextPassword)
  assert.ok(restored.token)
})

test('browser login sets an HttpOnly cookie, omits the token, and requires CSRF on writes', async (t) => {
  const f = await fixture(t)
  const login = await fetch(`${f.base}/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ tenantId: 'alpha', email: 'admin@example.com', password: adminPassword }),
  })
  assert.equal(login.status, 200)
  const body = await login.json()
  assert.equal(body.token, undefined)
  assert.equal(typeof body.csrfToken, 'string')
  assert.equal(typeof body.sessionId, 'string')
  const cookie = login.headers.getSetCookie?.().join('; ') || login.headers.get('set-cookie') || ''
  assert.match(cookie, /enterprise_session=/)
  assert.match(cookie, /HttpOnly/)
  const denied = await fetch(`${f.base}/admin/roles`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Cookie: cookie.split(';')[0],
      'X-Tenant-ID': 'alpha',
    },
    body: JSON.stringify({ name: 'No CSRF', code: 'nocsrf', permissions: ['home:read'] }),
  })
  assert.equal(denied.status, 403)
  const deniedAudit = await fetch(`${f.base}/admin/audit?outcome=denied&pageSize=20`, {
    headers: { Cookie: cookie.split(';')[0], 'X-Tenant-ID': 'alpha' },
  })
  assert.equal(deniedAudit.status, 200)
  const deniedRows = (await deniedAudit.json()).items.filter((row) => row.outcome === 'denied')
  assert.ok(deniedRows.length > 0)
  assert.ok(deniedRows.every((row) => typeof row.recordId === 'string' && row.recordId.trim()))
  const allowed = await fetch(`${f.base}/admin/roles`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Cookie: cookie.split(';')[0],
      'X-Tenant-ID': 'alpha',
      'X-CSRF-Token': body.csrfToken,
    },
    body: JSON.stringify({ name: 'With CSRF', code: 'withcsrf', permissions: ['home:read'] }),
  })
  assert.equal(allowed.status, 201)
  const listed = await fetch(`${f.base}/auth/sessions`, {
    headers: { Cookie: cookie.split(';')[0], 'X-Tenant-ID': 'alpha' },
  })
  assert.equal(listed.status, 200)
  const sessions = await listed.json()
  assert.equal(
    sessions.some((session) => session.id === body.sessionId && session.current === true),
    true
  )
})

test('session restore reuses a presented CSRF token so another tab can still write', async (t) => {
  const f = await fixture(t)
  const login = await fetch(`${f.base}/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ tenantId: 'alpha', email: 'admin@example.com', password: adminPassword }),
  })
  assert.equal(login.status, 200)
  const body = await login.json()
  const cookie = (login.headers.getSetCookie?.().join('; ') || login.headers.get('set-cookie') || '').split(';')[0]
  const restored = await fetch(`${f.base}/auth/session`, {
    headers: { Cookie: cookie, 'X-Tenant-ID': 'alpha', 'X-CSRF-Token': body.csrfToken },
  })
  assert.equal(restored.status, 200)
  assert.equal((await restored.json()).csrfToken, body.csrfToken)
  const allowed = await fetch(`${f.base}/admin/roles`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Cookie: cookie,
      'X-Tenant-ID': 'alpha',
      'X-CSRF-Token': body.csrfToken,
    },
    body: JSON.stringify({ name: 'Shared CSRF', code: 'sharedcsrf', permissions: ['home:read'] }),
  })
  assert.equal(allowed.status, 201)
  const rotated = await fetch(`${f.base}/auth/session`, {
    headers: { Cookie: cookie, 'X-Tenant-ID': 'alpha' },
  })
  assert.equal(rotated.status, 200)
  const nextToken = (await rotated.json()).csrfToken
  assert.equal(typeof nextToken, 'string')
  assert.notEqual(nextToken, body.csrfToken)
  const stale = await fetch(`${f.base}/admin/roles`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Cookie: cookie,
      'X-Tenant-ID': 'alpha',
      'X-CSRF-Token': body.csrfToken,
    },
    body: JSON.stringify({ name: 'Stale CSRF', code: 'stalecsrf', permissions: ['home:read'] }),
  })
  assert.equal(stale.status, 403)
})

test('requester can cancel a pending access request and expired requests cannot be approved', async (t) => {
  const f = await fixture(t)
  const operator = await f.createMember(['home:read', 'role:*', 'user:read', 'access:read', 'access:approve'])
  const role = await f.request('POST', '/admin/roles', operator.session.token, {
    name: 'Cancelable',
    code: 'cancelable',
    permissions: [],
  })
  assert.equal(role.status, 201)
  const change = { kind: 'role', targetId: role.body.id, change: { permissions: ['user:read'] } }
  const preview = await f.request('POST', '/admin/access-requests/preview', operator.session.token, change)
  const proposal = await f.request('POST', '/admin/access-requests', operator.session.token, {
    ...change,
    reason: 'Need a reviewer',
    fingerprint: preview.body.fingerprint,
  })
  assert.equal(proposal.status, 201)
  assert.equal(proposal.body.status, 'pending')
  assert.ok(proposal.body.expiresAt)
  const inbox = await f.request('GET', '/admin/notifications', f.admin.token)
  assert.equal(inbox.status, 200)
  assert.ok(inbox.body.items.some((item) => item.kind === 'access_pending' && item.resourceId === proposal.body.id))
  const cancelled = await f.request('POST', `/admin/access-requests/${proposal.body.id}/cancel`, operator.session.token)
  assert.equal(cancelled.status, 200)
  assert.equal(cancelled.body.status, 'cancelled')
  assert.equal(
    (
      await f.request('POST', `/admin/access-requests/${proposal.body.id}/decision`, f.admin.token, {
        decision: 'approve',
        reason: 'Too late',
      })
    ).status,
    409
  )
  const again = await f.request('POST', '/admin/access-requests', operator.session.token, {
    ...change,
    reason: 'Need a reviewer again',
    fingerprint: preview.body.fingerprint,
  })
  assert.equal(again.status, 201)
  f.advance(72 * 60 * 60 * 1000 + 1)
  const operatorSession = await f.login('alpha', 'reader@example.com')
  const adminSession = await f.login()
  const listed = await f.request('GET', '/admin/access-requests?status=expired', operatorSession.token)
  assert.equal(listed.status, 200)
  assert.ok(listed.body.items.some((item) => item.id === again.body.id && item.status === 'expired'))
  assert.equal(
    (
      await f.request('POST', `/admin/access-requests/${again.body.id}/decision`, adminSession.token, {
        decision: 'approve',
        reason: 'Expired',
      })
    ).status,
    409
  )
})

async function createNamedMember(f, code, email, permissions, scopes) {
  const governance = await f.request('GET', '/admin/access-governance', f.admin.token)
  assert.equal(governance.status, 200)
  const gated = governance.body.requiresApproval === true
  const role = await f.request('POST', '/admin/roles', f.admin.token, {
    name: code,
    code,
    permissions: gated ? [] : permissions,
    ...(!gated && scopes ? { scopes } : {}),
  })
  assert.equal(role.status, 201)
  const member = await f.request('POST', '/admin/users', f.admin.token, {
    name: code,
    email,
    role: code,
    status: 'active',
    password: adminPassword,
  })
  assert.equal(member.status, 201)
  let granted = role.body
  if (gated && (permissions.length > 0 || scopes)) {
    const change = {
      kind: 'role',
      targetId: role.body.id,
      change: { permissions, scopes: scopes ?? {} },
    }
    const preview = await f.request('POST', '/admin/access-requests/preview', f.admin.token, change)
    assert.equal(preview.status, 200)
    const proposal = await f.request('POST', '/admin/access-requests', f.admin.token, {
      ...change,
      reason: `Grant ${code}`,
      fingerprint: preview.body.fingerprint,
    })
    assert.equal(proposal.status, 201)
    const roles = await f.request('GET', '/admin/roles?page=1&pageSize=200', f.admin.token)
    const users = await f.request('GET', '/admin/users?page=1&pageSize=200', f.admin.token)
    const reviewerCodes = new Set(
      roles.body.items
        .filter((item) =>
          item.permissions.some(
            (permission) => permission === '*:*' || permission === 'access:*' || permission === 'access:approve'
          )
        )
        .map((item) => item.code)
    )
    const reviewer = users.body.items.find(
      (item) => item.email !== 'admin@example.com' && item.status === 'active' && reviewerCodes.has(item.role)
    )
    assert.ok(reviewer)
    const reviewerSession = await f.login('alpha', reviewer.email)
    const decided = await f.request(
      'POST',
      `/admin/access-requests/${proposal.body.id}/decision`,
      reviewerSession.token,
      { decision: 'approve', reason: `Approved ${code}` }
    )
    assert.equal(decided.status, 200)
    granted = (await f.request('GET', `/admin/roles/${role.body.id}`, f.admin.token)).body
  }
  return { user: member.body, role: granted, session: await f.login('alpha', email) }
}

test('opportunity stage changes can go through independent approval', async (t) => {
  const f = await fixture(t)
  const reviewer = await createNamedMember(f, 'opp_reviewer', 'opp-reviewer@example.com', [
    'home:read',
    'access:read',
    'access:approve',
    'crm:read',
  ])
  const customer = await f.request('POST', '/admin/crm/customers', f.admin.token, {
    company: 'Northwind',
    contact: 'Ada',
    email: 'ada@example.test',
  })
  assert.equal(customer.status, 201)
  const deal = await f.request('POST', '/admin/crm/opportunities', f.admin.token, {
    customerId: customer.body.id,
    title: 'Renewal',
    amount: '120.00',
    expectedCloseOn: '2028-02-29',
  })
  assert.equal(deal.status, 201)
  const change = {
    kind: 'opportunity',
    targetId: deal.body.id,
    change: { expectedStage: 'discovery', stage: 'proposal' },
  }
  const preview = await f.request('POST', '/admin/access-requests/preview', f.admin.token, change)
  assert.equal(preview.status, 200)
  assert.equal(preview.body.kind, 'opportunity')
  const proposal = await f.request('POST', '/admin/access-requests', f.admin.token, {
    ...change,
    reason: 'Need a second reviewer for the stage change',
    fingerprint: preview.body.fingerprint,
  })
  assert.equal(proposal.status, 201)
  assert.equal(proposal.body.status, 'pending')
  assert.equal(proposal.body.workflow.mode, 'single')
  const approved = await f.request(
    'POST',
    `/admin/access-requests/${proposal.body.id}/decision`,
    reviewer.session.token,
    { decision: 'approve', reason: 'Stage looks correct' }
  )
  assert.equal(approved.status, 200)
  assert.equal(approved.body.status, 'approved')
  const updated = await f.request('GET', `/admin/crm/opportunities/${deal.body.id}`, f.admin.token)
  assert.equal(updated.body.stage, 'proposal')
})

test('n-of-m and serial workflows stay pending until quorum or steps complete', async (t) => {
  const f = await fixture(t)
  const first = await createNamedMember(f, 'reviewer_one', 'reviewer-one@example.com', [
    'home:read',
    'access:read',
    'access:approve',
  ])
  const second = await createNamedMember(f, 'reviewer_two', 'reviewer-two@example.com', [
    'home:read',
    'access:read',
    'access:approve',
  ])
  const operator = await createNamedMember(f, 'operator', 'operator@example.com', [
    'home:read',
    'role:*',
    'user:read',
    'access:read',
  ])
  const role = await f.request('POST', '/admin/roles', f.admin.token, {
    name: 'Scoped',
    code: 'scoped',
    permissions: [],
  })
  assert.equal(role.status, 201)
  const change = {
    kind: 'role',
    targetId: role.body.id,
    change: { permissions: ['home:read'], scopes: {} },
  }
  const preview = await f.request('POST', '/admin/access-requests/preview', operator.session.token, change)
  assert.equal(preview.status, 200)
  const quorum = await f.request('POST', '/admin/access-requests', operator.session.token, {
    ...change,
    reason: 'Need two reviewers',
    fingerprint: preview.body.fingerprint,
    workflow: { mode: 'n_of_m', required: 2 },
    approverIds: [first.user.id, second.user.id],
  })
  assert.equal(quorum.status, 201)
  const partial = await f.request('POST', `/admin/access-requests/${quorum.body.id}/decision`, first.session.token, {
    decision: 'approve',
    reason: 'First approval',
  })
  assert.equal(partial.status, 200)
  assert.equal(partial.body.status, 'pending')
  assert.equal(partial.body.workflow.approvals.length, 1)
  const complete = await f.request('POST', `/admin/access-requests/${quorum.body.id}/decision`, second.session.token, {
    decision: 'approve',
    reason: 'Second approval',
  })
  assert.equal(complete.status, 200)
  assert.equal(complete.body.status, 'approved')

  const serialRole = await f.request('POST', '/admin/roles', f.admin.token, {
    name: 'Serial',
    code: 'serial_role',
    permissions: [],
  })
  const serialChange = {
    kind: 'role',
    targetId: serialRole.body.id,
    change: { permissions: ['home:read'], scopes: {} },
  }
  const serialPreview = await f.request('POST', '/admin/access-requests/preview', operator.session.token, serialChange)
  const serial = await f.request('POST', '/admin/access-requests', operator.session.token, {
    ...serialChange,
    reason: 'Need serial review',
    fingerprint: serialPreview.body.fingerprint,
    workflow: { mode: 'serial', steps: 2 },
    approverIds: [first.user.id, second.user.id],
  })
  assert.equal(serial.status, 201)
  const step = await f.request('POST', `/admin/access-requests/${serial.body.id}/decision`, first.session.token, {
    decision: 'approve',
    reason: 'Step one',
  })
  assert.equal(step.body.status, 'pending')
  assert.equal(step.body.workflow.step, 1)
  const finished = await f.request('POST', `/admin/access-requests/${serial.body.id}/decision`, second.session.token, {
    decision: 'approve',
    reason: 'Step two',
  })
  assert.equal(finished.body.status, 'approved')
})

test('access requests accept comments, attachment metadata and reviewer transfer', async (t) => {
  const f = await fixture(t)
  const operator = await createNamedMember(f, 'commenter', 'commenter@example.com', [
    'home:read',
    'role:*',
    'user:read',
    'access:read',
    'access:approve',
  ])
  const reviewer = await createNamedMember(f, 'delegate', 'delegate@example.com', [
    'home:read',
    'access:read',
    'access:approve',
  ])
  const role = await f.request('POST', '/admin/roles', f.admin.token, {
    name: 'Commented',
    code: 'commented',
    permissions: [],
  })
  const change = {
    kind: 'role',
    targetId: role.body.id,
    change: { permissions: ['home:read'], scopes: {} },
  }
  const preview = await f.request('POST', '/admin/access-requests/preview', operator.session.token, change)
  const proposal = await f.request('POST', '/admin/access-requests', operator.session.token, {
    ...change,
    reason: 'Please review with notes',
    fingerprint: preview.body.fingerprint,
  })
  const commented = await f.request(
    'POST',
    `/admin/access-requests/${proposal.body.id}/comments`,
    operator.session.token,
    { body: 'Adding context for the reviewer' }
  )
  assert.equal(commented.status, 201)
  assert.equal(commented.body.comments.length, 1)
  const attached = await f.request(
    'POST',
    `/admin/access-requests/${proposal.body.id}/attachments`,
    operator.session.token,
    { name: 'brief.pdf', contentType: 'application/pdf', sizeBytes: 2048 }
  )
  assert.equal(attached.status, 201)
  assert.equal(attached.body.attachments[0].name, 'brief.pdf')
  const transferred = await f.request('POST', `/admin/access-requests/${proposal.body.id}/transfer`, f.admin.token, {
    delegatedTo: reviewer.user.id,
  })
  assert.equal(transferred.status, 200)
  assert.equal(transferred.body.workflow.delegatedTo, reviewer.user.id)
  const detail = await f.request('GET', `/admin/access-requests/${proposal.body.id}`, reviewer.session.token)
  assert.equal(detail.status, 200)
  assert.equal(detail.body.comments.length, 1)
  assert.equal(detail.body.attachments.length, 1)
})

test('CRM deny, owner scope and email redaction follow role scopes', async (t) => {
  const f = await fixture(t)
  const owner = await createNamedMember(f, 'crm_owner', 'crm-owner@example.com', [
    'home:read',
    'crm:read',
    'crm:create',
  ])
  const other = await createNamedMember(f, 'crm_other', 'crm-other@example.com', [
    'home:read',
    'crm:read',
    'crm:create',
  ])
  const denied = await createNamedMember(f, 'crm_denied', 'crm-denied@example.com', ['home:read', 'crm:read'], {
    customer: { mode: 'deny', ids: [] },
  })
  const scoped = await createNamedMember(f, 'crm_self', 'crm-self@example.com', ['home:read', 'crm:read'], {
    customer: { mode: 'global', ids: [], owner: 'self' },
  })
  const redacted = await createNamedMember(f, 'crm_hidden', 'crm-hidden@example.com', [
    'home:read',
    'crm:read',
    'deny:crm:email',
  ])
  const own = await f.request('POST', '/admin/crm/customers', owner.session.token, {
    company: 'Owned Co',
    contact: 'Owner',
    email: 'owner@example.test',
  })
  assert.equal(own.status, 201)
  const foreign = await f.request('POST', '/admin/crm/customers', other.session.token, {
    company: 'Other Co',
    contact: 'Other',
    email: 'other@example.test',
  })
  assert.equal(foreign.status, 201)
  assert.equal((await f.request('GET', '/admin/crm/customers', denied.session.token)).status, 403)
  const visible = await f.request('GET', '/admin/crm/customers', scoped.session.token)
  assert.equal(visible.status, 200)
  assert.equal(visible.body.total, 0)
  const team = await f.request('GET', '/admin/crm/customers', owner.session.token)
  assert.equal(team.body.total, 2)
  assert.equal(team.body.items.find((item) => item.id === own.body.id).email, 'owner@example.test')
  const hidden = await f.request('GET', `/admin/crm/customers/${own.body.id}`, redacted.session.token)
  assert.equal(hidden.status, 200)
  assert.equal(hidden.body.email, '')
})

test('2027 invitation, password change, audit chain, and customer contacts', async (t) => {
  const f = await fixture(t)
  const customer = await f.request('POST', '/admin/crm/customers', f.admin.token, {
    company: 'Northwind',
    contact: 'Ada',
    email: 'ada@example.test',
    phone: '13800000000',
  })
  assert.equal(customer.status, 201)
  const contacts = await f.request('GET', `/admin/crm/customers/${customer.body.id}/contacts`, f.admin.token)
  assert.equal(contacts.status, 200)
  assert.equal(contacts.body.length, 1)
  assert.equal(contacts.body[0].primaryContact, true)
  const extra = await f.request('POST', `/admin/crm/customers/${customer.body.id}/contacts`, f.admin.token, {
    name: 'Grace',
    email: 'grace@example.test',
    phone: '13900000000',
    title: 'Buyer',
  })
  assert.equal(extra.status, 201)
  const listed = await f.request('GET', `/admin/crm/customers/${customer.body.id}/contacts`, f.admin.token)
  assert.equal(listed.body.length, 2)
  const hidden = await f.createMember(['home:read', 'crm:read', 'deny:crm:phone'])
  const redacted = await f.request('GET', `/admin/crm/customers/${customer.body.id}`, hidden.session.token)
  assert.equal(redacted.status, 200)
  assert.equal(redacted.body.phone, '')
  const invited = await f.request('POST', '/admin/invitations', f.admin.token, {
    email: 'invitee@example.com',
    name: 'Invitee',
    role: 'tenant-admin',
  })
  assert.equal(invited.status, 201)
  assert.equal(typeof invited.body.token, 'string')
  const preview = await f.request(
    'GET',
    `/auth/invitations/preview?tenantId=alpha&token=${encodeURIComponent(invited.body.token)}`
  )
  assert.equal(preview.status, 200)
  assert.equal(preview.body.email, 'invitee@example.com')
  const accepted = await f.request('POST', '/auth/invitations/accept', undefined, {
    tenantId: 'alpha',
    token: invited.body.token,
    password: 'Invitee-password-42',
  })
  assert.equal(accepted.status, 201)
  const invitee = await f.login('alpha', 'invitee@example.com', 'Invitee-password-42')
  const changed = await f.request('POST', '/auth/password', invitee.token, {
    currentPassword: 'Invitee-password-42',
    nextPassword: 'Invitee-password-84',
  })
  assert.equal(changed.status, 200)
  assert.equal(changed.body.changed, true)
  const relogin = await f.login('alpha', 'invitee@example.com', 'Invitee-password-84')
  assert.equal(typeof relogin.token, 'string')
  const integrity = await f.request('GET', '/admin/audit/integrity', f.admin.token)
  assert.equal(integrity.status, 200)
  assert.equal(integrity.body.ok, true)
  assert.ok(integrity.body.checked >= 1)
  const partner = await f.request('POST', '/admin/crm/customers', f.admin.token, {
    company: 'Partner Co',
    contact: 'Pat',
    email: 'pat@example.test',
  })
  assert.equal(partner.status, 201)
  const related = await f.request('POST', `/admin/crm/customers/${customer.body.id}/relations`, f.admin.token, {
    relatedCustomerId: partner.body.id,
    kind: 'partner',
  })
  assert.equal(related.status, 201)
  const merged = await f.request('POST', '/admin/crm/customers/merge', f.admin.token, {
    sourceId: customer.body.id,
    targetId: partner.body.id,
  })
  assert.equal(merged.status, 200)
  assert.equal(merged.body.sourceId, customer.body.id)
  assert.equal(merged.body.targetId, partner.body.id)
  const kept = await f.request('GET', `/admin/crm/customers/${partner.body.id}/relations`, f.admin.token)
  assert.equal(kept.status, 200)
  assert.equal(kept.body.length, 0)
  const moved = await f.request('GET', `/admin/crm/customers/${partner.body.id}/contacts`, f.admin.token)
  assert.equal(moved.status, 200)
  assert.equal(moved.body.length, 3)
})

test('department hierarchy, members, and cycle rejection', async (t) => {
  const f = await fixture(t)
  const parent = await f.request('POST', '/admin/departments', f.admin.token, { name: 'Sales' })
  assert.equal(parent.status, 201)
  assert.equal(parent.body.parentId, null)
  const child = await f.request('POST', '/admin/departments', f.admin.token, {
    name: 'East',
    parentId: parent.body.id,
  })
  assert.equal(child.status, 201)
  assert.equal(child.body.parentId, parent.body.id)
  const cycle = await f.request('PATCH', `/admin/departments/${parent.body.id}`, f.admin.token, {
    parentId: child.body.id,
  })
  assert.equal(cycle.status, 400)
  assert.equal(cycle.body.error, 'invalid_department_parent')
  const selfParent = await f.request('PATCH', `/admin/departments/${child.body.id}`, f.admin.token, {
    parentId: child.body.id,
  })
  assert.equal(selfParent.status, 400)
  const member = await f.createMember(['home:read', 'user:read'])
  const assigned = await f.request('PATCH', `/admin/users/${member.user.id}/department`, f.admin.token, {
    departmentId: child.body.id,
  })
  assert.equal(assigned.status, 200)
  const listed = await f.request('GET', '/admin/departments', f.admin.token)
  assert.equal(listed.status, 200)
  const east = listed.body.find((row) => row.id === child.body.id)
  assert.equal(east.memberCount, 1)
  const members = await f.request('GET', `/admin/departments/${child.body.id}/members`, f.admin.token)
  assert.equal(members.status, 200)
  assert.equal(members.body[0].id, member.user.id)
  const blocked = await f.request('DELETE', `/admin/departments/${child.body.id}`, f.admin.token)
  assert.equal(blocked.status, 409)
  assert.equal(blocked.body.error, 'department_has_members')
  const parentBlocked = await f.request('DELETE', `/admin/departments/${parent.body.id}`, f.admin.token)
  assert.equal(parentBlocked.status, 409)
  assert.equal(parentBlocked.body.error, 'department_has_children')
  const cleared = await f.request('PATCH', `/admin/users/${member.user.id}/department`, f.admin.token, {
    departmentId: null,
  })
  assert.equal(cleared.status, 200)
  const unassigned = await f.request('GET', '/admin/departments/none/members', f.admin.token)
  assert.equal(unassigned.status, 200)
  assert.ok(unassigned.body.some((row) => row.id === member.user.id))
  const removedChild = await f.request('DELETE', `/admin/departments/${child.body.id}`, f.admin.token)
  assert.equal(removedChild.status, 200)
  const removedParent = await f.request('DELETE', `/admin/departments/${parent.body.id}`, f.admin.token)
  assert.equal(removedParent.status, 200)
})

test('2027 transfer approval and default-off SCIM directory sync', async (t) => {
  const f = await fixture(t)
  const immediate = await f.request('GET', '/admin/crm/customers/export', f.admin.token)
  assert.equal(immediate.status, 200)
  assert.equal(Array.isArray(immediate.body.items), true)
  const invited = await f.request('POST', '/admin/invitations', f.admin.token, {
    email: 'reviewer@example.com',
    name: 'Reviewer',
    role: 'tenant-admin',
  })
  assert.equal(invited.status, 201)
  const accepted = await f.request('POST', '/auth/invitations/accept', undefined, {
    tenantId: 'alpha',
    token: invited.body.token,
    password: 'Reviewer-password-42',
  })
  assert.equal(accepted.status, 201)
  const reviewer = await f.login('alpha', 'reviewer@example.com', 'Reviewer-password-42')
  const pendingExport = await f.request('GET', '/admin/crm/customers/export', f.admin.token)
  assert.equal(pendingExport.status, 200)
  assert.equal(pendingExport.body.pending, true)
  const selfReview = await f.request('POST', `/admin/crm/transfers/${pendingExport.body.id}/decision`, f.admin.token, {
    decision: 'approved',
    reason: 'self',
  })
  assert.equal(selfReview.status, 403)
  const approved = await f.request('POST', `/admin/crm/transfers/${pendingExport.body.id}/decision`, reviewer.token, {
    decision: 'approved',
    reason: 'needed for audit',
  })
  assert.equal(approved.status, 200)
  const downloaded = await f.request('GET', '/admin/crm/customers/export', f.admin.token)
  assert.equal(downloaded.status, 200)
  assert.equal(Array.isArray(downloaded.body.items), true)
  const pendingImport = await f.request('POST', '/admin/crm/customers/import', f.admin.token, {
    rows: [{ company: 'Imported Co', contact: 'Lin', email: 'lin@example.test' }],
  })
  assert.equal(pendingImport.status, 202)
  assert.equal(pendingImport.body.pending, true)
  const importApproved = await f.request(
    'POST',
    `/admin/crm/transfers/${pendingImport.body.id}/decision`,
    reviewer.token,
    { decision: 'approved', reason: 'clean rows' }
  )
  assert.equal(importApproved.status, 200)
  const customers = await f.request('GET', '/admin/crm/customers?search=Imported', f.admin.token)
  assert.equal(customers.status, 200)
  assert.equal(customers.body.total, 1)
  const disabled = await f.request('GET', '/scim/v2/Users')
  assert.equal(disabled.status, 401)
  const issued = await f.request('POST', '/admin/scim', f.admin.token, {})
  assert.equal(issued.status, 201)
  assert.equal(typeof issued.body.token, 'string')
  const created = await f.request('POST', '/scim/v2/Users', issued.body.token, {
    userName: 'scim.user@example.com',
    displayName: 'SCIM User',
  })
  assert.equal(created.status, 201)
  assert.equal(created.body.userName, 'scim.user@example.com')
  const listed = await f.request('GET', '/scim/v2/Users', issued.body.token)
  assert.equal(listed.status, 200)
  assert.ok(listed.body.Resources.some((row) => row.userName === 'scim.user@example.com'))
  const group = await f.request('POST', '/scim/v2/Groups', issued.body.token, { displayName: 'Field team' })
  assert.equal(group.status, 201)
  const patched = await f.request('PATCH', `/scim/v2/Groups/${group.body.id}`, issued.body.token, {
    members: [{ value: created.body.id }],
  })
  assert.equal(patched.status, 200)
  assert.equal(patched.body.members[0].value, created.body.id)
  const revoked = await f.request('DELETE', '/admin/scim', f.admin.token)
  assert.equal(revoked.status, 200)
  const afterRevoke = await f.request('GET', '/scim/v2/Users', issued.body.token)
  assert.equal(afterRevoke.status, 401)
})

test('production configuration refuses volatile/serverless storage and validates session TTL', () => {
  assert.throws(() => openEnterpriseService({ NODE_ENV: 'production' }), /persistent volume/)
  assert.throws(
    () => openEnterpriseService({ NODE_ENV: 'production', ENTERPRISE_DB_PATH: ':memory:' }),
    /persistent volume/
  )
  assert.throws(() => openEnterpriseService({ VERCEL: '1', ENTERPRISE_DB_PATH: ':memory:' }), /persistent host/)
  assert.throws(
    () => openEnterpriseService({ ENTERPRISE_DB_PATH: ':memory:', ENTERPRISE_SESSION_TTL_MS: 'NaN' }),
    /Session TTL/
  )
})
