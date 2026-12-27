import { clearSession, markUnconfirmedLogout, readUnconfirmedLogout, saveEnterpriseSession } from '../model/session'

const get = jest.fn()
const post = jest.fn()
jest.doMock('@pro-react-admin/data/browser', () => ({
  apiClient: { get: (...args: unknown[]) => get(...args), post: (...args: unknown[]) => post(...args) },
  isRecord: (value: unknown) => Boolean(value && typeof value === 'object' && !Array.isArray(value)),
  unwrapPayload: (value: unknown) => value,
}))
const { loginEnterprise, restoreEnterpriseSession } = require('./enterprise') as typeof import('./enterprise')

const session = (sessionId: string) => ({
  tenantId: 'alpha',
  sessionId,
  csrfToken: 'csrf-value',
  expiresAt: Date.now() + 60_000,
  user: { id: 'admin', name: 'Admin', email: 'admin@example.com' },
})

beforeEach(() => {
  localStorage.clear()
  sessionStorage.clear()
  get.mockReset()
  post.mockReset()
})

test('the old cookie cannot restore an unconfirmed logout', async () => {
  markUnconfirmedLogout('old-id')
  get.mockResolvedValue(session('old-id'))
  expect(await restoreEnterpriseSession()).toBeNull()
  expect(readUnconfirmedLogout()).toBe('old-id')
  expect(localStorage.getItem('enterprise_session')).toBeNull()
  expect(localStorage.getItem('enterprise_csrf')).toBeNull()
})

test('a new SSO session can replace the old cookie after explicit authentication', async () => {
  markUnconfirmedLogout('old-id')
  get.mockResolvedValue(session('new-id'))
  expect((await restoreEnterpriseSession())?.sessionId).toBe('new-id')
  expect(readUnconfirmedLogout()).toBeNull()
  expect(localStorage.getItem('enterprise_session')).toContain('new-id')
})

test('an unconfirmed logout appearing during restore blocks the old response', async () => {
  let finish!: (value: unknown) => void
  get.mockReturnValue(new Promise((resolve) => (finish = resolve)))
  const restoring = restoreEnterpriseSession()
  markUnconfirmedLogout('old-id')
  finish(session('old-id'))
  expect(await restoring).toBeNull()
  expect(localStorage.getItem('enterprise_session')).toBeNull()
})

test('a successful logout while restore is in flight cannot revive the old session', async () => {
  saveEnterpriseSession(session('old-id'))
  let finish!: (value: unknown) => void
  get.mockReturnValue(new Promise((resolve) => (finish = resolve)))
  const restoring = restoreEnterpriseSession()
  clearSession()
  finish(session('old-id'))
  expect(await restoring).toBeNull()
  expect(localStorage.getItem('enterprise_session')).toBeNull()
  expect(localStorage.getItem('enterprise_csrf')).toBeNull()
})

test('an in-flight restore cannot overwrite a replacement session', async () => {
  saveEnterpriseSession(session('old-id'))
  let finish!: (value: unknown) => void
  get.mockReturnValue(new Promise((resolve) => (finish = resolve)))
  const restoring = restoreEnterpriseSession()
  saveEnterpriseSession(session('new-id'))
  finish(session('old-id'))
  expect((await restoring)?.sessionId).toBe('new-id')
  expect(localStorage.getItem('enterprise_session')).toContain('new-id')
})

test('a fresh tab preserves a session created while its restore is in flight', async () => {
  let finish!: (value: unknown) => void
  get.mockReturnValue(new Promise((resolve) => (finish = resolve)))
  const restoring = restoreEnterpriseSession()
  saveEnterpriseSession(session('new-id'))
  finish(session('old-id'))
  expect((await restoring)?.sessionId).toBe('new-id')
  expect(localStorage.getItem('enterprise_session')).toContain('new-id')
})

test('a failed restore does not clear a replacement session', async () => {
  saveEnterpriseSession(session('old-id'))
  let fail!: (error: Error) => void
  get.mockReturnValue(new Promise((_, reject) => (fail = reject)))
  const restoring = restoreEnterpriseSession()
  saveEnterpriseSession(session('new-id'))
  fail(new Error('request failed'))
  expect((await restoring)?.sessionId).toBe('new-id')
  expect(localStorage.getItem('enterprise_session')).toContain('new-id')
})

test('a failed restore still reports failure when the session has not changed', async () => {
  saveEnterpriseSession(session('old-id'))
  get.mockRejectedValue(new Error('request failed'))
  expect(await restoreEnterpriseSession()).toBeNull()
  expect(localStorage.getItem('enterprise_session')).toBeNull()
})

test('mock mode preserves its prior session when restoration fails', async () => {
  saveEnterpriseSession(session('old-id'))
  get.mockRejectedValue(new Error('request failed'))
  expect(await restoreEnterpriseSession({ clearOnFailure: false })).toBeNull()
  expect(localStorage.getItem('enterprise_session')).toContain('old-id')
})

test('a failed fresh-tab restore does not clear unrelated local state', async () => {
  localStorage.setItem('token', 'unrelated-demo-token')
  get.mockRejectedValue(new Error('request failed'))
  expect(await restoreEnterpriseSession()).toBeNull()
  expect(localStorage.getItem('token')).toBe('unrelated-demo-token')
})

test('a fresh tab without local metadata can restore its valid cookie', async () => {
  get.mockResolvedValue(session('new-id'))
  expect((await restoreEnterpriseSession())?.sessionId).toBe('new-id')
  expect(localStorage.getItem('enterprise_session')).toContain('new-id')
})

test('an unknown old session requires explicit login rather than automatic restoration', async () => {
  markUnconfirmedLogout()
  expect(await restoreEnterpriseSession()).toBeNull()
  expect(get).not.toHaveBeenCalled()
  post.mockResolvedValueOnce({ totpRequired: true }).mockResolvedValueOnce(session('new-id'))
  await loginEnterprise({ tenantId: 'alpha', email: 'admin@example.com', password: 'password' })
  expect(readUnconfirmedLogout()).toBe('*')
  await loginEnterprise({ tenantId: 'alpha', email: 'admin@example.com', password: 'password', totpCode: '123456' })
  expect(readUnconfirmedLogout()).toBeNull()
  clearSession()
})
