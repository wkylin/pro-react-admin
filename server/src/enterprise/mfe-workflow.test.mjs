import { test } from 'node:test'
import assert from 'node:assert/strict'
import { PGlite } from '@electric-sql/pglite'
import express from 'express'
import { EnterpriseStore } from './store.mts'
import { EnterpriseService } from './service.mts'
import { PostgresEnterpriseStore } from './postgres-store.mts'
import { PostgresEnterpriseService } from './postgres-service.mts'
import { migratePostgresEnterpriseDatabase } from './postgres-schema.mts'
import { createEnterpriseRouter } from './router.cjs'
import { applyEnterpriseMigrations, getEnterpriseMigrationStatus } from './migrations.mts'

async function sqlite(t) {
  const store = new EnterpriseStore(':memory:')
  t.after(() => store.close())
  return { store, service: new EnterpriseService(store) }
}

async function postgres(t) {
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
  return { store, service: new PostgresEnterpriseService(store) }
}

for (const [name, setup] of [
  ['SQLite', sqlite],
  ['PostgreSQL', postgres],
]) {
  test(`${name}: requirements and tests are tenant-scoped, permission-checked and audited`, async (t) => {
    const { store, service } = await setup(t)
    const password = 'Workflow-Password-123!'
    const boot = async (tenantId) => {
      const email = `admin@${tenantId}.test`
      await service.bootstrap({ tenantId, tenantName: tenantId, name: 'Admin', email, password })
      return service.authenticate((await service.login({ tenantId, email, password })).token)
    }
    const first = await boot('workflow-one')
    const second = await boot('workflow-two')
    const requirement = await service.createMfeRequirement(first, {
      title: 'Mobile sign-in',
      description: 'Test the form',
      priority: 'high',
    })
    assert.equal(requirement.status, 'ready')
    assert.equal((await service.listMfeWorkflow(first, 'requirements')).length, 1)
    assert.deepEqual(await service.listMfeWorkflow(second, 'requirements'), [])
    await assert.rejects(async () => service.getMfeWorkflow(second, 'requirements', requirement.id), { status: 404 })
    await assert.rejects(
      async () => service.createMfeTestTask(second, { requirementId: requirement.id, title: 'Cross tenant' }),
      { status: 404 }
    )
    await assert.rejects(async () => service.updateMfeRequirement(first, requirement.id, { status: 'passed' }), {
      status: 400,
    })

    assert.equal((await service.updateMfeRequirement(first, requirement.id, { status: 'draft' })).status, 'draft')
    assert.equal((await service.updateMfeRequirement(first, requirement.id, { status: 'ready' })).status, 'ready')
    await assert.rejects(async () => service.updateMfeRequirement(second, requirement.id, { status: 'ready' }), {
      status: 404,
    })

    const firstTask = await service.createMfeTestTask(first, { requirementId: requirement.id, title: 'Check mobile' })
    const secondTask = await service.createMfeTestTask(first, { requirementId: requirement.id, title: 'Check desktop' })
    assert.equal((await service.getMfeWorkflow(first, 'requirements', requirement.id)).status, 'in_test')
    await assert.rejects(async () => service.updateMfeRequirement(first, requirement.id, { status: 'ready' }), {
      status: 409,
      code: 'requirement_has_tests',
    })
    await service.completeMfeTestTask(first, firstTask.id, { status: 'passed', notes: 'OK' })
    assert.equal((await service.getMfeWorkflow(first, 'requirements', requirement.id)).status, 'in_test')
    await service.completeMfeTestTask(first, secondTask.id, { status: 'failed', notes: 'Needs changes' })
    assert.equal((await service.getMfeWorkflow(first, 'requirements', requirement.id)).status, 'failed')
    const thirdTask = await service.createMfeTestTask(first, { requirementId: requirement.id, title: 'Retest' })
    assert.equal((await service.getMfeWorkflow(first, 'requirements', requirement.id)).status, 'failed')
    await assert.rejects(async () => service.updateMfeRequirement(first, requirement.id, { status: 'draft' }), {
      status: 409,
      code: 'requirement_has_tests',
    })
    await service.completeMfeTestTask(first, secondTask.id, { status: 'passed', notes: 'Fixed' })
    assert.equal((await service.getMfeWorkflow(first, 'requirements', requirement.id)).status, 'in_test')
    await service.completeMfeTestTask(first, thirdTask.id, { status: 'passed', notes: 'Retest passed' })
    assert.equal((await service.getMfeWorkflow(first, 'requirements', requirement.id)).status, 'passed')
    await assert.rejects(async () => service.updateMfeRequirement(first, requirement.id, { status: 'in_test' }), {
      status: 409,
      code: 'requirement_has_tests',
    })
    await assert.rejects(async () => service.getMfeWorkflow(second, 'test-tasks', firstTask.id), { status: 404 })

    await service.write(first, 'roles', 'create', undefined, {
      name: 'Read only',
      code: 'workflow-reader',
      permissions: ['mfe-requirement:read'],
    })
    await service.write(first, 'users', 'create', undefined, {
      name: 'Reader',
      email: 'reader@workflow-one.test',
      role: 'workflow-reader',
      status: 'active',
      password,
    })
    const reader = await service.authenticate(
      (await service.login({ tenantId: 'workflow-one', email: 'reader@workflow-one.test', password })).token
    )
    assert.equal((await service.listMfeWorkflow(reader, 'requirements')).length, 1)
    await assert.rejects(
      async () => service.createMfeRequirement(reader, { title: 'Denied', description: '', priority: 'low' }),
      { status: 403 }
    )
    await assert.rejects(async () => service.listMfeWorkflow(reader, 'test-tasks'), { status: 403 })
    const audit = await store.one(
      'SELECT COUNT(*) AS count FROM audit WHERE tenant_id=? AND resource=?',
      'workflow-one',
      'mfe_test_tasks'
    )
    assert.equal(Number(audit.count), 7)
  })
}

test('workflow HTTP routes require a session and use the same API contract', async (t) => {
  const { service } = await sqlite(t)
  await service.bootstrap({
    tenantId: 'http-workflow',
    tenantName: 'HTTP',
    name: 'Admin',
    email: 'admin@http-workflow.test',
    password: 'Workflow-Password-123!',
  })
  const { token } = await service.login({
    tenantId: 'http-workflow',
    email: 'admin@http-workflow.test',
    password: 'Workflow-Password-123!',
  })
  const app = express()
  app.use(express.json())
  app.use('/api', createEnterpriseRouter(service))
  const server = await new Promise((resolve) => {
    const listener = app.listen(0, '127.0.0.1', () => resolve(listener))
  })
  t.after(() => new Promise((resolve, reject) => server.close((error) => (error ? reject(error) : resolve()))))
  const url = `http://127.0.0.1:${server.address().port}/api/admin/mfe-workflow/requirements`
  assert.equal((await fetch(url)).status, 401)
  const response = await fetch(url, {
    method: 'POST',
    headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
    body: JSON.stringify({ title: 'HTTP requirement', description: '', priority: 'medium' }),
  })
  assert.equal(response.status, 201)
  const created = await response.json()
  const result = await fetch(url, { headers: { authorization: `Bearer ${token}` } })
  assert.equal(result.status, 200)
  assert.equal((await result.json())[0].id, created.id)
})

test('SQLite v14 upgrades to v15 without replacing existing tenant data', async (t) => {
  const { store, service } = await sqlite(t)
  await service.bootstrap({
    tenantId: 'legacy-workflow',
    tenantName: 'Existing tenant',
    name: 'Admin',
    email: 'admin@legacy.test',
    password: 'Workflow-Password-123!',
  })
  store.db.exec(`DROP TABLE mfe_test_tasks; DROP TABLE mfe_requirements;
    DELETE FROM schema_migrations WHERE version=15; PRAGMA user_version=14;`)
  assert.deepEqual(getEnterpriseMigrationStatus(store.db).pendingVersions, [15])
  assert.equal(applyEnterpriseMigrations(store.db).userVersion, 15)
  assert.equal(store.one('SELECT name FROM tenants WHERE id=?', 'legacy-workflow').name, 'Existing tenant')
  assert.ok(
    (
      await service.login({
        tenantId: 'legacy-workflow',
        email: 'admin@legacy.test',
        password: 'Workflow-Password-123!',
      })
    ).token
  )
})

test('PostgreSQL v11 requires migration before workflow access and can resume after migration', async (t) => {
  const { store, service } = await postgres(t)
  await service.bootstrap({
    tenantId: 'legacy-pg',
    tenantName: 'Existing PG tenant',
    name: 'Admin',
    email: 'admin@legacy-pg.test',
    password: 'Workflow-Password-123!',
  })
  await store.query('DROP TABLE mfe_test_tasks')
  await store.query('DROP TABLE mfe_requirements')
  await store.run('DELETE FROM enterprise_schema_migrations WHERE version=12')
  const older = new PostgresEnterpriseService(store, { schemaVersion: 11 })
  const login = await older.login({
    tenantId: 'legacy-pg',
    email: 'admin@legacy-pg.test',
    password: 'Workflow-Password-123!',
  })
  const actor = await older.authenticate(login.token)
  await assert.rejects(() => older.listMfeWorkflow(actor, 'requirements'), { code: 'schema_upgrade_required' })
  assert.equal((await migratePostgresEnterpriseDatabase(store)).version, 12)
  assert.deepEqual(await older.listMfeWorkflow(actor, 'requirements'), [])
})
