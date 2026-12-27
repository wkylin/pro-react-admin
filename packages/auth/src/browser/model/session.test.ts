import {
  clearSession,
  getSessionIdentity,
  handleAuthenticationFailure,
  markUnconfirmedLogout,
  readEnterpriseSession,
  readUnconfirmedLogout,
  readCsrfToken,
  readStoredToken,
  saveCsrfToken,
  saveEnterpriseSession,
  subscribeSession,
  type EnterpriseSession,
} from './session'

const session = (tenantId = 'alpha', userId = '1'): EnterpriseSession => ({
  tenantId,
  expiresAt: Date.now() + 60_000,
  user: { id: userId, name: 'Admin', email: 'admin@example.com' },
})
beforeEach(() => {
  localStorage.clear()
  sessionStorage.clear()
  window.location.hash = '#/signin'
})

test('CSRF tokens are shared across tabs through localStorage and promote a tab-local token', () => {
  saveEnterpriseSession({ ...session(), csrfToken: 'csrf-shared' })
  expect(localStorage.getItem('enterprise_csrf')).toBe('csrf-shared')
  expect(readCsrfToken()).toBe('csrf-shared')
  localStorage.removeItem('enterprise_csrf')
  sessionStorage.setItem('enterprise_csrf', 'csrf-legacy')
  expect(readCsrfToken()).toBe('csrf-legacy')
  expect(localStorage.getItem('enterprise_csrf')).toBe('csrf-legacy')
  saveCsrfToken(undefined)
  expect(readCsrfToken()).toBeNull()
})

test('an unconfirmed logout is shared and hides the old session and CSRF token from another tab', () => {
  saveEnterpriseSession({ ...session(), sessionId: 'public-session-id', csrfToken: 'old-csrf' })
  const listener = jest.fn()
  const unsubscribe = subscribeSession(listener)
  listener.mockClear()
  localStorage.setItem('enterprise_logout_unconfirmed', 'public-session-id')
  window.dispatchEvent(new StorageEvent('storage', { key: 'enterprise_logout_unconfirmed' }))
  expect(listener).toHaveBeenCalledTimes(1)
  expect(readUnconfirmedLogout()).toBe('public-session-id')
  expect(readEnterpriseSession()).toBeNull()
  expect(readCsrfToken()).toBeNull()
  expect(sessionStorage.getItem('enterprise_csrf')).toBeNull()
  unsubscribe()
  localStorage.clear()
})

test('an unknown logged-out session id is retained as a fail-closed marker', () => {
  markUnconfirmedLogout()
  expect(readUnconfirmedLogout()).toBe('*')
})
test('server credentials supersede demo/GitHub credentials and tenant participates in cache identity', () => {
  localStorage.setItem('token', 'admin@test.com')
  saveEnterpriseSession(session())
  expect(localStorage.getItem('token')).toBeNull()
  expect(readStoredToken()).toBe('enterprise:alpha:1')
  expect(JSON.parse(localStorage.getItem('enterprise_session') || '{}').token).toBeUndefined()
  const previous = getSessionIdentity()
  saveEnterpriseSession(session('beta'))
  expect(getSessionIdentity()).not.toBe(previous)
})
test('an old 401 cannot clear a replacement session, while a current 401 does', () => {
  saveEnterpriseSession(session())
  const previous = getSessionIdentity()
  saveEnterpriseSession(session('beta', '2'))
  handleAuthenticationFailure(401, undefined, previous)
  expect(readStoredToken()).toBe('enterprise:beta:2')
  handleAuthenticationFailure(403)
  expect(readStoredToken()).toBe('enterprise:beta:2')
  handleAuthenticationFailure(401, undefined, getSessionIdentity())
  expect(readStoredToken()).toBeNull()
})
test('session deadline clears credentials and notifies consumers without a network request', () => {
  jest.useFakeTimers()
  try {
    saveEnterpriseSession(session())
    const listener = jest.fn(),
      unsubscribe = subscribeSession(listener)
    jest.advanceTimersByTime(60_002)
    expect(localStorage.getItem('enterprise_session')).toBeNull()
    expect(listener.mock.calls.length).toBeGreaterThan(1)
    unsubscribe()
  } finally {
    jest.useRealTimers()
    clearSession()
  }
})

test('session subscribers share browser listeners and a deadline timer', () => {
  jest.useFakeTimers()
  const addListener = jest.spyOn(window, 'addEventListener')
  const removeListener = jest.spyOn(window, 'removeEventListener')
  const listeners = Array.from({ length: 40 }, () => jest.fn())
  const unsubscribe: Array<() => void> = []
  try {
    saveEnterpriseSession(session())
    for (const listener of listeners) unsubscribe.push(subscribeSession(listener))
    for (const event of ['storage', 'focus', 'pro-react-admin:session-changed']) {
      expect(addListener.mock.calls.filter(([type]) => type === event)).toHaveLength(1)
    }
    expect(jest.getTimerCount()).toBe(1)
    expect(listeners.every((listener) => listener.mock.calls.length === 1)).toBe(true)
    window.dispatchEvent(new Event('focus'))
    expect(listeners.every((listener) => listener.mock.calls.length === 2)).toBe(true)
    expect(jest.getTimerCount()).toBe(1)
    for (const stop of unsubscribe.splice(0)) stop()
    for (const event of ['storage', 'focus', 'pro-react-admin:session-changed']) {
      expect(removeListener.mock.calls.filter(([type]) => type === event)).toHaveLength(1)
    }
    expect(jest.getTimerCount()).toBe(0)
  } finally {
    for (const stop of unsubscribe) stop()
    addListener.mockRestore()
    removeListener.mockRestore()
    jest.useRealTimers()
    clearSession()
  }
})

test('independent subscriptions and a cross-tab renewal retain the current session until its new deadline', () => {
  jest.useFakeTimers()
  const listener = jest.fn()
  const unsubscribe: Array<() => void> = []
  try {
    saveEnterpriseSession(session())
    unsubscribe.push(subscribeSession(listener), subscribeSession(listener))
    listener.mockClear()
    jest.advanceTimersByTime(30_000)
    localStorage.setItem('enterprise_session', JSON.stringify(session()))
    window.dispatchEvent(new StorageEvent('storage', { key: 'enterprise_session' }))
    expect(listener).toHaveBeenCalledTimes(2)
    unsubscribe.shift()!()
    listener.mockClear()
    jest.advanceTimersByTime(30_002)
    expect(readStoredToken()).toBe('enterprise:alpha:1')
    window.dispatchEvent(new Event('focus'))
    expect(listener).toHaveBeenCalledTimes(1)
    jest.advanceTimersByTime(30_000)
    expect(localStorage.getItem('enterprise_session')).toBeNull()
    expect(listener).toHaveBeenCalledTimes(2)
  } finally {
    for (const stop of unsubscribe) stop()
    jest.useRealTimers()
    clearSession()
  }
})

test('one failing session subscriber is reported without blocking other subscribers', () => {
  const descriptor = Object.getOwnPropertyDescriptor(window, 'reportError')
  const report = jest.fn()
  const failure = new Error('subscriber failed')
  const failing = jest
    .fn()
    .mockImplementationOnce(() => {})
    .mockImplementation(() => {
      throw failure
    })
  const other = jest.fn()
  Object.defineProperty(window, 'reportError', { value: report, configurable: true, writable: true })
  const stopFailing = subscribeSession(failing)
  const stopOther = subscribeSession(other)
  try {
    clearSession()
    expect(report).toHaveBeenCalledWith(failure)
    expect(other).toHaveBeenCalledTimes(2)
  } finally {
    stopFailing()
    stopOther()
    if (descriptor) Object.defineProperty(window, 'reportError', descriptor)
    else Reflect.deleteProperty(window, 'reportError')
  }
})

test('subscriber errors remain observable when reportError is unavailable', () => {
  jest.useFakeTimers()
  const descriptor = Object.getOwnPropertyDescriptor(window, 'reportError')
  const failure = new Error('subscriber failed')
  const failing = jest
    .fn()
    .mockImplementationOnce(() => {})
    .mockImplementation(() => {
      throw failure
    })
  const other = jest.fn()
  Object.defineProperty(window, 'reportError', { value: undefined, configurable: true, writable: true })
  const stopFailing = subscribeSession(failing)
  const stopOther = subscribeSession(other)
  try {
    clearSession()
    expect(other).toHaveBeenCalledTimes(2)
    expect(() => jest.runOnlyPendingTimers()).toThrow(failure)
  } finally {
    stopFailing()
    stopOther()
    if (descriptor) Object.defineProperty(window, 'reportError', descriptor)
    else Reflect.deleteProperty(window, 'reportError')
    jest.useRealTimers()
  }
})
