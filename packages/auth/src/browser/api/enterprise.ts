import { apiClient, isRecord, unwrapPayload } from '@pro-react-admin/data/browser'
import {
  parseEnterpriseSession,
  clearSession,
  clearUnconfirmedLogout,
  readCsrfToken,
  readEnterpriseSession,
  readUnconfirmedLogout,
  saveCsrfToken,
  saveEnterpriseSession,
} from '../model/session'

export interface EnterpriseTenant {
  id: string
  name: string
}

export interface EnterpriseActiveSession {
  id: string
  createdAt: number
  lastSeenAt: number
  expiresAt: number
  ipAddress: string | null
  userAgent: string | null
  current: boolean
}

const sessionHeaders = () => {
  const session = readEnterpriseSession()
  if (!session) throw new Error('业务会话已过期')
  return {
    headers: { 'X-Tenant-ID': session.tenantId },
    needToken: false,
    encrypt: false,
    showError: false,
    cancelDuplicate: false,
  }
}

export async function listEnterpriseTenants(signal?: AbortSignal): Promise<EnterpriseTenant[]> {
  const payload = unwrapPayload(
    await apiClient.get(
      '/api/auth/session/tenants',
      {},
      { signal, encrypt: false, showError: false, cancelDuplicate: false }
    )
  )
  if (
    !Array.isArray(payload) ||
    !payload.every(
      (tenant) =>
        isRecord(tenant) &&
        typeof tenant.id === 'string' &&
        /^[a-z][a-z0-9_-]*$/.test(tenant.id) &&
        typeof tenant.name === 'string' &&
        tenant.name.length > 0
    )
  )
    throw new Error('无效的组织列表')
  return payload as EnterpriseTenant[]
}

export async function switchEnterpriseTenant(tenantId: string) {
  const current = readEnterpriseSession()
  if (!current) throw new Error('业务会话已过期')
  const payload = unwrapPayload(
    await apiClient.post(
      '/api/auth/session/tenant',
      { tenantId },
      {
        headers: { 'X-Tenant-ID': current.tenantId },
        encrypt: false,
        showError: false,
        cancelDuplicate: false,
      }
    )
  )
  if (!isRecord(payload)) throw new Error('无效的组织切换响应')
  return parseEnterpriseSession({ ...current, ...payload, csrfToken: current.csrfToken })
}

export async function loginEnterprise(input: {
  tenantId: string
  email: string
  password: string
  totpCode?: string
  recoveryCode?: string
}) {
  const payload = unwrapPayload(
    await apiClient.post('/api/auth/login', input, {
      needToken: false,
      encrypt: false,
      showError: false,
      cancelDuplicate: false,
    })
  )
  if (isRecord(payload) && payload.totpRequired === true) return { totpRequired: true as const }
  const session = parseEnterpriseSession(payload)
  clearUnconfirmedLogout()
  if (session.csrfToken) saveCsrfToken(session.csrfToken)
  return session
}

export async function restoreEnterpriseSession({ clearOnFailure = true }: { clearOnFailure?: boolean } = {}) {
  const current = readEnterpriseSession()
  const unconfirmed = readUnconfirmedLogout()
  // Without a public ID we cannot distinguish the old cookie from a new SSO
  // session, so require an explicit password or TOTP sign-in.
  if (unconfirmed === '*') return null
  const csrfToken = readCsrfToken()
  const sessionChanged = (latest: typeof current) =>
    current
      ? !latest ||
        latest.tenantId !== current.tenantId ||
        latest.user.id !== current.user.id ||
        latest.sessionId !== current.sessionId
      : Boolean(latest)
  try {
    const payload = unwrapPayload(
      await apiClient.get(
        '/api/auth/session',
        {},
        {
          needToken: false,
          encrypt: false,
          showError: false,
          cancelDuplicate: false,
          ...(csrfToken ? { headers: { 'X-CSRF-Token': csrfToken } } : {}),
        }
      )
    )
    const session = parseEnterpriseSession({ ...(current ?? {}), ...(isRecord(payload) ? payload : {}) })
    // Re-read after the request: another tab may have failed to log out while
    // this response was in flight. A different ID represents a new session.
    const blocked = readUnconfirmedLogout()
    if (blocked && (!session.sessionId || blocked === '*' || blocked === session.sessionId)) return null
    // A successful logout also clears the shared metadata. Never let a GET
    // started before that logout (or a replacement login) restore stale state.
    const latest = readEnterpriseSession()
    if (sessionChanged(latest)) return latest
    if (blocked) clearUnconfirmedLogout()
    if (session.csrfToken) saveCsrfToken(session.csrfToken)
    saveEnterpriseSession(session)
    return session
  } catch {
    const latest = readEnterpriseSession()
    if (sessionChanged(latest)) return latest
    // Keep the identity check and cleanup in the same synchronous turn so an
    // older restore cannot clear a replacement session after returning.
    if (clearOnFailure && latest) clearSession()
    return null
  }
}

export interface OidcStatus {
  enabled: boolean
  appUrl: string | null
}

export interface OidcBinding {
  issuer: string
  subject: string
  createdAt: string
}

const publicAuthOptions = {
  needToken: false,
  encrypt: false,
  showError: false,
  cancelDuplicate: false,
} as const

export async function getOidcStatus(): Promise<OidcStatus> {
  try {
    const payload = unwrapPayload(await apiClient.get('/api/auth/oidc', {}, publicAuthOptions))
    if (!isRecord(payload) || typeof payload.enabled !== 'boolean') return { enabled: false, appUrl: null }
    return {
      enabled: payload.enabled,
      appUrl: typeof payload.appUrl === 'string' ? payload.appUrl : null,
    }
  } catch {
    return { enabled: false, appUrl: null }
  }
}

export async function startOidcLogin(tenantId: string) {
  const payload = unwrapPayload(await apiClient.post('/api/auth/oidc/start', { tenantId }, publicAuthOptions))
  if (!isRecord(payload) || typeof payload.authorizationUrl !== 'string') throw new Error('无效的 SSO 启动响应')
  return payload.authorizationUrl
}

export async function completeOidcTotp(input: { totpCode?: string; recoveryCode?: string }) {
  const payload = unwrapPayload(await apiClient.post('/api/auth/oidc/totp', input, publicAuthOptions))
  const session = parseEnterpriseSession(payload)
  clearUnconfirmedLogout()
  if (session.csrfToken) saveCsrfToken(session.csrfToken)
  return session
}

export async function listOidcBindings(): Promise<OidcBinding[]> {
  const payload = unwrapPayload(await apiClient.get('/api/auth/oidc/bindings', {}, sessionHeaders()))
  if (!Array.isArray(payload)) throw new Error('无效的身份绑定列表')
  return payload as OidcBinding[]
}

export async function beginOidcBind(input: { password: string; totpCode?: string; recoveryCode?: string }) {
  const payload = unwrapPayload(await apiClient.post('/api/auth/oidc/bind', input, sessionHeaders()))
  if (!isRecord(payload) || typeof payload.authorizationUrl !== 'string') throw new Error('无效的身份绑定响应')
  return payload.authorizationUrl
}

export async function unbindOidc(input: { password: string; totpCode?: string; recoveryCode?: string }) {
  const payload = unwrapPayload(await apiClient.post('/api/auth/oidc/unbind', input, sessionHeaders()))
  if (!isRecord(payload) || payload.unbound !== true) throw new Error('无效的身份解绑响应')
  return { unbound: true as const }
}

export async function listEnterpriseSessions(): Promise<EnterpriseActiveSession[]> {
  const payload = unwrapPayload(await apiClient.get('/api/auth/sessions', {}, sessionHeaders()))
  if (!Array.isArray(payload)) throw new Error('无效的会话列表')
  return payload as EnterpriseActiveSession[]
}

export async function revokeEnterpriseSession(sessionId: string) {
  await apiClient.delete(`/api/auth/sessions/${encodeURIComponent(sessionId)}`, {}, sessionHeaders())
}

export async function refreshEnterpriseSession() {
  const current = readEnterpriseSession()
  if (!current) throw new Error('业务会话已过期')
  const payload = unwrapPayload(await apiClient.post('/api/auth/session/refresh', {}, sessionHeaders()))
  const session = parseEnterpriseSession({ ...current, ...(isRecord(payload) ? payload : {}) })
  saveEnterpriseSession(session)
  return session
}

export async function requestPasswordReset(input: { tenantId: string; email: string }) {
  const payload = unwrapPayload(
    await apiClient.post('/api/auth/password-resets', input, {
      needToken: false,
      encrypt: false,
      showError: false,
      cancelDuplicate: false,
    })
  )
  if (!isRecord(payload) || payload.accepted !== true) throw new Error('无效的重置申请响应')
  return { accepted: true as const }
}

export async function previewInvitation(tenantId: string, token: string) {
  const payload = unwrapPayload(
    await apiClient.get(
      '/api/auth/invitations/preview',
      { tenantId, token },
      { needToken: false, encrypt: false, showError: false, cancelDuplicate: false }
    )
  )
  if (
    !isRecord(payload) ||
    typeof payload.email !== 'string' ||
    typeof payload.name !== 'string' ||
    typeof payload.role !== 'string' ||
    typeof payload.expiresAt !== 'string'
  )
    throw new Error('无效的邀请预览')
  return payload as { email: string; name: string; role: string; expiresAt: string }
}

export async function acceptInvitation(input: { tenantId: string; token: string; password: string }) {
  const payload = unwrapPayload(
    await apiClient.post('/api/auth/invitations/accept', input, {
      needToken: false,
      encrypt: false,
      showError: false,
      cancelDuplicate: false,
    })
  )
  if (!isRecord(payload) || typeof payload.id !== 'string') throw new Error('无效的邀请接受响应')
  return payload as { id: string; tenantId: string; email: string }
}

export async function changeOwnPassword(input: { currentPassword: string; nextPassword: string }) {
  const payload = unwrapPayload(await apiClient.post('/api/auth/password', input, sessionHeaders()))
  if (!isRecord(payload) || payload.changed !== true) throw new Error('无效的改密响应')
  return { changed: true as const }
}

export async function unlockEnterpriseSession(password: string) {
  const payload = unwrapPayload(await apiClient.post('/api/auth/session/unlock', { password }, sessionHeaders()))
  if (!isRecord(payload) || payload.unlocked !== true) throw new Error('无效的解锁响应')
  return { unlocked: true as const }
}

export interface TotpStatus {
  enabled: boolean
  available: boolean
  recoveryCodesRemaining: number
}
export interface TotpSetup {
  secret: string
  uri: string
  expiresAt: number
}
const totpOptions = () => sessionHeaders()

export async function getTotpStatus(): Promise<TotpStatus> {
  const value = unwrapPayload(await apiClient.get('/api/auth/totp', {}, totpOptions()))
  if (
    !isRecord(value) ||
    typeof value.enabled !== 'boolean' ||
    typeof value.available !== 'boolean' ||
    typeof value.recoveryCodesRemaining !== 'number'
  )
    throw new Error('无效的验证器状态')
  return value as unknown as TotpStatus
}
export async function beginTotp(password: string): Promise<TotpSetup> {
  const value = unwrapPayload(await apiClient.post('/api/auth/totp/setup', { password }, totpOptions()))
  if (
    !isRecord(value) ||
    typeof value.secret !== 'string' ||
    typeof value.uri !== 'string' ||
    typeof value.expiresAt !== 'number'
  )
    throw new Error('无效的验证器绑定信息')
  return value as unknown as TotpSetup
}
export async function confirmTotp(code: string): Promise<string[]> {
  const value = unwrapPayload(await apiClient.post('/api/auth/totp/confirm', { code }, totpOptions()))
  if (!isRecord(value) || value.enabled !== true || !Array.isArray(value.recoveryCodes))
    throw new Error('无效的验证器启用结果')
  return value.recoveryCodes as string[]
}
export async function disableTotp(input: { password: string; totpCode?: string; recoveryCode?: string }) {
  const value = unwrapPayload(await apiClient.post('/api/auth/totp/disable', input, totpOptions()))
  if (!isRecord(value) || value.enabled !== false) throw new Error('无效的验证器停用结果')
}
export async function rotateTotpRecoveryCodes(input: {
  password: string
  totpCode?: string
  recoveryCode?: string
}): Promise<string[]> {
  const value = unwrapPayload(await apiClient.post('/api/auth/totp/recovery', input, totpOptions()))
  if (!isRecord(value) || !Array.isArray(value.recoveryCodes)) throw new Error('无效的恢复码更新结果')
  return value.recoveryCodes as string[]
}
