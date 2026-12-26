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
    const replacement = await service.proposeAccess(actor, proposal)
    assert.notEqual(replacement.id, first.id)
    await service.decideAccess(reviewer, replacement.id, { decision: 'reject', reason: 'Contract cleanup' })
  })

  await t.test('approval is atomic on audit failure and changes existing session permissions', async (approval) => {
    const memberToken = (await service.login({ ...credentials, email: 'member0@contract.test' })).token
    const listAsMember = async () => service.list(await service.authenticate(memberToken), 'users', {})
    await assert.rejects(listAsMember, { status: 403 })

    const change = { kind: 'role', targetId: role.id, change: { permissions: ['user:read'] } }
    const { fingerprint } = await service.previewAccess(actor, change)
    const request = await service.proposeAccess(actor, { ...change, fingerprint, reason: 'Grant user read' })
    const decide = () => service.decideAccess(reviewer, request.id, { decision: 'approve', reason: 'Reviewed' })
    await assert.rejects(
      async () =>
        service.decideAccess(actor, request.id, {
          decision: 'approve',
          reason: 'Self review',
        }),
      { status: 403, code: 'independent_review_required' }
    )
    const auditBefore = (await service.list(actor, 'audit', { search: 'access_approved' })).total

    await approval.test('audit failure rolls back the role and approval', async (failure) => {
      failure.mock.method(service, 'audit', () => {
        throw new Error('audit_unavailable')
      })
      await assert.rejects(async () => decide(), /audit_unavailable/)
      assert.deepEqual((await service.getOne(actor, 'roles', role.id)).permissions, [])
      assert.ok(
        (await service.listAccessRequests(actor, { status: 'pending' })).items.some((item) => item.id === request.id)
      )
      assert.equal((await service.list(actor, 'audit', { search: 'access_approved' })).total, auditBefore)
      await assert.rejects(listAsMember, { status: 403 })
    })

    assert.equal((await decide()).status, 'approved')
    assert.ok((await listAsMember()).total > 0)
    assert.equal((await service.list(actor, 'audit', { search: 'access_approved' })).total, auditBefore + 1)

    const revoke = { kind: 'role', targetId: role.id, change: { permissions: [] } }
    const revokedPreview = await service.previewAccess(actor, revoke)
    const revocation = await service.proposeAccess(actor, {
      ...revoke,
      fingerprint: revokedPreview.fingerprint,
      reason: 'Revoke user read',
    })
    assert.equal(
      (
        await service.decideAccess(reviewer, revocation.id, {
          decision: 'approve',
          reason: 'Reviewed',
        })
      ).status,
      'approved'
    )
    await assert.rejects(listAsMember, { status: 403 })
  })
}
