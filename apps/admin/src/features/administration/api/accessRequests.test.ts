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
