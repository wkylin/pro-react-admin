import assert from 'node:assert/strict'
import { test } from 'node:test'
import { PGlite } from '@electric-sql/pglite'
import { EnterpriseStore } from './store.mts'
import { EnterpriseService } from './service.mts'
import { PostgresEnterpriseStore } from './postgres-store.mts'
import { PostgresEnterpriseService } from './postgres-service.mts'
import { migratePostgresEnterpriseDatabase } from './postgres-schema.mts'
import { createScimUserSync } from './directory-ops-sync.mts'
import { createScimUser } from './directory-ops.mts'

async function checkRoleSelection(store, service) {
  await service.bootstrap({
    tenantId: 'scim-test',
    tenantName: 'SCIM test',
    name: 'Administrator',
    email: 'admin@scim.test',
    password: 'Integration-password-42',
  })
  await store.run(
    'INSERT INTO roles (id,tenant_id,name,code,permissions) VALUES (?,?,?,?,?)',
    'privileged-scim-role',
    'scim-test',
    'Privileged role',
    'scim-provisioned',
    '["*:*"]'
  )
  const before = await store.one('SELECT COUNT(*) AS count FROM principals')
  await assert.rejects(
    async () => service.createScimUser('scim-test', { userName: 'blocked@scim.test' }),
    (error) => error.status === 409 && error.code === 'scim_role_conflict'
  )
  assert.equal((await store.one('SELECT COUNT(*) AS count FROM principals')).count, before.count)
  assert.equal(await store.one('SELECT id FROM users WHERE email=?', 'blocked@scim.test'), undefined)
  assert.equal(
    (await store.one('SELECT permissions FROM roles WHERE id=?', 'privileged-scim-role')).permissions,
    '["*:*"]'
  )

  await store.run('DELETE FROM roles WHERE id=?', 'privileged-scim-role')
  const created = await Promise.all(
    ['first@scim.test', 'second@scim.test'].map((userName) => service.createScimUser('scim-test', { userName }))
  )
  for (const user of created) {
    const row = await store.one(
      `SELECT r.code,r.permissions,u.password_hash FROM users u
       JOIN roles r ON r.tenant_id=u.tenant_id AND r.code=u.role WHERE u.id=?`,
      user.id
    )
    assert.equal(row.code, 'scim-provisioned')
    assert.equal(row.permissions, '[]')
    assert.equal(row.password_hash, null)
  }
  assert.equal(
    (
      await store.one(
        'SELECT COUNT(*) AS count FROM roles WHERE tenant_id=? AND code=?',
        'scim-test',
        'scim-provisioned'
      )
    ).count,
    1
  )
}

test('SQLite SCIM refuses privileged default role and reuses the empty role', async (t) => {
  const store = new EnterpriseStore(':memory:')
  t.after(() => store.close())
  await checkRoleSelection(store, new EnterpriseService(store))
})

test('PostgreSQL SCIM refuses privileged default role and reuses the empty role', async (t) => {
  const db = new PGlite()
  let queue = Promise.resolve()
  const pool = {
    query: (sql, values) => db.query(sql, values),
    async connect() {
      const previous = queue
      let release
      queue = new Promise((resolve) => {
        release = resolve
      })
      await previous
      return { query: (sql, values) => db.query(sql, values), release }
    },
    end: () => db.close(),
  }
  const store = new PostgresEnterpriseStore('', pool)
  t.after(() => store.close())
  await migratePostgresEnterpriseDatabase(store)
  await checkRoleSelection(store, new PostgresEnterpriseService(store))
})

test('SCIM rechecks role permissions after a concurrent insert conflict', async () => {
  const makeStore = () => ({
    all: () => [],
    run: () => ({ changes: 0 }),
    one: (sql) => (sql.startsWith('SELECT permissions') ? { permissions: '["user:read"]' } : undefined),
  })
  assert.throws(
    () => createScimUserSync(makeStore(), 'tenant', { userName: 'race@scim.test' }, Date.now()),
    (error) => error.status === 409 && error.code === 'scim_role_conflict'
  )
  await assert.rejects(
    () => createScimUser(makeStore(), 'tenant', { userName: 'race@scim.test' }, Date.now()),
    (error) => error.status === 409 && error.code === 'scim_role_conflict'
  )
})
