import { createDemoAdministrationProvider } from './demoProvider'
import { createDemoAccessClient, enterpriseAccessClient } from './accessRequests'
import { apiClient } from '@pro-react-admin/data/browser'
import { mockUserPermissions } from '@platform/auth/mocks/permission'

test('demo approval keeps a scoped role change pending until another account approves it', async () => {
  const provider = createDemoAdministrationProvider(() => 'test', true)
  let current = mockUserPermissions.super_admin
  const access = createDemoAccessClient(provider, () => current)
  const change = {
    kind: 'role' as const,
    targetId: 'r-2',
    change: {
      permissions: ['home:read', 'user:read'],
      scopes: { user: { mode: 'restricted' as const, ids: ['u-1'] } },
    },
  }
  const preview = await access.preview(change)
  expect(preview.affected.count).toBe(1)
  const request = await access.propose(change, 'Limit viewer access', preview.fingerprint)
  expect(request.status).toBe('pending')
  expect((await provider.getOne('roles', 'r-2')).scopes?.user).toBeUndefined()
  await expect(access.decide(request.id, 'approve', 'Self review')).rejects.toThrow('不能审批')
  current = mockUserPermissions.reviewer
  const approved = await access.decide(request.id, 'approve', 'Reviewed affected member')
  expect(approved.status).toBe('approved')
  expect((await provider.getOne('roles', 'r-2')).scopes?.user).toEqual({ mode: 'restricted', ids: ['u-1'] })
})

test('enterprise access request list sends only supported query fields', async () => {
  const get = jest.spyOn(apiClient, 'get').mockResolvedValue({ items: [], total: 0 })
  const query = { page: 1, pageSize: 20, status: 'pending' as const }
  try {
    await enterpriseAccessClient.list(query)
    expect(get).toHaveBeenCalledWith('/api/admin/access-requests', query, { addTimestamp: false })
  } finally {
    get.mockRestore()
  }
})

test('demo approval includes later directory pages and deduplicates a retried proposal', async () => {
  const provider = createDemoAdministrationProvider(() => 'test', true)
  const access = createDemoAccessClient(provider, () => mockUserPermissions.super_admin)
  for (let index = 1; index <= 200; index++) {
    await provider.create('roles', { code: `role-${index}`, name: `Role ${index}`, permissions: ['home:read'] })
    await provider.create('users', {
      name: `Member ${index}`,
      email: `member-${index}@example.org`,
      role: 'viewer',
      status: 'active',
    })
  }
  const member = (await provider.list('users', { page: 1, pageSize: 10, search: 'member-200' })).items[0]
  const change = { kind: 'user' as const, targetId: member.id, change: { role: 'role-200', status: 'active' as const } }
  const { affected, fingerprint } = await access.preview(change)
  expect(affected.sample[0].id).toBe(member.id)
  const request = await access.propose(change, 'Promotion', fingerprint)
  expect(await access.propose(change, '  Promotion ', fingerprint)).toEqual(request)
  await expect(access.propose(change, 'Another reason', fingerprint)).rejects.toThrow('已有待审批申请')
  expect((await access.list({ page: 1, pageSize: 10 })).total).toBe(1)
})

test('demo request supports collaboration and only the requester can cancel', async () => {
  const provider = createDemoAdministrationProvider(() => 'test', true)
  let current = mockUserPermissions.super_admin
  const access = createDemoAccessClient(provider, () => current)
  const change = {
    kind: 'role' as const,
    targetId: 'r-2',
    change: { permissions: ['home:read'], scopes: {} },
  }
  const preview = await access.preview(change)
  const request = await access.propose(change, 'Limit access', preview.fingerprint)
  const commented = await access.comment!(request.id, '  Review this change  ')
  expect(commented.comments?.[0].body).toBe('Review this change')
  await expect(access.comment!(request.id, '  ')).rejects.toThrow('请填写评论')
  const attached = await access.attach!(request.id, {
    name: 'review.txt',
    contentType: 'text/plain',
    sizeBytes: 12,
  })
  expect(attached.attachments?.[0]).toMatchObject({ name: 'review.txt', sizeBytes: 12 })

  current = mockUserPermissions.reviewer
  await expect(access.cancel(request.id)).rejects.toThrow('只有申请人可以撤回申请')
  expect((await access.transfer!(request.id, 'other-reviewer')).workflow?.delegatedTo).toBe('other-reviewer')
  current = mockUserPermissions.super_admin
  expect((await access.cancel(request.id)).status).toBe('cancelled')
  await expect(access.cancel(request.id)).rejects.toThrow('申请不存在或已处理')
  expect((await access.list({ page: 1, pageSize: 10, status: 'cancelled' })).total).toBe(1)
})

test('demo requests expire after 72 hours and can no longer be approved', async () => {
  jest.useFakeTimers().setSystemTime(new Date('2026-01-01T00:00:00Z'))
  try {
    const provider = createDemoAdministrationProvider(() => 'test', true)
    let current = mockUserPermissions.super_admin
    const access = createDemoAccessClient(provider, () => current)
    const change = {
      kind: 'role' as const,
      targetId: 'r-2',
      change: { permissions: ['home:read'], scopes: {} },
    }
    const { fingerprint } = await access.preview(change)
    const request = await access.propose(change, 'Limit access', fingerprint)
    jest.setSystemTime(new Date('2026-01-04T00:00:00Z'))
    const expired = await access.list({ page: 1, pageSize: 10, status: 'expired' })
    expect(expired.items[0]).toMatchObject({ id: request.id, status: 'expired', decisionReason: 'sla_expired' })
    current = mockUserPermissions.reviewer
    await expect(access.decide(request.id, 'approve', 'Too late')).rejects.toThrow('申请不存在或已处理')
  } finally {
    jest.useRealTimers()
  }
})
