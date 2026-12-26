const previousMockMode = process.env.REACT_APP_USE_MOCK
beforeAll(() => {
  process.env.REACT_APP_USE_MOCK = 'true'
})
afterAll(() => {
  if (previousMockMode === undefined) delete process.env.REACT_APP_USE_MOCK
  else process.env.REACT_APP_USE_MOCK = previousMockMode
})

describe('permission cache revocation', () => {
  const getUserPermissions = jest.fn()
  const authorized = { userId: '1', username: 'admin', roles: [], permissions: ['*:*'], routes: ['/permission'] }

  beforeEach(() => {
    jest.resetModules()
    localStorage.clear()
    localStorage.setItem('token', JSON.stringify({ token: 'account-a' }))
    getUserPermissions.mockReset()
    jest.doMock('../api/permission', () => ({ getUserPermissions }))
  })

  test('revokes cached permissions when a forced refresh fails', async () => {
    const offline = new Error('offline')
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => {})
    try {
      getUserPermissions.mockResolvedValueOnce(authorized).mockRejectedValueOnce(offline).mockRejectedValueOnce(offline)
      const { permissionService } = require('./permissionService')
      await expect(permissionService.getPermissions()).resolves.toEqual(authorized)
      const denied = await permissionService.getPermissions(true)
      expect(denied.permissions).toEqual([])
      expect(localStorage.getItem('user_permissions')).toBeNull()
      expect(warn).toHaveBeenCalledTimes(1)
      expect(warn).toHaveBeenCalledWith('获取权限失败，拒绝授权:', offline)
    } finally {
      warn.mockRestore()
    }
  })

  test('does not publish an in-flight response after the identity changes', async () => {
    let resolve!: (value: typeof authorized) => void
    getUserPermissions.mockReturnValueOnce(
      new Promise((done) => {
        resolve = done
      })
    )
    const { permissionService } = require('./permissionService')
    const pending = permissionService.getPermissions()
    localStorage.setItem('token', JSON.stringify({ token: 'account-b' }))
    resolve(authorized)
    expect((await pending).permissions).toEqual([])
    expect(localStorage.getItem('user_permissions')).toBeNull()
  })

  test('clearing persisted session state also invalidates the cached identity in memory', async () => {
    getUserPermissions.mockResolvedValueOnce(authorized).mockRejectedValueOnce(new Error('signed out'))
    const { permissionService } = require('./permissionService')
    await permissionService.getPermissions()
    localStorage.clear()
    expect((await permissionService.getPermissions()).permissions).toEqual([])
    expect(getUserPermissions).toHaveBeenCalledTimes(1)
  })

  test('uses the active Bearer token when a previous GitHub profile remains in storage', async () => {
    localStorage.setItem('github_user', JSON.stringify({ id: 1, login: 'previous-user' }))
    const limited = { ...authorized, userId: '2', permissions: [], routes: [] }
    getUserPermissions.mockResolvedValueOnce(authorized).mockResolvedValueOnce(limited)
    const { permissionService } = require('./permissionService')
    await permissionService.getPermissions()

    localStorage.setItem('token', JSON.stringify({ token: 'account-b' }))
    expect(permissionService.peekPermissions()).toBeNull()
    await expect(permissionService.getPermissions()).resolves.toEqual(limited)
    expect(getUserPermissions).toHaveBeenCalledTimes(2)
  })

  test('invalidates permissions when the GitHub demo identity changes', async () => {
    localStorage.removeItem('token')
    localStorage.setItem('github_demo_user', JSON.stringify({ id: 1, login: 'first-user' }))
    const limited = { ...authorized, permissions: [], routes: [] }
    getUserPermissions.mockResolvedValueOnce(authorized).mockResolvedValueOnce(limited)
    const { permissionService } = require('./permissionService')
    await permissionService.getPermissions()

    localStorage.setItem('github_demo_user', JSON.stringify({ id: 2, login: 'second-user' }))
    expect(permissionService.peekPermissions()).toBeNull()
    await expect(permissionService.getPermissions()).resolves.toEqual(limited)
    expect(getUserPermissions).toHaveBeenCalledTimes(2)
  })
})

describe('permission cache validity', () => {
  test('malformed persisted fetch timestamps never restore grants', () => {
    jest.resetModules()
    localStorage.clear()
    localStorage.setItem('token', JSON.stringify({ token: 'account' }))
    localStorage.setItem('permissions_auth_key', 'token:account')
    localStorage.setItem(
      'user_permissions',
      JSON.stringify({ userId: '1', username: 'admin', roles: [], permissions: ['*:*'], routes: ['*'] })
    )
    localStorage.setItem('permissions_fetch_time', 'not-a-time')
    const { permissionService } = require('./permissionService')
    expect(permissionService.peekPermissions()).toBeNull()
  })
})

describe('showcase workbench cache upgrade', () => {
  const getUserPermissions = jest.fn()
  const upgraded = {
    userId: '4',
    username: 'user',
    roles: [],
    permissions: ['ai-workbench:read'],
    routes: ['/ai-workbench'],
  }
  const stale = { userId: '4', username: 'user', roles: [{ code: 'user' }], permissions: ['home:read'], routes: ['/'] }

  beforeEach(() => {
    jest.resetModules()
    localStorage.clear()
    process.env.REACT_APP_USE_MOCK = 'true'
    getUserPermissions.mockReset().mockResolvedValue(upgraded)
    jest.doMock('../api/permission', () => ({ getUserPermissions, isDemoPermissionMode: () => true }))
  })

  afterAll(() => {
    if (previousMockMode === undefined) delete process.env.REACT_APP_USE_MOCK
    else process.env.REACT_APP_USE_MOCK = previousMockMode
  })

  test.each(['user', 'github'])('refreshes stale %s showcase permissions on reload', async (identity) => {
    if (identity === 'github') localStorage.setItem('github_demo_user', JSON.stringify({ id: 42, login: 'octocat' }))
    else localStorage.setItem('token', JSON.stringify({ token: 'user@test.com' }))
    localStorage.setItem('permissions_auth_key', identity === 'github' ? 'token:github-demo:42' : 'token:user@test.com')
    localStorage.setItem('permissions_fetch_time', String(Date.now()))
    localStorage.setItem('user_permissions', JSON.stringify(stale))
    const { permissionService } = require('./permissionService')
    expect(permissionService.peekPermissions()).toBeNull()
    await expect(permissionService.getPermissions()).resolves.toEqual(upgraded)
    expect(getUserPermissions).toHaveBeenCalledTimes(1)
  })

  test('does not refresh a real enterprise permission cache', () => {
    const session = {
      token: 'a'.repeat(43),
      tenantId: 'acme',
      expiresAt: Date.now() + 60000,
      user: { id: '1', name: 'User', email: 'user@example.test' },
    }
    localStorage.setItem('enterprise_session', JSON.stringify(session))
    localStorage.setItem('permissions_auth_key', `tenant:acme|token:${session.token}`)
    localStorage.setItem('permissions_fetch_time', String(Date.now()))
    localStorage.setItem('user_permissions', JSON.stringify(stale))
    const { permissionService } = require('./permissionService')
    expect(permissionService.peekPermissions()).toEqual(stale)
    expect(getUserPermissions).not.toHaveBeenCalled()
  })

  test('does not replace a custom showcase permission snapshot', () => {
    localStorage.setItem('token', JSON.stringify({ token: 'custom@example.test' }))
    localStorage.setItem('permissions_auth_key', 'token:custom@example.test')
    localStorage.setItem('permissions_fetch_time', String(Date.now()))
    localStorage.setItem('user_permissions', JSON.stringify(stale))
    const { permissionService } = require('./permissionService')
    expect(permissionService.peekPermissions()).toEqual(stale)
    expect(getUserPermissions).not.toHaveBeenCalled()
  })
})
