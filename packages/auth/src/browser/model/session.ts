import { getEnvBool } from '../env.ts'

const sessionKeys = [
  'enterprise_session',
  'token',
  'github_token',
  'github_user',
  'github_demo_user',
  'user_permissions',
  'permissions_fetch_time',
  'permissions_auth_key',
  'user_role',
  'force_demo_switch',
] as const

export const SESSION_CHANGED_EVENT = 'pro-react-admin:session-changed'
const CSRF_STORAGE_KEY = 'enterprise_csrf'
const UNCONFIRMED_LOGOUT_KEY = 'enterprise_logout_unconfirmed'
const UNKNOWN_SESSION = '*'
let volatileUnconfirmedLogout: string | null = null

export interface EnterpriseSession {
  token?: string
  tenantId: string
  expiresAt: number
  sessionId?: string
  csrfToken?: string
  user: { id: string; name: string; email: string }
}

/** Only the public session ID is retained; the session cookie remains HttpOnly. */
export function readUnconfirmedLogout(): string | null {
  try {
    const value = localStorage.getItem(UNCONFIRMED_LOGOUT_KEY)
    if (value) return value
  } catch {
    /* Shared storage can be unavailable. */
  }
  try {
    const value = sessionStorage.getItem(UNCONFIRMED_LOGOUT_KEY)
    if (value) return value
  } catch {
    /* Keep the in-memory fallback for this page. */
  }
  return volatileUnconfirmedLogout
}

export function markUnconfirmedLogout(sessionId?: string): void {
  const value = sessionId || UNKNOWN_SESSION
  try {
    localStorage.setItem(UNCONFIRMED_LOGOUT_KEY, value)
    volatileUnconfirmedLogout = null
  } catch {
    try {
      sessionStorage.setItem(UNCONFIRMED_LOGOUT_KEY, value)
      volatileUnconfirmedLogout = null
    } catch {
      volatileUnconfirmedLogout = value
    }
  }
  if (typeof window !== 'undefined') window.dispatchEvent(new Event(SESSION_CHANGED_EVENT))
}

export function clearUnconfirmedLogout(): void {
  try {
    localStorage.removeItem(UNCONFIRMED_LOGOUT_KEY)
  } catch {
    /* Storage may be unavailable. */
  }
  try {
    sessionStorage.removeItem(UNCONFIRMED_LOGOUT_KEY)
  } catch {
    /* Storage may be unavailable. */
  }
  volatileUnconfirmedLogout = null
  if (typeof window !== 'undefined') window.dispatchEvent(new Event(SESSION_CHANGED_EVENT))
}

const enterpriseSentinel = (session: EnterpriseSession) => `enterprise:${session.tenantId}:${session.user.id}`

export function parseEnterpriseSession(value: unknown): EnterpriseSession {
  if (!value || typeof value !== 'object') throw new Error('无效的业务会话')
  const session = value as Record<string, unknown>
  const user = session.user as Record<string, unknown> | undefined
  if (
    (session.token !== undefined &&
      (typeof session.token !== 'string' || !/^[A-Za-z0-9_-]{43}$/.test(session.token))) ||
    typeof session.tenantId !== 'string' ||
    !/^[a-z][a-z0-9_-]*$/.test(session.tenantId) ||
    typeof session.expiresAt !== 'number' ||
    !Number.isFinite(session.expiresAt) ||
    !user ||
    typeof user.id !== 'string' ||
    typeof user.name !== 'string' ||
    typeof user.email !== 'string'
  )
    throw new Error('无效的业务会话')
  return {
    ...(typeof session.token === 'string' ? { token: session.token } : {}),
    tenantId: session.tenantId,
    expiresAt: session.expiresAt,
    ...(typeof session.sessionId === 'string' ? { sessionId: session.sessionId } : {}),
    ...(typeof session.csrfToken === 'string' ? { csrfToken: session.csrfToken } : {}),
    user: { id: user.id, name: user.name, email: user.email },
  }
}

export function readCsrfToken(): string | null {
  if (readUnconfirmedLogout()) return null
  try {
    const stored = localStorage.getItem(CSRF_STORAGE_KEY)
    if (stored) return stored
  } catch {
    /* localStorage may be unavailable. */
  }
  try {
    const stored = sessionStorage.getItem(CSRF_STORAGE_KEY)
    if (stored) {
      try {
        localStorage.setItem(CSRF_STORAGE_KEY, stored)
      } catch {
        /* Keep the tab-local token when shared storage is unavailable. */
      }
      return stored
    }
  } catch {
    /* sessionStorage may be unavailable. */
  }
  return readEnterpriseSession()?.csrfToken ?? null
}

export function saveCsrfToken(token: string | undefined): void {
  try {
    if (token) localStorage.setItem(CSRF_STORAGE_KEY, token)
    else localStorage.removeItem(CSRF_STORAGE_KEY)
  } catch {
    /* localStorage may be unavailable. */
  }
  try {
    if (token) sessionStorage.setItem(CSRF_STORAGE_KEY, token)
    else sessionStorage.removeItem(CSRF_STORAGE_KEY)
  } catch {
    /* sessionStorage may be unavailable. */
  }
}

export function readEnterpriseSession(): EnterpriseSession | null {
  try {
    if (readUnconfirmedLogout()) return null
    const raw = localStorage.getItem('enterprise_session')
    if (!raw) return null
    const session = parseEnterpriseSession(JSON.parse(raw))
    return session.expiresAt > Date.now() ? session : null
  } catch {
    return null
  }
}
export function saveEnterpriseSession(session: EnterpriseSession): void {
  if (session.expiresAt <= Date.now()) throw new Error('业务会话已过期')
  const { token: _token, csrfToken, ...metadata } = session
  localStorage.setItem('enterprise_session', JSON.stringify(metadata))
  saveCsrfToken(csrfToken)
  for (const key of sessionKeys) if (key !== 'enterprise_session') localStorage.removeItem(key)
  window.dispatchEvent(new Event(SESSION_CHANGED_EVENT))
}
export function getSessionIdentity(): string {
  const session = readEnterpriseSession()
  return session ? `tenant:${session.tenantId}|user:${session.user.id}` : `token:${readStoredToken() || ''}`
}

const sessionSubscribers = new Set<{ listener: () => void }>()
let sessionExpiry: ReturnType<typeof setTimeout> | undefined

function scheduleSessionExpiry() {
  clearTimeout(sessionExpiry)
  sessionExpiry = undefined
  const session = readEnterpriseSession()
  if (!session) return
  sessionExpiry = setTimeout(
    () => {
      const current = readEnterpriseSession()
      if (current?.user.id === session.user.id && current.tenantId === session.tenantId) sessionChanged()
      else if (!current) clearSession()
    },
    Math.max(1, Math.min(session.expiresAt - Date.now() + 1, 2_147_483_647))
  )
}

function sessionChanged() {
  scheduleSessionExpiry()
  for (const subscriber of [...sessionSubscribers]) {
    if (!sessionSubscribers.has(subscriber)) continue
    try {
      subscriber.listener()
    } catch (error) {
      if (typeof window.reportError === 'function') window.reportError(error)
      else
        setTimeout(() => {
          throw error
        }, 0)
    }
  }
}

function sessionStorageChanged(event: StorageEvent) {
  if (event.key === UNCONFIRMED_LOGOUT_KEY && readUnconfirmedLogout()) {
    try {
      sessionStorage.removeItem(CSRF_STORAGE_KEY)
    } catch {
      /* This tab may not have session storage. */
    }
  }
  if (
    event.key === null ||
    event.key === CSRF_STORAGE_KEY ||
    event.key === UNCONFIRMED_LOGOUT_KEY ||
    sessionKeys.some((key) => key === event.key)
  )
    sessionChanged()
}

export function subscribeSession(listener: () => void): () => void {
  const subscriber = { listener }
  const first = sessionSubscribers.size === 0
  sessionSubscribers.add(subscriber)
  if (first) {
    window.addEventListener('storage', sessionStorageChanged)
    window.addEventListener(SESSION_CHANGED_EVENT, sessionChanged)
    window.addEventListener('focus', sessionChanged)
    scheduleSessionExpiry()
  }
  listener()
  return () => {
    if (!sessionSubscribers.delete(subscriber) || sessionSubscribers.size) return
    clearTimeout(sessionExpiry)
    sessionExpiry = undefined
    window.removeEventListener('storage', sessionStorageChanged)
    window.removeEventListener(SESSION_CHANGED_EVENT, sessionChanged)
    window.removeEventListener('focus', sessionChanged)
  }
}

/** Explicit credentials may belong to an old session or an independent upstream service. */
export function getRequestIdentity(authorization?: string): string {
  return authorization && authorization !== `Bearer ${readStoredToken()}` ? 'external-credential' : getSessionIdentity()
}

export function readStoredToken(): string | null {
  try {
    if (localStorage.getItem('enterprise_session')) {
      const session = readEnterpriseSession()
      return session ? enterpriseSentinel(session) : null
    }
  } catch {
    return null
  }
  if (!getEnvBool('REACT_APP_USE_MOCK', false)) return null
  try {
    const stored = localStorage.getItem('github_demo_user')
    if (stored) {
      const user: unknown = JSON.parse(stored)
      if (
        user &&
        typeof user === 'object' &&
        'id' in user &&
        typeof user.id === 'number' &&
        Number.isSafeInteger(user.id) &&
        user.id > 0 &&
        'login' in user &&
        typeof user.login === 'string' &&
        user.login
      )
        return `github-demo:${user.id}`
    }
  } catch {
    return null
  }
  for (const key of ['token']) {
    try {
      const raw = localStorage.getItem(key)
      if (!raw) continue
      try {
        const parsed: unknown = JSON.parse(raw)
        if (
          parsed &&
          typeof parsed === 'object' &&
          !Array.isArray(parsed) &&
          'token' in parsed &&
          typeof parsed.token === 'string' &&
          parsed.token
        ) {
          return parsed.token
        }
      } catch {
        // Ignore obsolete raw-string credentials; current demo storage is JSON.
      }
    } catch {
      return null
    }
  }
  return null
}

export function clearSession(): void {
  for (const key of sessionKeys) {
    try {
      localStorage.removeItem(key)
    } catch {
      /* Storage may be unavailable. */
    }
  }
  saveCsrfToken(undefined)
  if (typeof window !== 'undefined') window.dispatchEvent(new Event(SESSION_CHANGED_EVENT))
}

/** Forbidden requests do not invalidate a valid session. */
export function handleAuthenticationFailure(status?: number, code?: number | string, identity?: string): void {
  if (status !== 401 && code !== 401 && code !== 41002) return
  if (identity !== undefined && identity !== getSessionIdentity()) return
  clearSession()
  if (typeof window !== 'undefined' && !window.location.hash.startsWith('#/signin')) {
    window.location.hash = '#/signin'
  }
}
