import assert from 'node:assert/strict'

// Exercise the same approval contract against both storage implementations.
export async function verifyApprovalContract(t, service) {
  const tenantId = 'approval-contract'
  const credentials = { tenantId, email: 'admin@contract.test', password: 'ContractTesting42!' }
  await service.bootstrap({ ...credentials, tenantName: 'Approval test', name: 'Applicant' })
  const actor = await service.authenticate((await service.login(credentials)).token)
  const create = (resource, body) => service.write(actor, resource, 'create', undefined, body)
  const scopes = { user: { mode: 'restricted', ids: [actor.user.id] } }
  const role = await create('roles', { name: 'Reader', code: 'reader', permissions: [], scopes })
  await create('roles', { name: 'Reviewer', code: 'reviewer', permissions: ['access:*'] })
  for (const [index, code] of ['reader', 'reader', 'reader', 'reviewer', 'reviewer'].entries()) {
    await create('users', {
      name: 'Member ' + index,
      email: 'member' + index + '@contract.test',
      role: code,
      status: index === 4 ? 'disabled' : 'active',
      password: credentials.password,
    })
  }
  const reviewer = await service.authenticate(
    (await service.login({ ...credentials, email: 'member3@contract.test' })).token
  )

  await t.test('reviewer count and role page have fixed query budgets', async (subtest) => {
    const one = subtest.mock.method(service.store, 'one')
    const all = subtest.mock.method(service.store, 'all')
    const queries = () => one.mock.callCount() + all.mock.callCount()
    assert.deepEqual(await service.governance(actor), { requiresApproval: true, independentReviewers: 1 })
    assert.equal(queries(), 1)
    const page = await service.list(actor, 'roles', { sort: 'code', pageSize: 200 })
    assert.equal(page.total, 3)
    assert.deepEqual(
      page.items.find((item) => item.id === role.id),
      role
    )
    assert.equal(queries(), 3)
  })

  await t.test('pending retries preserve the original request and audit, rejection allows a new one', async () => {
    const change = { kind: 'role', targetId: role.id, change: { permissions: ['user:read'] } }
    const { fingerprint } = await service.previewAccess(actor, change)
    const proposal = { ...change, fingerprint, reason: 'Read user list' }
    const first = await service.proposeAccess(actor, proposal)
    const retry = await service.proposeAccess(actor, { ...proposal, reason: '  Read user list  ' })
    assert.deepEqual(retry, first)
    await assert.rejects(async () => service.proposeAccess(actor, { ...proposal, reason: 'New reason' }), {
      status: 409,
      code: 'access_request_pending',
    })
    assert.equal((await service.listAccessRequests(actor, { status: 'pending' })).total, 1)
    assert.equal((await service.list(actor, 'audit', { search: 'access_propose' })).total, 1)
    await service.decideAccess(reviewer, first.id, { decision: 'reject', reason: 'More information needed' })
    assert.notEqual((await service.proposeAccess(actor, proposal)).id, first.id)
  })
}
