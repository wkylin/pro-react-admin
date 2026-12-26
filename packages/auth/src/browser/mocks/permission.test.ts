import { mockGetUserPermissions, mockRoles, mockUserPermissions } from './permission'

beforeEach(() => localStorage.clear())

test('a stored GitHub profile cannot grant administrator permissions', async () => {
  localStorage.setItem('github_user', JSON.stringify({ id: 42, login: 'octocat', email: 'admin@example.com' }))
  const permissions = await mockGetUserPermissions()
  expect(permissions.roles[0].code).toBe('user')
  expect(permissions.permissions).not.toContain('*:*')
  expect(permissions.routes).toContain('/ai-workbench')
  expect(permissions.permissions).toContain('ai-workbench:read')
})

test.each(['super_admin', 'admin', 'business_user', 'user', 'reviewer'] as const)(
  'the %s showcase role can open the public AI workbench',
  (role) => {
    const permission = mockUserPermissions[role]
    expect(permission.routes).toContain('/ai-workbench')
    expect(permission.permissions.includes('*:*') || permission.permissions.includes('ai-workbench:read')).toBe(true)
    const configuredRole = mockRoles.find((entry) => entry.code === role)!
    expect(configuredRole.permissions.includes('*:*') || configuredRole.permissions.includes('ai-workbench:read')).toBe(
      true
    )
  }
)

test('a GitHub demo session ignores a local administrator role override', async () => {
  localStorage.setItem('github_demo_user', JSON.stringify({ id: 42, login: 'octocat' }))
  localStorage.setItem('user_role', 'admin')
  const permissions = await mockGetUserPermissions()
  expect(permissions.roles[0].code).toBe('user')
  expect(permissions.permissions).not.toContain('*:*')
  expect(permissions.routes).toContain('/ai-workbench')
  expect(permissions.permissions).toContain('ai-workbench:read')
})
