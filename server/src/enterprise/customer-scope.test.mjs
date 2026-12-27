import { test } from 'node:test'
import assert from 'node:assert/strict'
import { PGlite } from '@electric-sql/pglite'
import { EnterpriseStore } from './store.mts'
import { EnterpriseService } from './service.mts'
import { PostgresEnterpriseStore } from './postgres-store.mts'
import { PostgresEnterpriseService } from './postgres-service.mts'
import { migratePostgresEnterpriseDatabase } from './postgres-schema.mts'
import { exportCustomers, listContacts } from './control-ops.mts'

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
  await migratePostgresEnterpriseDatabase(store)
  t.after(() => store.close())
  return { store, service: new PostgresEnterpriseService(store) }
}

async function sqlite(t) {
  const store = new EnterpriseStore(':memory:')
  t.after(() => store.close())
  return { store, service: new EnterpriseService(store) }
}

for (const [name, setup] of [
  ['SQLite', sqlite],
  ['PostgreSQL', postgres],
]) {
  test(`${name}: customer scope protects relations, tasks, merge and approved exports`, async (t) => {
    const { store, service } = await setup(t)
    const tenantId = 'scope-test'
    const password = 'ScopeTesting12345!'
    await service.bootstrap({ tenantId, tenantName: 'Scope', name: 'Manager', email: 'manager@scope.test', password })
    const signIn = async (email) => service.authenticate((await service.login({ tenantId, email, password })).token)
    const manager = await signIn('manager@scope.test')
    await service.write(manager, 'roles', 'create', undefined, {
      name: 'Seller',
      code: 'seller',
      permissions: ['crm:read', 'crm:create', 'crm:update', 'crm:export'],
      scopes: { customer: { mode: 'global', ids: [], owner: 'self' } },
    })
    await service.write(manager, 'users', 'create', undefined, {
      name: 'Seller',
      email: 'seller@scope.test',
      role: 'seller',
      status: 'active',
      password,
    })
    const seller = await signIn('seller@scope.test')
    const customer = (actor, company) =>
      service.writeCrm(actor, 'customers', undefined, {
        company,
        contact: 'Person',
        email: `${company.toLowerCase()}@scope.test`,
      })
    const own = await customer(seller, 'Own')
    const own2 = await customer(seller, 'OwnTwo')
    const foreign = await customer(manager, 'Foreign')
    await service.createRelation(manager, own.id, { relatedCustomerId: foreign.id, kind: 'partner' })
    const foreignTask = await service.createTask(manager, foreign.id, { title: 'Private' })

    for (const operation of [
      () => service.listContacts(seller, foreign.id),
      () => service.createContact(seller, foreign.id, { name: 'X', email: 'x@scope.test' }),
      () => service.listTasks(seller, foreign.id),
      () => service.createTask(seller, foreign.id, { title: 'X' }),
      () => service.completeTask(seller, foreignTask.id),
      () => service.listRelations(seller, foreign.id),
      () => service.createRelation(seller, own.id, { relatedCustomerId: foreign.id, kind: 'partner' }),
      () => service.createRelation(seller, foreign.id, { relatedCustomerId: own.id, kind: 'partner' }),
      () => service.mergeCustomers(seller, { sourceId: own.id, targetId: foreign.id }),
      () => service.mergeCustomers(seller, { sourceId: foreign.id, targetId: own.id }),
    ])
      await assert.rejects(async () => operation(), { status: 404 })

    assert.deepEqual(await service.listRelations(seller, own.id), [])
    assert.ok((await service.listContacts(seller, own.id)).length)
    assert.deepEqual(
      (await exportCustomers(store, seller)).items.map((item) => item.id).sort(),
      [own.id, own2.id].sort()
    )
    // The actual read must reapply the predicate if ownership changes after the preliminary check.
    const racingStore = {
      async one(...args) {
        const result = await store.one(...args)
        await store.run(
          'UPDATE crm_customers SET owner_id=? WHERE tenant_id=? AND id=?',
          manager.user.id,
          tenantId,
          own.id
        )
        return result
      },
      all: (...args) => store.all(...args),
    }
    assert.deepEqual(await listContacts(racingStore, seller, own.id), [])
    await store.run('UPDATE crm_customers SET owner_id=? WHERE tenant_id=? AND id=?', seller.user.id, tenantId, own.id)
    const ownTask = await service.createTask(seller, own.id, { title: 'Own task' })
    assert.equal((await service.completeTask(seller, ownTask.id)).status, 'done')
    await service.createRelation(seller, own.id, { relatedCustomerId: own2.id, kind: 'partner' })
    assert.equal((await service.listRelations(seller, own.id)).length, 1)
    // Merging an accessible source must not rewrite relations to an inaccessible customer.
    await assert.rejects(async () => service.mergeCustomers(seller, { sourceId: own.id, targetId: own2.id }), {
      status: 404,
    })
    assert.equal((await service.getCrm(manager, 'customers', own.id)).id, own.id)
    assert.equal((await service.listRelations(manager, own.id)).length, 2)

    const opportunity = await service.writeCrm(manager, 'opportunities', undefined, {
      customerId: own2.id,
      title: 'Hidden deal',
      amount: '100',
      expectedCloseOn: '2028-01-01',
    })
    await store.run(
      'UPDATE role_scopes SET scopes=? WHERE tenant_id=? AND role_code=?',
      JSON.stringify({ customer: { mode: 'global', ids: [], owner: 'self' }, opportunity: { mode: 'deny', ids: [] } }),
      tenantId,
      'seller'
    )
    await assert.rejects(async () => service.mergeCustomers(seller, { sourceId: own2.id, targetId: own.id }), {
      status: 403,
    })
    assert.equal((await service.getCrm(manager, 'opportunities', opportunity.id)).customerId, own2.id)

    const department = await service.createDepartment(manager, { name: 'Team' })
    await store.run(
      'UPDATE users SET department_id=? WHERE tenant_id=? AND id IN (?,?)',
      department.id,
      tenantId,
      manager.user.id,
      seller.user.id
    )
    await store.run(
      'UPDATE role_scopes SET scopes=? WHERE tenant_id=? AND role_code=?',
      JSON.stringify({ customer: { mode: 'global', ids: [], owner: 'department' } }),
      tenantId,
      'seller'
    )
    assert.ok((await service.listContacts(seller, foreign.id)).length)
    assert.equal((await service.listRelations(seller, own.id)).length, 2)
    await store.run('UPDATE users SET department_id=NULL WHERE tenant_id=? AND id=?', tenantId, manager.user.id)
    await assert.rejects(async () => service.listContacts(seller, foreign.id), { status: 404 })
    assert.equal((await service.listRelations(seller, own.id)).length, 1)

    const request = await service.exportCustomers(seller)
    assert.equal(request.pending, true)
    await service.decideTransferRequest(manager, request.id, { decision: 'approved', reason: 'Allowed' })
    // Approval does not freeze the old scope: changes before consumption must take effect.
    await store.run(
      'UPDATE role_scopes SET scopes=? WHERE tenant_id=? AND role_code=?',
      JSON.stringify({ customer: { mode: 'restricted', ids: [own2.id] } }),
      tenantId,
      'seller'
    )
    const exported = await service.exportCustomers(seller, request.id)
    assert.deepEqual(
      exported.items.map((item) => item.id),
      [own2.id]
    )
    await assert.rejects(async () => service.listContacts(seller, own.id), { status: 404 })
    assert.ok((await service.listContacts(seller, own2.id)).length)
    await store.run(
      'UPDATE role_scopes SET scopes=? WHERE tenant_id=? AND role_code=?',
      JSON.stringify({ customer: { mode: 'deny', ids: [] } }),
      tenantId,
      'seller'
    )
    await assert.rejects(async () => service.listContacts(seller, own2.id), { status: 403 })
    const beforeDenied = await store.one(
      'SELECT COUNT(*) AS count FROM crm_transfer_requests WHERE tenant_id=?',
      tenantId
    )
    await assert.rejects(async () => service.exportCustomers(seller), { status: 403 })
    const afterDenied = await store.one(
      'SELECT COUNT(*) AS count FROM crm_transfer_requests WHERE tenant_id=?',
      tenantId
    )
    assert.equal(Number(afterDenied.count), Number(beforeDenied.count))
    // The sole approver exports immediately, but still uses its current scope.
    await store.run(
      `INSERT INTO role_scopes (tenant_id,role_code,scopes) VALUES (?,?,?)
       ON CONFLICT (tenant_id,role_code) DO UPDATE SET scopes=excluded.scopes`,
      tenantId,
      'tenant-admin',
      JSON.stringify({ customer: { mode: 'restricted', ids: [own.id] } })
    )
    assert.deepEqual(
      (await service.exportCustomers(manager)).items.map((item) => item.id),
      [own.id]
    )
  })
}
