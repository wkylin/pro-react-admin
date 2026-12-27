import {
  assignablePermissionCodes,
  enterprisePermissionCodes,
  groupPermissionCodes,
  permissionMatrixGroups,
  permissionMatrixGroupsForProject,
  showcasePermissionCodes,
} from './permissionCatalog'

test('secure project role choices contain management grants without showcase permissions', () => {
  expect(enterprisePermissionCodes).toContain('access:approve')
  expect(enterprisePermissionCodes).toContain('user:update')
  expect(enterprisePermissionCodes).not.toContain('crypto:read')
  expect(enterprisePermissionCodes).not.toContain('tenant:delete')
  expect(enterprisePermissionCodes).not.toContain('*:*')
  expect(showcasePermissionCodes).toContain('crypto:read')
  expect(showcasePermissionCodes).toContain('*:*')
  expect(permissionMatrixGroups.find((group) => group.key === 'access')?.permissions).toContain('access:approve')
})

test('existing custom role grants remain available while editing', () => {
  const groups = groupPermissionCodes(assignablePermissionCodes('customer', ['orders:read']))
  expect(groups.find((group) => group.resource === 'orders')?.permissions).toEqual(['orders:read'])
  expect(assignablePermissionCodes('customer')).not.toContain('crypto:read')
  expect(assignablePermissionCodes('customer', ['*:*'])).toContain('*:*')
  expect(assignablePermissionCodes('showcase')).toContain('crypto:read')
})

test('secure role choices and matrix include registered business routes only', () => {
  const routes = [
    { path: 'orders', meta: { routePath: '/orders', permission: 'orders:read' } },
    { path: 'administration/tenants', meta: { routePath: '/administration/tenants', permission: 'tenant:read' } },
  ]

  const choices = assignablePermissionCodes('customer', [], routes)
  expect(choices).toContain('orders:read')
  expect(choices).not.toContain('tenant:read')
  expect(choices).not.toContain('crypto:read')
  expect(choices).not.toContain('music:read')
  expect(
    permissionMatrixGroupsForProject('customer', routes).find((group) => group.key === 'orders')?.permissions
  ).toEqual(['orders:read'])
})

test('sales grants follow the active module in secure projects', () => {
  const routes = [{ path: 'sales/customers', meta: { routePath: '/sales/customers', permission: 'crm:read' } }]
  const grants = [
    'crm:read',
    'crm:create',
    'crm:update',
    'crm:email',
    'crm:phone',
    'crm:amount',
    'crm:export',
    'crm:import',
  ]
  expect(assignablePermissionCodes('enterprise', [], routes)).toEqual(expect.arrayContaining(grants))
  expect(assignablePermissionCodes('enterprise', [], routes)).toEqual(expect.arrayContaining(['deny:crm:read']))
  expect(permissionMatrixGroupsForProject('enterprise', routes).find(({ key }) => key === 'crm')?.permissions).toEqual(
    grants
  )
  expect(assignablePermissionCodes('enterprise')).not.toContain('crm:create')
  expect(assignablePermissionCodes('showcase')).not.toContain('crm:read')
})

test('notification grants cover the enterprise notifications module actions', () => {
  const grants = [
    'notification:read',
    'notification:create',
    'notification:update',
    'notification:delete',
    'notification:export',
  ]
  expect(assignablePermissionCodes('enterprise')).toEqual(expect.arrayContaining(grants))
  expect(permissionMatrixGroupsForProject('enterprise').find(({ key }) => key === 'notification')?.permissions).toEqual(
    grants
  )
})
