test('restoring a session clears legacy plaintext demo passwords before sign-in is visited', () => {
  jest.resetModules()
  localStorage.clear()
  localStorage.setItem('token', JSON.stringify({ token: 'admin@test.com' }))
  localStorage.setItem('test_account_passwords', JSON.stringify({ 'admin@test.com': 'legacy-plaintext-password' }))
  jest.doMock('../api/permission', () => ({ isDemoPermissionMode: () => true }))
  jest.doMock('./permissionService', () => ({ permissionService: { syncPermissions: jest.fn() } }))

  const { authService } = require('./authService') as typeof import('./authService')
  expect(authService.isAuthenticated()).toBe(true)
  expect(localStorage.getItem('test_account_passwords')).toBeNull()
  localStorage.clear()
})

test('an invalid enterprise credential never restores a leftover GitHub identity', () => {
  jest.resetModules()
  localStorage.clear()
  localStorage.setItem('enterprise_session', 'invalid-json')
  localStorage.setItem('github_token', 'previous-github-token')
  localStorage.setItem('github_user', JSON.stringify({ id: 1, login: 'previous-github-user' }))
  jest.doMock('../api/permission', () => ({ isDemoPermissionMode: () => false }))
  jest.doMock('./permissionService', () => ({ permissionService: { syncPermissions: jest.fn() } }))
  const { authService } = require('./authService')
  expect(authService.getState().isAuthenticated).toBe(false)
  expect(authService.getState().user).toBeNull()
  expect(localStorage.getItem('github_token')).toBeNull()
  expect(localStorage.getItem('github_user')).toBeNull()
  localStorage.clear()
})

test('GitHub demo callback stores only public profile data and restores through the API', async () => {
  jest.resetModules()
  localStorage.clear()
  jest.doMock('../api/permission', () => ({ isDemoPermissionMode: () => true }))
  const syncPermissions = jest.fn().mockResolvedValue(undefined)
  jest.doMock('./permissionService', () => ({ permissionService: { syncPermissions } }))
  const user = { id: 42, login: 'octocat', name: 'Octocat', email: '', avatar_url: '', html_url: '' }
  const fetchMock = jest.fn().mockResolvedValue({ ok: true, json: async () => ({ user }) })
  const originalFetch = globalThis.fetch
  globalThis.fetch = fetchMock as typeof fetch
  try {
    const { authService } = require('./authService') as typeof import('./authService')
    await authService.handleCallback()
    expect(authService.getState().user).toEqual(user)
    expect(localStorage.getItem('github_demo_user')).toContain('octocat')
    expect(localStorage.getItem('github_token')).toBeNull()
    expect(localStorage.getItem('github_user')).toBeNull()
    expect(fetchMock).toHaveBeenCalledWith(
      '/api/demo/github/session',
      expect.objectContaining({ credentials: 'same-origin' })
    )

    fetchMock.mockResolvedValueOnce({ ok: false, status: 401 })
    await authService.restoreDemoSession()
    expect(authService.getState().isAuthenticated).toBe(false)
    expect(localStorage.getItem('github_demo_user')).toBeNull()
  } finally {
    globalThis.fetch = originalFetch
    localStorage.clear()
  }
})

test('enterprise logout keeps the session and CSRF token until server revocation finishes', async () => {
  jest.resetModules()
  localStorage.clear()
  sessionStorage.clear()
  localStorage.setItem(
    'enterprise_session',
    JSON.stringify({
      tenantId: 'alpha',
      expiresAt: Date.now() + 60_000,
      user: { id: 'admin', name: 'Admin', email: 'admin@example.com' },
    })
  )
  localStorage.setItem('enterprise_csrf', 'csrf-token')
  let finish!: () => void
  const completion = new Promise<void>((resolve) => {
    finish = resolve
  })
  const removeSession = jest.fn().mockImplementation(async () => {
    // Axios request interceptors run asynchronously, so the credentials must
    // still exist after the logout request has been scheduled.
    await Promise.resolve()
    expect(localStorage.getItem('enterprise_session')).not.toBeNull()
    expect(localStorage.getItem('enterprise_csrf')).toBe('csrf-token')
    await completion
  })
  jest.doMock('@pro-react-admin/data/browser', () => ({ __esModule: true, default: { delete: removeSession } }))
  jest.doMock('../api/permission', () => ({ isDemoPermissionMode: () => false }))
  jest.doMock('./permissionService', () => ({
    permissionService: { syncPermissions: jest.fn(), logoutCleanup: jest.fn() },
  }))
  const { authService } = require('./authService') as typeof import('./authService')
  const pending = authService.logout()
  expect(localStorage.getItem('enterprise_session')).not.toBeNull()
  finish()
  expect(await pending).toEqual({ revocationConfirmed: true })
  expect(removeSession).toHaveBeenCalledWith(
    '/api/auth/session',
    {},
    expect.objectContaining({ headers: { 'X-Tenant-ID': 'alpha' } })
  )
  expect(localStorage.getItem('enterprise_session')).toBeNull()
  expect(localStorage.getItem('enterprise_csrf')).toBeNull()
  expect(localStorage.getItem('enterprise_logout_unconfirmed')).toBeNull()
})

test('failed enterprise revocation clears local credentials and preserves an explicit warning marker', async () => {
  jest.resetModules()
  localStorage.clear()
  sessionStorage.clear()
  localStorage.setItem(
    'enterprise_session',
    JSON.stringify({
      tenantId: 'alpha',
      sessionId: 'public-session-id',
      expiresAt: Date.now() + 60_000,
      user: { id: 'admin', name: 'Admin', email: 'admin@example.com' },
    })
  )
  localStorage.setItem('enterprise_csrf', 'csrf-token')
  const removeSession = jest.fn().mockRejectedValue(new Error('network unavailable'))
  jest.doMock('@pro-react-admin/data/browser', () => ({ __esModule: true, default: { delete: removeSession } }))
  jest.doMock('../api/permission', () => ({ isDemoPermissionMode: () => false }))
  jest.doMock('./permissionService', () => ({
    permissionService: { syncPermissions: jest.fn(), logoutCleanup: jest.fn() },
  }))
  const { authService } = require('./authService') as typeof import('./authService')
  expect(await authService.logout()).toEqual({ revocationConfirmed: false })
  expect(localStorage.getItem('enterprise_session')).toBeNull()
  expect(localStorage.getItem('enterprise_csrf')).toBeNull()
  expect(localStorage.getItem('enterprise_logout_unconfirmed')).toBe('public-session-id')
  expect(authService.isAuthenticated()).toBe(false)
  localStorage.clear()
  sessionStorage.clear()
})
