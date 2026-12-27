import { createHash, randomBytes, randomUUID } from 'node:crypto'
import { createRequire } from 'node:module'
import { crmDetail, crmMutation, crmRecord, listCrm, redactCrmRecord, type CrmResource } from './crm.mts'
import {
  POSTGRES_CRM_SCHEMA_VERSION,
  POSTGRES_SCHEMA_VERSION,
  verifyPostgresEnterpriseDatabase,
} from './postgres-schema.mts'
import { PostgresEnterpriseStore } from './postgres-store.mts'
import { customerExportQuery } from './customer-access.mts'
import {
  workflowList,
  workflowGet,
  createRequirementPlan,
  updateRequirementPlan,
  requirementHasTests,
  createTestTaskPlan,
  completeTestTaskPlan,
  updateRequirementFromTests,
  type WorkflowResource,
} from './mfe-workflow.mts'
import {
  base32,
  createRecoveryCodes,
  createTotpSecret,
  decryptTotpSecretWithKeys,
  encryptTotpSecret,
  matchTotp,
  otpauthUri,
  recoveryCodeHash,
} from './totp.mts'
import {
  canDelegateScope,
  scopeFor,
  scopedDecision,
  SCOPED_RESOURCES,
  type ResourceScopes,
  type ScopedResource,
} from '../../../packages/auth/src/accessDecision.ts'
import {
  BusinessError,
  fail,
  object,
  text,
  tenantId,
  email,
  password,
  onlyFields,
  parseAuditFilters,
  auditFilterSql,
  AUDIT_EXPORT_LIMIT,
  parseScopes,
  storedScopes,
  reviewerGroups,
  countReviewers,
  pendingAccessRequestSql,
  type ReviewerGroup,
  permits,
  canDelegate,
  hashPassword,
  verifyPassword,
  tokenHash,
  hashesEqual,
  type User,
  type Role,
  type Principal,
  type Resource,
} from './domain.mts'
import { redactAuditJson } from './audit-redact.mts'
import {
  ACCESS_NOTIFICATION_COPY,
  ACCESS_REQUEST_TTL_MS,
  ACCESS_STATUSES,
  isAccessRequestExpired,
  nextAccessExpiry,
  type AccessNotificationKind,
} from './access-lifecycle.mts'
import {
  canReviewWorkflow,
  defaultWorkflow,
  isAccessKind,
  parseOpportunityChange,
  parseWorkflowInput,
  recordWorkflowApproval,
  storedWorkflow,
  workflowComplete,
  type AccessKind,
  type AccessWorkflow,
  type OpportunitySnapshot,
} from './access-workflow.mts'
import {
  OIDC_STATE_TTL_MS,
  OidcIdentityProvider,
  authorizationUrl,
  createPkce,
  exchangeOidcCode,
  hashOidcState,
  resolveOidcConfig,
  verifyIdToken,
} from './oidc.mts'
import { auditEntryHash } from './audit-chain.mts'
import { assertPublicHttpsUrl } from './webhook.mts'
import {
  acceptInvitation,
  archiveAudit,
  assignDepartment,
  changeOwnPassword,
  completeTask,
  createContact,
  createDepartment,
  deleteDepartment,
  createInvitation,
  createRelation,
  createTask,
  downloadAttachment,
  exportCustomers,
  flushAuditWebhooks,
  getAuditWebhook,
  importCustomers,
  listAuditArchives,
  listContacts,
  listDepartmentMembers,
  listDepartments,
  listInvitations,
  listRelations,
  listTasks,
  mergeCustomers,
  offboardUser,
  parseAttachmentContent,
  previewInvitation,
  resetMemberTotp,
  revokeInvitation,
  saveAuditWebhook,
  updateDepartment,
  verifyTenantAuditChain,
} from './control-ops.mts'
import {
  assertImportPayload,
  authenticateScim,
  consumeApprovedExport,
  createScimGroup,
  createScimUser,
  createTransferRequest,
  decideTransferRequest,
  findOpenExportRequest,
  getScimStatus,
  getScimUser,
  issueScimToken,
  listScimGroups,
  listScimUsers,
  listTransferRequests,
  patchScimGroup,
  patchScimUser,
  revokeScimToken,
} from './directory-ops.mts'

const require = createRequire(import.meta.url)
const { currentRequestContext } = require('./request-context.cjs') as {
  currentRequestContext: () => { requestId?: string; ipAddress?: string; userAgent?: string }
}
const policies: Record<string, { permission?: string }> = require('../../../config/route-policy.json')
const permissionCatalog = new Set([
  ...Object.values(policies).flatMap((policy) => (policy.permission ? [policy.permission] : [])),
  ...['user', 'role'].flatMap((resource) =>
    ['create', 'read', 'update', 'delete'].map((action) => `${resource}:${action}`)
  ),
  'access:read',
  'access:approve',
  'crm:read',
  'crm:create',
  'crm:update',
  'crm:email',
  'crm:phone',
  'crm:amount',
  'crm:export',
  'crm:import',
  'mfe-requirement:read',
  'mfe-requirement:create',
  'mfe-requirement:update',
  'mfe-test:read',
  'mfe-test:create',
  'mfe-test:update',
  'assistant:read',
  'assistant:*',
  'notification:read',
  'notification:create',
  'notification:update',
  'notification:delete',
  'notification:export',
  'tenant:create',
  'tenant:update',
  'tenant:delete',
])
const reservedRole = 'tenant-admin'
type UserRow = User & { tenant_id: string; principal_id: string; password_hash: string | null }
type RoleRow = Omit<Role, 'permissions'> & { permissions: string }
type AccessStatus = (typeof ACCESS_STATUSES)[number]
type PasswordResetStatus = 'pending' | 'approved' | 'rejected' | 'stale'
type AccessRequestRow = {
  id: string
  tenant_id: string
  kind: AccessKind
  target_id: string
  actor_id: string
  actor_email: string
  before_json: string
  after_json: string
  affected_json: string
  reason: string
  fingerprint: string
  status: AccessStatus
  reviewer_id: string | null
  decision_reason: string | null
  created_at: string
  decided_at: string | null
  expires_at: string | null
  workflow_json: string
}
type PasswordResetRow = {
  id: string
  tenant_id: string
  user_id: string
  email: string
  name: string
  status: PasswordResetStatus
  reviewer_id: string | null
  decision_reason: string | null
  created_at: string
  decided_at: string | null
}
type NotificationRow = {
  id: string
  tenant_id: string
  recipient_id: string
  kind: string
  title: string
  body: string
  resource: string | null
  resource_id: string | null
  read: number
  created_at: string
}
type TotpRow = {
  principal_id: string
  secret_ciphertext: string
  enabled: number
  pending_expires_at: number | null
  last_used_step: number | null
}
type AffectedUsers = { count: number; digest: string; sample: Pick<User, 'id' | 'name' | 'email'>[] }
type AccessPreview = {
  kind: AccessKind
  targetId: string
  before: Role | User | OpportunitySnapshot
  after: Role | User | OpportunitySnapshot
  affected: AffectedUsers
  fingerprint: string
}
const publicUser = ({ id, name, email: address, role, status }: UserRow): User => ({
  id,
  name,
  email: address,
  role,
  status,
})
const publicRole = (row: RoleRow, scopes: ResourceScopes = {}): Role => ({
  ...row,
  permissions: JSON.parse(row.permissions) as string[],
  scopes,
})
const selects = {
  users: 'id,name,email,role,status',
  roles: 'id,name,code,permissions',
  audit:
    'id,actor,action,resource,"recordId",at,request_id AS "requestId",principal_id AS "principalId",ip_address AS "ipAddress",user_agent AS "userAgent",outcome,before_json AS "beforeJson",after_json AS "afterJson"',
}
const sorts = {
  users: ['name', 'email', 'status', 'id'],
  roles: ['name', 'code', 'id'],
  audit: ['at', 'actor', 'action', 'resource', 'id'],
}
const searchFields = {
  users: ['name', 'email', 'role'],
  roles: ['name', 'code'],
  audit: ['actor', 'action', 'resource', '"recordId"'],
}
const resourcePermission = { users: 'user', roles: 'role', audit: 'audit' }
const parseAuditJson = (value: unknown) => {
  if (value == null || value === '') return null
  if (typeof value !== 'string') return value
  try {
    return JSON.parse(value)
  } catch {
    return value
  }
}
const publicAudit = (row: Record<string, unknown>) => {
  const { beforeJson, afterJson, ...rest } = row
  return {
    ...rest,
    before: parseAuditJson(beforeJson),
    after: parseAuditJson(afterJson),
  }
}

export class PostgresEnterpriseService {
  store: PostgresEnterpriseStore
  sessionTtlMs: number
  idleTimeoutMs: number
  now: () => number
  totpKey?: Buffer
  totpPreviousKey?: Buffer
  oidc: OidcIdentityProvider
  private schemaVersion: number
  constructor(
    store: PostgresEnterpriseStore,
    {
      sessionTtlMs = 8 * 60 * 60 * 1000,
      idleTimeoutMs = 30 * 60 * 1000,
      now = Date.now,
      totpKey,
      totpPreviousKey,
      schemaVersion = POSTGRES_SCHEMA_VERSION,
      oidcEnv = process.env,
      oidcFetch = fetch,
    }: {
      sessionTtlMs?: number
      idleTimeoutMs?: number
      now?: () => number
      totpKey?: Buffer
      totpPreviousKey?: Buffer
      schemaVersion?: number
      oidcEnv?: NodeJS.ProcessEnv
      oidcFetch?: typeof fetch
    } = {}
  ) {
    if (!Number.isInteger(sessionTtlMs) || sessionTtlMs < 300_000 || sessionTtlMs > 7 * 24 * 60 * 60 * 1000)
      throw new Error('Session TTL must be between 5 minutes and 7 days')
    if (!Number.isInteger(idleTimeoutMs) || idleTimeoutMs < 60_000 || idleTimeoutMs > sessionTtlMs)
      throw new Error('Idle timeout must be between 1 minute and the session TTL')
    this.store = store
    this.schemaVersion = schemaVersion
    this.sessionTtlMs = sessionTtlMs
    this.idleTimeoutMs = idleTimeoutMs
    this.now = now
    if (totpKey && totpKey.length !== 32) throw new Error('TOTP encryption key must be 32 bytes')
    if (totpPreviousKey && totpPreviousKey.length !== 32)
      throw new Error('Previous TOTP encryption key must be 32 bytes')
    this.totpKey = totpKey
    this.totpPreviousKey = totpPreviousKey
    this.oidc = new OidcIdentityProvider(resolveOidcConfig(oidcEnv), oidcFetch)
  }
  private operationsReady() {
    return this.schemaVersion >= 11
  }
  private requireOperations() {
    if (!this.operationsReady()) return fail(409, 'schema_upgrade_required')
  }
  private selectColumns(resource: Resource) {
    if (resource === 'users' && this.operationsReady())
      return 'id,name,email,role,status,department_id AS "departmentId"'
    return selects[resource]
  }
  private oidcReady() {
    return this.schemaVersion >= 7
  }
  async ensureReady() {
    const stored = await this.store.one<TotpRow>('SELECT * FROM totp_credentials LIMIT 1')
    if (stored && !this.totpKey) throw new Error('ENTERPRISE_TOTP_KEY is required for stored authenticators')
    if (stored && this.totpKey) {
      try {
        decryptTotpSecretWithKeys(stored.secret_ciphertext, this.totpKey, stored.principal_id, this.totpPreviousKey)
      } catch {
        throw new Error('ENTERPRISE_TOTP_KEY cannot decrypt stored authenticators')
      }
    }
  }
  private sessionAuditReady() {
    return this.schemaVersion >= 6
  }
  private async audit(
    principal: Pick<Principal, 'tenantId' | 'user'> & { principalId?: string },
    action: string,
    resource: string,
    id: string,
    extra: { outcome?: string; before?: unknown; after?: unknown } = {}
  ) {
    const context = currentRequestContext()
    // Serialize audit sequence allocation so polling cannot skip a later commit.
    await this.store.query('SELECT pg_advisory_xact_lock(70618352)')
    if (!this.sessionAuditReady()) {
      await this.store.run(
        'INSERT INTO audit (id,tenant_id,actor,action,resource,"recordId",at) VALUES (?,?,?,?,?,?,?)',
        randomUUID(),
        principal.tenantId,
        principal.user.email,
        action,
        resource,
        id,
        new Date(this.now()).toISOString()
      )
      return
    }
    const auditId = randomUUID()
    const at = new Date(this.now()).toISOString()
    const beforeJson = redactAuditJson(extra.before)
    const afterJson = redactAuditJson(extra.after)
    if (!this.operationsReady()) {
      await this.store.run(
        `INSERT INTO audit
          (id,tenant_id,actor,action,resource,"recordId",at,request_id,principal_id,ip_address,user_agent,outcome,before_json,after_json)
         VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
        auditId,
        principal.tenantId,
        principal.user.email,
        action,
        resource,
        id,
        at,
        context.requestId ?? null,
        principal.principalId ?? null,
        context.ipAddress ?? null,
        context.userAgent ?? null,
        extra.outcome ?? 'success',
        beforeJson,
        afterJson
      )
      return
    }
    const payload = {
      id: auditId,
      tenantId: principal.tenantId,
      actor: principal.user.email,
      action,
      resource,
      recordId: id,
      at,
      requestId: context.requestId ?? null,
      principalId: principal.principalId ?? null,
      ipAddress: context.ipAddress ?? null,
      userAgent: context.userAgent ?? null,
      outcome: extra.outcome ?? 'success',
      beforeJson,
      afterJson,
    }
    const head = await this.store.one<{ entry_hash: string }>(
      'SELECT entry_hash FROM audit_chain_heads WHERE tenant_id=?',
      principal.tenantId
    )
    const previous = head?.entry_hash ?? ''
    const entry = auditEntryHash(previous, payload)
    await this.store.run(
      `INSERT INTO audit
        (id,tenant_id,actor,action,resource,"recordId",at,request_id,principal_id,ip_address,user_agent,outcome,before_json,after_json,prev_hash,entry_hash)
       VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
      auditId,
      principal.tenantId,
      principal.user.email,
      action,
      resource,
      id,
      at,
      payload.requestId,
      payload.principalId,
      payload.ipAddress,
      payload.userAgent,
      payload.outcome,
      beforeJson,
      afterJson,
      previous,
      entry
    )
    await this.store.run(
      `INSERT INTO audit_chain_heads (tenant_id,entry_hash,audit_id) VALUES (?,?,?)
       ON CONFLICT (tenant_id) DO UPDATE SET entry_hash=excluded.entry_hash,audit_id=excluded.audit_id`,
      principal.tenantId,
      entry,
      auditId
    )
    const hook = await this.store.one<{ enabled: number }>(
      'SELECT enabled FROM audit_webhooks WHERE tenant_id=?',
      principal.tenantId
    )
    if (hook?.enabled) {
      await this.store.run(
        `INSERT INTO audit_webhook_outbox (id,tenant_id,audit_id,payload_json,status,attempts,created_at)
         VALUES (?,?,?,?,'pending',0,?)`,
        randomUUID(),
        principal.tenantId,
        auditId,
        JSON.stringify(payload),
        at
      )
    }
  }
  async auditDenied(principal: Principal, action: string, resource: string, id: string) {
    await this.audit(principal, action, resource, id, { outcome: 'denied' })
  }
  private async roleScopes(tenant: string, code: string): Promise<ResourceScopes> {
    const row = await this.store.one<{ scopes: string }>(
      'SELECT scopes FROM role_scopes WHERE tenant_id=? AND role_code=?',
      tenant,
      code
    )
    return storedScopes(row?.scopes)
  }
  private async publicRole(tenant: string, row: RoleRow): Promise<Role> {
    return publicRole(row, await this.roleScopes(tenant, row.code))
  }
  private async saveScopes(tenant: string, code: string, scopes: ResourceScopes) {
    await this.store.run(
      `INSERT INTO role_scopes (tenant_id,role_code,scopes) VALUES (?,?,?)
       ON CONFLICT(tenant_id,role_code) DO UPDATE SET scopes=excluded.scopes`,
      tenant,
      code,
      JSON.stringify(scopes)
    )
  }
  private canDelegateRole(actor: Principal, role: Pick<Role, 'permissions' | 'scopes'>): boolean {
    return (
      canDelegate(actor.role.permissions, role.permissions) &&
      SCOPED_RESOURCES.every((resource) =>
        canDelegateScope(scopeFor(actor.role.scopes, resource), scopeFor(role.scopes, resource))
      )
    )
  }
  /** Explicit operator provisioning, never automatic startup seeds or public tenant registration. */
  async bootstrap(value: unknown) {
    const input = object(value)
    onlyFields(input, ['tenantId', 'tenantName', 'name', 'email', 'password'])
    const id = tenantId(input.tenantId),
      name = text(input.name, 'name'),
      address = email(input.email)
    const tenantName = text(input.tenantName, 'tenant_name')
    const hash = await hashPassword(password(input.password))
    return await this.store.transaction(async () => {
      if (await this.store.one('SELECT id FROM tenants WHERE id=?', id)) fail(409, 'tenant_exists')
      await this.store.run('INSERT INTO tenants VALUES (?,?,?)', id, tenantName, 'active')
      await this.store.run(
        'INSERT INTO roles VALUES (?,?,?,?,?)',
        randomUUID(),
        id,
        '租户管理员',
        reservedRole,
        '["*:*"]'
      )
      const user: User = { id: randomUUID(), name, email: address, role: reservedRole, status: 'active' }
      const principalId = randomUUID()
      await this.store.run(
        'INSERT INTO principals (id,created_at) VALUES (?,?)',
        principalId,
        new Date(this.now()).toISOString()
      )
      await this.store.run(
        'INSERT INTO users (id,tenant_id,name,email,role,status,password_hash,principal_id) VALUES (?,?,?,?,?,?,?,?)',
        user.id,
        id,
        name,
        address,
        user.role,
        user.status,
        hash,
        principalId
      )
      await this.audit({ tenantId: id, user }, 'bootstrap', 'tenants', id)
      return user
    })
  }
  /** Operator-only provisioning, never exposed as an HTTP route. */
  async grantPlatformAdmin(value: unknown, address: unknown) {
    const id = tenantId(value)
    const account = email(address)
    return await this.store.transaction(async () => {
      const row = await this.store.one<UserRow>(
        "SELECT * FROM users WHERE tenant_id=? AND email=? AND role=? AND status='active'",
        id,
        account,
        reservedRole
      )
      if (!row) return fail(404, 'tenant_admin_not_found')
      const changed = await this.store.run(
        'INSERT INTO platform_admins (principal_id,granted_at) VALUES (?,?) ON CONFLICT DO NOTHING',
        row.principal_id,
        new Date(this.now()).toISOString()
      )
      if (changed.changes)
        await this.audit(
          { tenantId: id, user: publicUser(row) },
          'platform_admin_grant',
          'principals',
          row.principal_id
        )
      return row.principal_id
    })
  }
  async revokePlatformAdmin(value: unknown, address: unknown) {
    const id = tenantId(value)
    const account = email(address)
    return await this.store.transaction(async () => {
      const row = await this.store.one<UserRow>(
        'SELECT * FROM users WHERE tenant_id=? AND email=? AND role=?',
        id,
        account,
        reservedRole
      )
      if (
        !row ||
        !(await this.store.one('SELECT principal_id FROM platform_admins WHERE principal_id=?', row.principal_id))
      )
        return fail(404, 'platform_admin_not_found')
      const remaining = await this.store.one<{ principal_id: string }>(
        `SELECT p.principal_id FROM platform_admins p
         WHERE p.principal_id<>? AND EXISTS (
           SELECT 1 FROM users u JOIN tenants t ON t.id=u.tenant_id
           WHERE u.principal_id=p.principal_id AND u.status='active' AND t.status='active'
         ) LIMIT 1`,
        row.principal_id
      )
      if (!remaining) return fail(409, 'last_platform_admin')
      await this.store.run('DELETE FROM platform_admins WHERE principal_id=?', row.principal_id)
      await this.audit({ tenantId: id, user: publicUser(row) }, 'platform_admin_revoke', 'principals', row.principal_id)
      await this.store.run(
        'DELETE FROM sessions WHERE user_id IN (SELECT id FROM users WHERE principal_id=?)',
        row.principal_id
      )
      return row.principal_id
    })
  }
  async login(value: unknown) {
    const input = object(value)
    onlyFields(input, ['tenantId', 'email', 'password', 'totpCode', 'recoveryCode'])
    const id = tenantId(input.tenantId),
      address = email(input.email)
    const suppliedPassword =
      typeof input.password === 'string' && input.password.length <= 256
        ? input.password
        : fail(400, 'invalid_password')
    const initial = await this.store.one<UserRow>('SELECT * FROM users WHERE tenant_id=? AND email=?', id, address)
    const valid = await verifyPassword(suppliedPassword, initial?.password_hash ?? null)
    if (valid && initial && (input.totpCode !== undefined || input.recoveryCode !== undefined)) {
      const credential = await this.store.one<TotpRow>(
        'SELECT * FROM totp_credentials WHERE principal_id=?',
        initial.principal_id
      )
      if (credential?.enabled) await this.chargeSecondFactor(initial.principal_id)
    }
    return await this.store.transaction(async () => {
      const user = await this.store.one<UserRow>('SELECT * FROM users WHERE tenant_id=? AND email=?', id, address)
      const tenant = await this.store.one<{ status: string }>('SELECT status FROM tenants WHERE id=?', id)
      if (
        !valid ||
        !user ||
        user.status !== 'active' ||
        tenant?.status !== 'active' ||
        user.principal_id !== initial?.principal_id ||
        user.password_hash !== initial?.password_hash
      )
        return fail(401, 'invalid_credentials')
      const authenticator = await this.store.one<TotpRow>(
        'SELECT * FROM totp_credentials WHERE principal_id=?',
        user.principal_id
      )
      let usedRecovery = false
      if (authenticator?.enabled) {
        if (input.totpCode === undefined && input.recoveryCode === undefined) return { totpRequired: true as const }
        usedRecovery =
          (await this.consumeSecondFactor(authenticator, input.totpCode, input.recoveryCode)) === 'recovery'
        await this.clearSecondFactorLimit(user.principal_id)
      } else if (input.totpCode !== undefined || input.recoveryCode !== undefined) {
        return fail(400, 'totp_not_enabled')
      }
      const token = randomBytes(32).toString('base64url'),
        csrfToken = randomBytes(32).toString('base64url'),
        sessionId = randomUUID(),
        now = this.now(),
        expiresAt = now + this.sessionTtlMs
      const context = currentRequestContext()
      await this.store.run('DELETE FROM sessions WHERE expires_at<=?', now)
      // Bound active session count for one account; oldest sessions lose access immediately.
      await this.store.run(
        'DELETE FROM sessions WHERE hash IN (SELECT hash FROM sessions WHERE tenant_id=? AND user_id=? ORDER BY expires_at DESC OFFSET 9)',
        id,
        user.id
      )
      if (this.sessionAuditReady())
        await this.store.run(
          `INSERT INTO sessions
            (hash,tenant_id,user_id,expires_at,id,csrf_hash,created_at,last_seen_at,ip_address,user_agent)
           VALUES (?,?,?,?,?,?,?,?,?,?)`,
          tokenHash(token),
          id,
          user.id,
          expiresAt,
          sessionId,
          tokenHash(csrfToken),
          now,
          now,
          context.ipAddress ?? null,
          context.userAgent ?? null
        )
      else
        await this.store.run(
          'INSERT INTO sessions (hash,tenant_id,user_id,expires_at) VALUES (?,?,?,?)',
          tokenHash(token),
          id,
          user.id,
          expiresAt
        )
      await this.audit({ tenantId: id, user, principalId: user.principal_id }, 'login', 'sessions', user.id)
      if (usedRecovery)
        await this.audit(
          { tenantId: id, user, principalId: user.principal_id },
          'totp_recovery_login',
          'authenticators',
          user.principal_id
        )
      return { token, csrfToken, sessionId, tenantId: id, expiresAt, user: publicUser(user) }
    })
  }
  /** One atomic charge across all serverless instances; rejected attempts remain charged. */
  async chargeLoginLimit(clientKey: string, limit = 20) {
    const now = this.now()
    const key = createHash('sha256').update(clientKey).digest('hex')
    const row = await this.store.one<{ attempts: number; window_started_at: number }>(
      `INSERT INTO login_rate_limits (client_key,window_started_at,attempts) VALUES (?,?,1)
       ON CONFLICT (client_key) DO UPDATE SET
         attempts=CASE WHEN ?-login_rate_limits.window_started_at>=600000 THEN 1
           ELSE login_rate_limits.attempts+1 END,
         window_started_at=CASE WHEN ?-login_rate_limits.window_started_at>=600000 THEN ?
           ELSE login_rate_limits.window_started_at END
       RETURNING attempts,window_started_at`,
      key,
      now,
      now,
      now,
      now
    )
    if (!row) throw new Error('Rate limit charge failed')
    if (row.attempts > limit) return fail(429, 'login_rate_limited')
  }
  /** Shared anonymous search quota. A database failure must deny the upstream call. */
  async chargeDemoSearchLimit(clientIp: string) {
    await this.store.transaction(async () => {
      const now = this.now()
      const key = createHash('sha256').update('public-tavily-global').digest('hex')
      const row = await this.store.one<{ attempts: number }>(
        `INSERT INTO login_rate_limits (client_key,window_started_at,attempts) VALUES (?,?,1)
       ON CONFLICT (client_key) DO UPDATE SET
         attempts=CASE WHEN ?-login_rate_limits.window_started_at>=86400000 THEN 1
           ELSE login_rate_limits.attempts+1 END,
         window_started_at=CASE WHEN ?-login_rate_limits.window_started_at>=86400000 THEN ?
           ELSE login_rate_limits.window_started_at END
       RETURNING attempts`,
        key,
        now,
        now,
        now,
        now
      )
      if (!row) throw new Error('Demo search quota charge failed')
      if (row.attempts > 30) return fail(429, 'tavily_quota_exceeded')
      await this.chargeLoginLimit(`public-tavily-ip:${clientIp}`, 5)
    })
  }
  /** Durable per-account limit; failed OTP transactions cannot roll back this charge. */
  private async chargeSecondFactor(principalId: string) {
    await this.store.transaction(async () => {
      const row = await this.store.one<{ window_started_at: number; attempts: number }>(
        'SELECT window_started_at,attempts FROM totp_rate_limits WHERE principal_id=?',
        principalId
      )
      const now = this.now()
      if (!row || now - row.window_started_at >= 10 * 60_000) {
        await this.store.run(
          `INSERT INTO totp_rate_limits (principal_id,window_started_at,attempts) VALUES (?,?,1)
           ON CONFLICT(principal_id) DO UPDATE SET window_started_at=excluded.window_started_at,attempts=1`,
          principalId,
          now
        )
      } else {
        if (row.attempts >= 10) return fail(429, 'totp_rate_limited')
        await this.store.run('UPDATE totp_rate_limits SET attempts=attempts+1 WHERE principal_id=?', principalId)
      }
    })
  }
  private async clearSecondFactorLimit(principalId: string) {
    await this.store.run('DELETE FROM totp_rate_limits WHERE principal_id=?', principalId)
  }
  private requireTotpKey(): Buffer {
    return this.totpKey ?? fail(503, 'totp_unavailable')
  }
  private async decryptStoredTotp(row: TotpRow): Promise<Buffer> {
    const key = this.requireTotpKey()
    const opened = decryptTotpSecretWithKeys(row.secret_ciphertext, key, row.principal_id, this.totpPreviousKey)
    if (opened.rotated) {
      await this.store.run(
        'UPDATE totp_credentials SET secret_ciphertext=? WHERE principal_id=?',
        encryptTotpSecret(opened.secret, key, row.principal_id),
        row.principal_id
      )
    }
    return opened.secret
  }
  private async consumeSecondFactor(
    row: TotpRow,
    totpCode: unknown,
    recoveryCode: unknown
  ): Promise<'totp' | 'recovery'> {
    if (totpCode !== undefined && recoveryCode !== undefined) return fail(400, 'multiple_second_factors')
    if (totpCode !== undefined) {
      const secret = await this.decryptStoredTotp(row)
      const step = matchTotp(secret, totpCode, this.now())
      if (step === null || (row.last_used_step !== null && step <= row.last_used_step))
        return fail(401, 'invalid_second_factor')
      await this.store.run('UPDATE totp_credentials SET last_used_step=? WHERE principal_id=?', step, row.principal_id)
      return 'totp'
    }
    const hash = recoveryCodeHash(row.principal_id, recoveryCode)
    if (!hash) return fail(401, 'invalid_second_factor')
    const removed = await this.store.run(
      'DELETE FROM totp_recovery_codes WHERE principal_id=? AND code_hash=?',
      row.principal_id,
      hash
    )
    if (!removed.changes) return fail(401, 'invalid_second_factor')
    return 'recovery'
  }
  private async checkCurrentPassword(principal: Principal, value: unknown): Promise<string> {
    const supplied = typeof value === 'string' && value.length <= 256 ? value : fail(400, 'invalid_password')
    const row = await this.store.one<UserRow>(
      'SELECT * FROM users WHERE tenant_id=? AND id=?',
      principal.tenantId,
      principal.user.id
    )
    if (!(await verifyPassword(supplied, row?.password_hash ?? null))) return fail(401, 'invalid_credentials')
    return row!.password_hash!
  }
  private async reauthenticate(principal: Principal, expectedHash: string): Promise<Principal> {
    const actor = await this.authenticateHash(principal.sessionHash)
    const row = await this.store.one<UserRow>(
      'SELECT * FROM users WHERE tenant_id=? AND id=?',
      actor.tenantId,
      actor.user.id
    )
    if (
      actor.principalId !== principal.principalId ||
      actor.user.id !== principal.user.id ||
      row?.password_hash !== expectedHash
    )
      return fail(401, 'invalid_credentials')
    return actor
  }
  private async revokeOtherPrincipalSessions(principal: Principal) {
    await this.store.run(
      `DELETE FROM sessions WHERE hash<>? AND EXISTS (
         SELECT 1 FROM users u WHERE u.tenant_id=sessions.tenant_id AND u.id=sessions.user_id AND u.principal_id=?
       )`,
      principal.sessionHash,
      principal.principalId
    )
  }
  private async saveRecoveryCodes(principalId: string): Promise<string[]> {
    await this.store.run('DELETE FROM totp_recovery_codes WHERE principal_id=?', principalId)
    const codes = createRecoveryCodes()
    const createdAt = new Date(this.now()).toISOString()
    for (const code of codes)
      await this.store.run(
        'INSERT INTO totp_recovery_codes (principal_id,code_hash,created_at) VALUES (?,?,?)',
        principalId,
        recoveryCodeHash(principalId, code)!,
        createdAt
      )
    return codes
  }
  async totpStatus(principal: Principal) {
    const actor = await this.authenticateHash(principal.sessionHash)
    const row = await this.store.one<TotpRow>('SELECT * FROM totp_credentials WHERE principal_id=?', actor.principalId)
    const remaining = row?.enabled
      ? ((
          await this.store.one<{ count: number }>(
            'SELECT COUNT(*) AS count FROM totp_recovery_codes WHERE principal_id=?',
            actor.principalId
          )
        )?.count ?? 0)
      : 0
    return { enabled: Boolean(row?.enabled), available: Boolean(this.totpKey), recoveryCodesRemaining: remaining }
  }
  async beginTotp(principal: Principal, value: unknown) {
    const input = object(value)
    onlyFields(input, ['password'])
    const key = this.requireTotpKey()
    const expectedHash = await this.checkCurrentPassword(principal, input.password)
    return await this.store.transaction(async () => {
      const actor = await this.reauthenticate(principal, expectedHash)
      const previous = await this.store.one<TotpRow>(
        'SELECT * FROM totp_credentials WHERE principal_id=?',
        actor.principalId
      )
      if (previous?.enabled) return fail(409, 'totp_already_enabled')
      const secret = createTotpSecret()
      const cipher = encryptTotpSecret(secret, key, actor.principalId)
      const expiresAt = this.now() + 10 * 60_000
      await this.store.run(
        `INSERT INTO totp_credentials
         (principal_id,secret_ciphertext,enabled,pending_expires_at,last_used_step,created_at,enabled_at)
         VALUES (?,?,0,?,NULL,?,NULL)
         ON CONFLICT(principal_id) DO UPDATE SET
           secret_ciphertext=excluded.secret_ciphertext,pending_expires_at=excluded.pending_expires_at,
           last_used_step=NULL,created_at=excluded.created_at`,
        actor.principalId,
        cipher,
        expiresAt,
        new Date(this.now()).toISOString()
      )
      await this.audit(actor, 'totp_setup', 'authenticators', actor.principalId)
      const encoded = base32(secret)
      return { secret: encoded, uri: otpauthUri(actor.user.email, encoded), expiresAt }
    })
  }
  async confirmTotp(principal: Principal, value: unknown) {
    const input = object(value)
    onlyFields(input, ['code'])
    await this.chargeSecondFactor(principal.principalId)
    return await this.store.transaction(async () => {
      const actor = await this.authenticateHash(principal.sessionHash)
      const row = await this.store.one<TotpRow>(
        'SELECT * FROM totp_credentials WHERE principal_id=?',
        actor.principalId
      )
      if (!row || row.enabled) return fail(409, 'totp_setup_required')
      if (row.pending_expires_at === null || row.pending_expires_at <= this.now())
        return fail(409, 'totp_setup_expired')
      const secret = await this.decryptStoredTotp(row)
      const step = matchTotp(secret, input.code, this.now())
      if (step === null) return fail(401, 'invalid_second_factor')
      await this.store.run(
        `UPDATE totp_credentials SET enabled=1,pending_expires_at=NULL,last_used_step=?,enabled_at=?
         WHERE principal_id=?`,
        step,
        new Date(this.now()).toISOString(),
        actor.principalId
      )
      const recoveryCodes = await this.saveRecoveryCodes(actor.principalId)
      await this.clearSecondFactorLimit(actor.principalId)
      await this.revokeOtherPrincipalSessions(actor)
      await this.audit(actor, 'totp_enable', 'authenticators', actor.principalId)
      return { enabled: true, recoveryCodes }
    })
  }
  async disableTotp(principal: Principal, value: unknown) {
    const input = object(value)
    onlyFields(input, ['password', 'totpCode', 'recoveryCode'])
    const expectedHash = await this.checkCurrentPassword(principal, input.password)
    await this.chargeSecondFactor(principal.principalId)
    return await this.store.transaction(async () => {
      const actor = await this.reauthenticate(principal, expectedHash)
      const row = await this.store.one<TotpRow>(
        'SELECT * FROM totp_credentials WHERE principal_id=?',
        actor.principalId
      )
      if (!row?.enabled) return fail(409, 'totp_not_enabled')
      await this.consumeSecondFactor(row, input.totpCode, input.recoveryCode)
      await this.store.run('DELETE FROM totp_recovery_codes WHERE principal_id=?', actor.principalId)
      await this.store.run('DELETE FROM totp_credentials WHERE principal_id=?', actor.principalId)
      await this.clearSecondFactorLimit(actor.principalId)
      await this.revokeOtherPrincipalSessions(actor)
      await this.audit(actor, 'totp_disable', 'authenticators', actor.principalId)
      return { enabled: false }
    })
  }
  async rotateTotpRecoveryCodes(principal: Principal, value: unknown) {
    const input = object(value)
    onlyFields(input, ['password', 'totpCode', 'recoveryCode'])
    const expectedHash = await this.checkCurrentPassword(principal, input.password)
    await this.chargeSecondFactor(principal.principalId)
    return await this.store.transaction(async () => {
      const actor = await this.reauthenticate(principal, expectedHash)
      const row = await this.store.one<TotpRow>(
        'SELECT * FROM totp_credentials WHERE principal_id=?',
        actor.principalId
      )
      if (!row?.enabled) return fail(409, 'totp_not_enabled')
      await this.consumeSecondFactor(row, input.totpCode, input.recoveryCode)
      const recoveryCodes = await this.saveRecoveryCodes(actor.principalId)
      await this.clearSecondFactorLimit(actor.principalId)
      await this.audit(actor, 'totp_recovery_rotate', 'authenticators', actor.principalId)
      return { recoveryCodes }
    })
  }
  private async authenticateHash(hash: string): Promise<Principal> {
    const now = this.now()
    const session = await this.store.one<{
      tenant_id: string
      user_id: string
      principal_id: string
      id: string | null
      csrf_hash: string | null
      last_seen_at: number | null
      created_at: number | null
      expires_at: number
    }>(
      this.sessionAuditReady()
        ? `SELECT s.tenant_id,s.user_id,u.principal_id,s.id,s.csrf_hash,s.last_seen_at,s.created_at,s.expires_at
           FROM sessions s JOIN users u ON u.tenant_id=s.tenant_id AND u.id=s.user_id
           WHERE s.hash=? AND s.expires_at>?`
        : `SELECT s.tenant_id,s.user_id,u.principal_id,NULL AS id,NULL AS csrf_hash,NULL AS last_seen_at,NULL AS created_at,s.expires_at
           FROM sessions s JOIN users u ON u.tenant_id=s.tenant_id AND u.id=s.user_id
           WHERE s.hash=? AND s.expires_at>?`,
      hash,
      now
    )
    if (!session) return fail(401, 'session_expired')
    const lastSeen = Number(session.last_seen_at ?? session.created_at ?? session.expires_at)
    if (this.sessionAuditReady() && now - lastSeen > this.idleTimeoutMs) {
      await this.store.run('DELETE FROM sessions WHERE hash=?', hash)
      return fail(401, 'session_expired')
    }
    const user = await this.store.one<UserRow>(
      'SELECT * FROM users WHERE tenant_id=? AND id=?',
      session.tenant_id,
      session.user_id
    )
    const tenant = await this.store.one<{ status: string }>('SELECT status FROM tenants WHERE id=?', session.tenant_id)
    if (!user || user.status !== 'active' || tenant?.status !== 'active') return fail(401, 'session_revoked')
    const expiresAt = Number(session.expires_at)
    const nextExpiry = expiresAt - now < this.sessionTtlMs / 2 ? now + this.sessionTtlMs : expiresAt
    if (this.sessionAuditReady())
      await this.store.run('UPDATE sessions SET last_seen_at=?,expires_at=? WHERE hash=?', now, nextExpiry, hash)
    else if (nextExpiry !== expiresAt)
      await this.store.run('UPDATE sessions SET expires_at=? WHERE hash=?', nextExpiry, hash)
    return {
      principalId: session.principal_id,
      tenantId: session.tenant_id,
      user: publicUser(user),
      role: await this.role(session.tenant_id, user.role),
      sessionHash: hash,
      sessionId: session.id ?? undefined,
      csrfHash: session.csrf_hash,
      departmentId: this.operationsReady()
        ? ((user as UserRow & { department_id?: string | null }).department_id ?? null)
        : null,
    }
  }
  assertCsrf(principal: Principal, csrfToken: unknown) {
    if (typeof csrfToken !== 'string' || !csrfToken || !principal.csrfHash) return fail(403, 'csrf_required')
    if (!hashesEqual(tokenHash(csrfToken), principal.csrfHash)) return fail(403, 'csrf_invalid')
  }
  csrfMatches(principal: Principal, csrfToken: unknown) {
    return (
      typeof csrfToken === 'string' &&
      !!csrfToken &&
      !!principal.csrfHash &&
      hashesEqual(tokenHash(csrfToken), principal.csrfHash)
    )
  }
  async rotateCsrf(principal: Principal) {
    const csrfToken = randomBytes(32).toString('base64url')
    await this.store.run('UPDATE sessions SET csrf_hash=? WHERE hash=?', tokenHash(csrfToken), principal.sessionHash)
    return csrfToken
  }
  async sessionExpiresAt(principal: Principal) {
    const row = await this.store.one<{ expires_at: number }>(
      'SELECT expires_at FROM sessions WHERE hash=?',
      principal.sessionHash
    )
    if (!row) return fail(401, 'session_expired')
    return Number(row.expires_at)
  }
  async listSessions(principal: Principal) {
    const actor = await this.authenticateHash(principal.sessionHash)
    const rows = await this.store.all<{
      id: string
      createdAt: number
      lastSeenAt: number
      expiresAt: number
      ipAddress: string | null
      userAgent: string | null
      current: boolean | number
    }>(
      `SELECT id,created_at AS "createdAt",last_seen_at AS "lastSeenAt",expires_at AS "expiresAt",
              ip_address AS "ipAddress",user_agent AS "userAgent",
              CASE WHEN hash=? THEN true ELSE false END AS current
       FROM sessions WHERE tenant_id=? AND user_id=? AND expires_at>?
       ORDER BY last_seen_at DESC, id ASC`,
      actor.sessionHash,
      actor.tenantId,
      actor.user.id,
      this.now()
    )
    return rows.map((row) => ({ ...row, current: Boolean(row.current) }))
  }
  async revokeSession(principal: Principal, sessionId: string) {
    const actor = await this.authenticateHash(principal.sessionHash)
    const row = await this.store.one<{ hash: string }>(
      'SELECT hash FROM sessions WHERE id=? AND tenant_id=? AND user_id=?',
      sessionId,
      actor.tenantId,
      actor.user.id
    )
    if (!row) return fail(404, 'session_not_found')
    await this.store.transaction(async () => {
      await this.store.run('DELETE FROM sessions WHERE hash=?', row.hash)
      await this.audit(actor, 'session_revoke', 'sessions', sessionId)
    })
  }
  async refreshSession(principal: Principal) {
    const actor = await this.authenticateHash(principal.sessionHash)
    const token = randomBytes(32).toString('base64url')
    const csrfToken = randomBytes(32).toString('base64url')
    const now = this.now()
    const expiresAt = now + this.sessionTtlMs
    await this.store.transaction(async () => {
      await this.store.run(
        'UPDATE sessions SET hash=?,csrf_hash=?,expires_at=?,last_seen_at=? WHERE hash=?',
        tokenHash(token),
        tokenHash(csrfToken),
        expiresAt,
        now,
        actor.sessionHash
      )
      await this.audit(actor, 'session_refresh', 'sessions', actor.sessionId ?? actor.user.id)
    })
    return {
      token,
      csrfToken,
      sessionId: actor.sessionId,
      tenantId: actor.tenantId,
      expiresAt,
      user: actor.user,
    }
  }
  async authenticate(token: unknown, requestedTenant?: unknown): Promise<Principal> {
    if (typeof token !== 'string' || !/^[A-Za-z0-9_-]{43}$/.test(token)) return fail(401, 'unauthorized')
    const principal = await this.authenticateHash(tokenHash(token))
    if (requestedTenant !== undefined && requestedTenant !== principal.tenantId) fail(403, 'tenant_mismatch')
    return principal
  }
  /** Revalidate long-lived transports against the live session and the tenant captured at upgrade time. */
  async authenticateSession(
    sessionHash: string,
    expectedTenantId: string,
    expectedPrincipalId: string
  ): Promise<Principal> {
    const principal = await this.authenticateHash(sessionHash)
    if (principal.tenantId !== expectedTenantId || principal.principalId !== expectedPrincipalId)
      return fail(401, 'session_identity_changed')
    return principal
  }
  async issueEventTicket(principal: Principal) {
    const now = this.now()
    const ticket = randomBytes(32).toString('base64url')
    const expiresAt = now + 30_000
    return this.store.transaction(async () => {
      const available = await this.store.one<{ name: string | null }>(
        "SELECT to_regclass('event_tickets')::text AS name"
      )
      if (!available?.name) return fail(503, 'events_not_configured')
      const session = await this.store.one<{ hash: string }>(
        'SELECT hash FROM sessions WHERE hash=? AND expires_at>? FOR UPDATE',
        principal.sessionHash,
        now
      )
      if (!session) return fail(401, 'session_expired')
      const limit = await this.store.one<{ window_started_at: number; attempts: number }>(
        'SELECT window_started_at,attempts FROM event_ticket_limits WHERE session_hash=?',
        principal.sessionHash
      )
      if (limit && now - limit.window_started_at < 60_000 && limit.attempts >= 30)
        return fail(429, 'event_ticket_rate_limited')
      if (!limit || now - limit.window_started_at >= 60_000) {
        await this.store.run(
          `INSERT INTO event_ticket_limits (session_hash,window_started_at,attempts) VALUES (?,?,1)
           ON CONFLICT(session_hash) DO UPDATE SET window_started_at=excluded.window_started_at,attempts=1`,
          principal.sessionHash,
          now
        )
      } else {
        await this.store.run(
          'UPDATE event_ticket_limits SET attempts=attempts+1 WHERE session_hash=?',
          principal.sessionHash
        )
      }
      await this.store.run('DELETE FROM event_tickets WHERE expires_at<=?', now)
      await this.store.run(
        'INSERT INTO event_tickets (hash,session_hash,tenant_id,principal_id,expires_at) VALUES (?,?,?,?,?)',
        createHash('sha256').update(ticket).digest('hex'),
        principal.sessionHash,
        principal.tenantId,
        principal.principalId,
        expiresAt
      )
      return { ticket, expiresAt, path: '/api/resource-stream' }
    })
  }
  async consumeEventTicket(ticket: unknown) {
    if (typeof ticket !== 'string' || !/^[A-Za-z0-9_-]{43}$/.test(ticket)) return null
    const row = await this.store.one<{ session_hash: string; tenant_id: string; principal_id: string }>(
      `DELETE FROM event_tickets WHERE hash=? AND expires_at>? RETURNING session_hash,tenant_id,principal_id`,
      createHash('sha256').update(ticket).digest('hex'),
      this.now()
    )
    if (!row) return null
    const principal = await this.authenticateSession(row.session_hash, row.tenant_id, row.principal_id)
    return principal
  }
  async listTenants(principal: Principal) {
    return await this.store.all<{ id: string; name: string }>(
      `SELECT t.id,t.name FROM tenant_memberships m
       JOIN tenants t ON t.id=m.tenant_id
       JOIN users u ON u.tenant_id=m.tenant_id AND u.id=m.user_id AND u.principal_id=m.principal_id
       WHERE m.principal_id=? AND t.status='active' AND u.status='active'
       ORDER BY lower(t.name),t.id`,
      principal.principalId
    )
  }
  private async isPlatformAdmin(principal: Principal): Promise<boolean> {
    return Boolean(
      await this.store.one('SELECT principal_id FROM platform_admins WHERE principal_id=?', principal.principalId)
    )
  }
  private async requirePlatformAdmin(principal: Principal): Promise<Principal> {
    const actor = await this.authenticateHash(principal.sessionHash)
    if (actor.principalId !== principal.principalId || !(await this.isPlatformAdmin(actor)))
      return fail(403, 'platform_admin_required')
    return actor
  }
  private async tenantRecord(id: string) {
    const row = await this.store.one<{
      id: string
      name: string
      status: 'active' | 'disabled'
      adminEmail: string | null
      userCount: number
    }>(
      `SELECT t.id,t.name,t.status,
         (SELECT u.email FROM users u WHERE u.tenant_id=t.id AND u.role=? ORDER BY u.id LIMIT 1) AS "adminEmail",
         (SELECT COUNT(*)::integer FROM users u WHERE u.tenant_id=t.id) AS "userCount"
       FROM tenants t WHERE t.id=?`,
      reservedRole,
      id
    )
    return row ?? fail(404, 'tenant_not_found')
  }
  async listManagedTenants(principal: Principal, value: unknown) {
    await this.requirePlatformAdmin(principal)
    const query = object(value)
    onlyFields(query, ['page', 'pageSize', 'search', 'sort', 'order'])
    const page = Number(query.page ?? 1)
    const pageSize = Number(query.pageSize ?? 10)
    if (
      !Number.isSafeInteger(page) ||
      page < 1 ||
      page > 1_000_000 ||
      !Number.isInteger(pageSize) ||
      pageSize < 1 ||
      pageSize > 200
    )
      return fail(400, 'invalid_pagination')
    const sort = query.sort === undefined ? 'name' : text(query.sort, 'sort')
    if (!['id', 'name', 'status'].includes(sort)) return fail(400, 'invalid_sort')
    const order = query.order ?? 'asc'
    if (order !== 'asc' && order !== 'desc') return fail(400, 'invalid_order')
    if (query.search !== undefined && (typeof query.search !== 'string' || query.search.length > 200))
      return fail(400, 'invalid_search')
    const term = typeof query.search === 'string' ? query.search.trim() : ''
    const pattern = `%${term.replace(/[\\%_]/g, '\\$&')}%`
    const where = term ? "WHERE t.id ILIKE ? ESCAPE '\\' OR t.name ILIKE ? ESCAPE '\\'" : ''
    const bindings = term ? [pattern, pattern] : []
    const total =
      (await this.store.one<{ total: number }>(`SELECT COUNT(*) AS total FROM tenants t ${where}`, ...bindings))
        ?.total ?? 0
    const rows = await this.store.all<{ id: string }>(
      `SELECT t.id FROM tenants t ${where} ORDER BY t.${sort} ${order},t.id ASC LIMIT ? OFFSET ?`,
      ...bindings,
      pageSize,
      (page - 1) * pageSize
    )
    return { items: await Promise.all(rows.map((row) => this.tenantRecord(row.id))), total }
  }
  async getManagedTenant(principal: Principal, value: unknown) {
    await this.requirePlatformAdmin(principal)
    return await this.tenantRecord(tenantId(value))
  }
  async createManagedTenant(principal: Principal, value: unknown) {
    await this.requirePlatformAdmin(principal)
    const input = object(value)
    onlyFields(input, ['tenantId', 'name', 'adminName', 'adminEmail', 'adminPassword'])
    const id = tenantId(input.tenantId)
    const name = text(input.name, 'name')
    const adminName = text(input.adminName, 'admin_name')
    const adminEmail = email(input.adminEmail)
    const hash = await hashPassword(password(input.adminPassword))
    return await this.store.transaction(async () => {
      const actor = await this.requirePlatformAdmin(principal)
      if (await this.store.one('SELECT id FROM tenants WHERE id=?', id)) return fail(409, 'tenant_exists')
      await this.store.run('INSERT INTO tenants VALUES (?,?,?)', id, name, 'active')
      await this.store.run(
        'INSERT INTO roles VALUES (?,?,?,?,?)',
        randomUUID(),
        id,
        '租户管理员',
        reservedRole,
        '["*:*"]'
      )
      const principalId = randomUUID()
      await this.store.run(
        'INSERT INTO principals (id,created_at) VALUES (?,?)',
        principalId,
        new Date(this.now()).toISOString()
      )
      const userId = randomUUID()
      await this.store.run(
        `INSERT INTO users (id,tenant_id,name,email,role,status,password_hash,principal_id)
         VALUES (?,?,?,?,?,'active',?,?)`,
        userId,
        id,
        adminName,
        adminEmail,
        reservedRole,
        hash,
        principalId
      )
      await this.audit(actor, 'tenant_create', 'tenants', id)
      await this.audit({ tenantId: id, user: actor.user }, 'tenant_created', 'tenants', id)
      return await this.tenantRecord(id)
    })
  }
  async updateManagedTenant(principal: Principal, value: unknown, inputValue: unknown) {
    await this.requirePlatformAdmin(principal)
    const id = tenantId(value)
    const input = object(inputValue)
    onlyFields(input, ['name', 'status'])
    if (!Object.keys(input).length) return fail(400, 'empty_update')
    const name = input.name === undefined ? undefined : text(input.name, 'name')
    if (input.status !== undefined && input.status !== 'active' && input.status !== 'disabled')
      return fail(400, 'invalid_status')
    const status = input.status as 'active' | 'disabled' | undefined
    return await this.store.transaction(async () => {
      const actor = await this.requirePlatformAdmin(principal)
      const current = await this.tenantRecord(id)
      if (status === 'disabled' && id === actor.tenantId) return fail(409, 'cannot_disable_current_tenant')
      await this.store.run(
        'UPDATE tenants SET name=?,status=? WHERE id=?',
        name ?? current.name,
        status ?? current.status,
        id
      )
      if (status === 'disabled') await this.store.run('DELETE FROM sessions WHERE tenant_id=?', id)
      await this.audit(actor, 'tenant_update', 'tenants', id)
      return await this.tenantRecord(id)
    })
  }
  async removeManagedTenant(principal: Principal, value: unknown) {
    await this.requirePlatformAdmin(principal)
    const id = tenantId(value)
    return await this.store.transaction(async () => {
      const actor = await this.requirePlatformAdmin(principal)
      const current = await this.tenantRecord(id)
      if (id === actor.tenantId) return fail(409, 'cannot_disable_current_tenant')
      if (current.status === 'disabled') return fail(409, 'tenant_already_disabled')
      await this.store.run("UPDATE tenants SET status='disabled' WHERE id=?", id)
      await this.store.run('DELETE FROM sessions WHERE tenant_id=?', id)
      await this.audit(actor, 'tenant_disable', 'tenants', id)
    })
  }
  async switchTenant(principal: Principal, value: unknown) {
    const input = object(value)
    onlyFields(input, ['tenantId'])
    const nextTenantId = tenantId(input.tenantId)
    return await this.store.transaction(async () => {
      const actor = await this.authenticateHash(principal.sessionHash)
      if (actor.principalId !== principal.principalId) return fail(401, 'session_identity_changed')

      const membership = await this.store.one<UserRow>(
        `SELECT u.* FROM tenant_memberships m
         JOIN users u ON u.tenant_id=m.tenant_id AND u.id=m.user_id AND u.principal_id=m.principal_id
         JOIN tenants t ON t.id=m.tenant_id
         WHERE m.tenant_id=? AND m.principal_id=? AND u.status='active' AND t.status='active'`,
        nextTenantId,
        actor.principalId
      )
      if (!membership) return fail(403, 'active_tenant_membership_required')
      if (nextTenantId === actor.tenantId) {
        const session = await this.store.one<{ expires_at: number }>(
          'SELECT expires_at FROM sessions WHERE hash=?',
          actor.sessionHash
        )
        return { tenantId: actor.tenantId, user: actor.user, expiresAt: session?.expires_at }
      }

      const session = await this.store.one<{ expires_at: number }>(
        'SELECT expires_at FROM sessions WHERE hash=? AND expires_at>? ',
        actor.sessionHash,
        this.now()
      )
      if (!session) return fail(401, 'session_expired')
      await this.store.run(
        'UPDATE sessions SET tenant_id=?,user_id=? WHERE hash=?',
        nextTenantId,
        membership.id,
        actor.sessionHash
      )
      await this.audit(actor, 'tenant_switch_out', 'tenants', nextTenantId)
      await this.audit(
        { tenantId: nextTenantId, user: publicUser(membership) },
        'tenant_switch_in',
        'tenants',
        actor.tenantId
      )
      return { tenantId: nextTenantId, user: publicUser(membership), expiresAt: session.expires_at }
    })
  }
  private require(principal: Principal, permission: string, recordId?: string, scopedList = false) {
    const decision = scopedDecision(principal.role.permissions, principal.role.scopes, permission, recordId)
    if (decision.allowed) return
    if (scopedList && decision.reason === 'outside_scope') return
    fail(403, 'forbidden')
  }
  canReadEvent(principal: Principal, resource: 'users' | 'roles' | 'audit' | 'access_requests'): boolean {
    const permission = resource === 'access_requests' ? 'access:read' : `${resourcePermission[resource]}:read`
    const decision = scopedDecision(principal.role.permissions, principal.role.scopes, permission)
    return decision.allowed || decision.reason === 'outside_scope'
  }
  async pollEvents(principal: Principal, value: unknown) {
    const raw = value === undefined ? undefined : String(value)
    if (raw !== undefined && !/^(0|[1-9]\d{0,15})$/.test(raw)) return fail(400, 'invalid_event_cursor')
    if (raw === undefined) {
      const latest = await this.store.one<{ seq: string }>(
        'SELECT COALESCE(MAX(seq),0) AS seq FROM audit WHERE tenant_id=?',
        principal.tenantId
      )
      return { cursor: String(latest?.seq ?? 0), resources: [], reset: false }
    }
    const rows = await this.store.all<{ seq: string; resource: string; action: string; record_id: string }>(
      'SELECT seq,resource,action,"recordId" AS record_id FROM audit WHERE tenant_id=? AND seq>? ORDER BY seq ASC LIMIT 101',
      principal.tenantId,
      Number(raw)
    )
    const window = rows.slice(0, 100)
    const resources = new Set<'users' | 'roles' | 'audit' | 'access_requests'>()
    for (const row of window) {
      if (this.canReadEvent(principal, 'audit')) resources.add('audit')
      const resource =
        row.resource === 'users' || row.resource === 'roles' || row.resource === 'access_requests'
          ? row.resource
          : undefined
      if (resource && this.canReadEvent(principal, resource)) resources.add(resource)
      if (row.resource === 'access_requests' && row.action === 'access_approved') {
        const changed = await this.store.one<{ kind: 'role' | 'user' }>(
          'SELECT kind FROM access_requests WHERE tenant_id=? AND id=?',
          principal.tenantId,
          row.record_id
        )
        const changedResource = changed?.kind === 'role' ? 'roles' : changed?.kind === 'user' ? 'users' : undefined
        if (changedResource && this.canReadEvent(principal, changedResource)) resources.add(changedResource)
      }
    }
    return {
      cursor: String(window.at(-1)?.seq ?? raw),
      resources: [...resources],
      reset: rows.length > 100,
    }
  }
  async permissions(principal: Principal) {
    const platformRole: Role | undefined = (await this.isPlatformAdmin(principal))
      ? { id: 'platform-admin', name: '平台管理员', code: 'platform-admin', permissions: ['tenant:*'] }
      : undefined
    const roles = platformRole ? [principal.role, platformRole] : [principal.role]
    return {
      userId: principal.user.id,
      username: principal.user.name,
      roles,
      permissions: roles.flatMap((role) => role.permissions),
      routes: Object.entries(policies)
        .filter(([, policy]) => {
          if (!policy.permission || !roles.some((role) => permits(role.permissions, policy.permission!))) return false
          const resource = policy.permission.split(':', 1)[0]
          return (
            (resource !== 'user' && resource !== 'role') || scopeFor(principal.role.scopes, resource).mode !== 'deny'
          )
        })
        .map(([path]) => path)
        .concat('/account/security'),
    }
  }
  async logout(principal: Principal) {
    await this.store.transaction(async () => {
      await this.store.run('DELETE FROM sessions WHERE hash=?', principal.sessionHash)
      await this.audit(principal, 'logout', 'sessions', principal.user.id)
    })
  }
  private async role(tenant: string, code: string): Promise<Role> {
    const row = await this.store.one<RoleRow>(
      'SELECT id,name,code,permissions FROM roles WHERE tenant_id=? AND code=?',
      tenant,
      code
    )
    if (!row) return fail(400, 'invalid_role')
    return await this.publicRole(tenant, row)
  }
  private async ensureCrmReady() {
    if (this.schemaVersion < POSTGRES_CRM_SCHEMA_VERSION) {
      const { version } = await verifyPostgresEnterpriseDatabase(this.store, { allowPrevious: true })
      if (version < POSTGRES_CRM_SCHEMA_VERSION) return fail(503, 'crm_migration_required')
      this.schemaVersion = version
    }
  }
  async listCrm(principal: Principal, resource: CrmResource, value: unknown) {
    await this.ensureCrmReady()
    return listCrm(this.store, principal, resource, value, { operations2027: this.operationsReady() })
  }
  async getCrm(principal: Principal, resource: CrmResource, id: string) {
    await this.ensureCrmReady()
    return redactCrmRecord(
      principal,
      crmRecord(
        await this.store.one<Record<string, unknown>>(
          ...crmDetail(principal, resource, id, { operations2027: this.operationsReady() })
        )
      )
    )
  }
  async writeCrm(principal: Principal, resource: CrmResource, id: string | undefined, value: unknown) {
    await this.ensureCrmReady()
    return this.store.transaction(async () => {
      const actor = await this.authenticateHash(principal.sessionHash)
      const change = crmMutation(actor, resource, id, value, new Date(this.now()).toISOString(), {
        operations2027: this.operationsReady(),
      })
      for (const { query, code } of change.checks) {
        if (!(await this.store.one(...query))) return fail(code === 'invalid_owner' ? 400 : 404, code)
      }
      for (const statement of change.writes) {
        const { changes } = await this.store.run(...statement)
        if (changes !== 1) {
          if (resource === 'opportunities' && id !== undefined) return fail(409, 'stale_stage')
          return fail(404, 'record_not_found')
        }
      }
      await this.audit(actor, change.action, change.resource, change.id)
      return await this.getCrm(actor, resource, change.id)
    })
  }
  async list(principal: Principal, resource: Resource, value: unknown) {
    this.require(principal, `${resourcePermission[resource]}:read`, undefined, true)
    const query = object(value)
    const page = Number(query.page ?? 1),
      pageSize = Number(query.pageSize ?? 10)
    if (
      !Number.isSafeInteger(page) ||
      page < 1 ||
      page > 1_000_000 ||
      !Number.isInteger(pageSize) ||
      pageSize < 1 ||
      pageSize > 200
    )
      fail(400, 'invalid_pagination')
    const sort = query.sort === undefined ? (resource === 'audit' ? 'at' : 'name') : text(query.sort, 'sort')
    if (!sorts[resource].includes(sort)) fail(400, 'invalid_sort')
    const order = query.order ?? (resource === 'audit' ? 'desc' : 'asc')
    if (!['asc', 'desc'].includes(String(order))) fail(400, 'invalid_order')
    if (query.search !== undefined && (typeof query.search !== 'string' || query.search.length > 200))
      fail(400, 'invalid_search')
    const term = typeof query.search === 'string' ? query.search.trim() : ''
    const pattern = `%${term.replace(/[\\%_]/g, '\\$&')}%`
    const filters = parseAuditFilters(query, resource)
    const filterSql = resource === 'audit' ? auditFilterSql(filters, 'ILIKE') : { sql: '', bindings: [] as string[] }
    const scope =
      resource === 'audit' ? undefined : scopeFor(principal.role.scopes, resourcePermission[resource] as ScopedResource)
    const selected = scope?.mode === 'restricted' ? scope.ids : undefined
    const where = `${resource}.tenant_id=?${selected ? ` AND id IN (${selected.map(() => '?').join(',')})` : ''}${term ? ` AND (${searchFields[resource].map((field) => `${field} ILIKE ? ESCAPE '\\'`).join(' OR ')})` : ''}${filterSql.sql}`
    const bindings = [
      principal.tenantId,
      ...(selected ?? []),
      ...(term ? searchFields[resource].map(() => pattern) : []),
      ...filterSql.bindings,
    ]
    const total =
      (await this.store.one<{ total: number }>(`SELECT COUNT(*) AS total FROM ${resource} WHERE ${where}`, ...bindings))
        ?.total ?? 0
    const columns = resource === 'roles' ? `${selects.roles},role_scopes.scopes` : this.selectColumns(resource)
    const source =
      resource === 'roles'
        ? 'roles LEFT JOIN role_scopes ON role_scopes.tenant_id=roles.tenant_id AND role_scopes.role_code=roles.code'
        : resource
    const rows = await this.store.all<Record<string, unknown>>(
      `SELECT ${columns} FROM ${source} WHERE ${where} ORDER BY ${sort} ${order},id ASC LIMIT ? OFFSET ?`,
      ...bindings,
      pageSize,
      (page - 1) * pageSize
    )
    return {
      items:
        resource === 'roles'
          ? rows.map((row) => publicRole(row as unknown as RoleRow, storedScopes(row.scopes as string | null)))
          : resource === 'audit'
            ? rows.map(publicAudit)
            : rows,
      total,
    }
  }
  async exportAudit(principal: Principal, value: unknown) {
    const query = object(value)
    const items: Record<string, unknown>[] = []
    let page = 1
    let total = 0
    do {
      const result = await this.list(principal, 'audit', { ...query, page, pageSize: 200 })
      total = result.total
      items.push(...(result.items as Record<string, unknown>[]))
      page += 1
    } while (items.length < total && items.length < AUDIT_EXPORT_LIMIT)
    return { items: items.slice(0, AUDIT_EXPORT_LIMIT), total, truncated: total > AUDIT_EXPORT_LIMIT }
  }
  async getOne(principal: Principal, resource: Resource, id: string) {
    this.require(principal, `${resourcePermission[resource]}:read`, id)
    const row = await this.store.one<Record<string, unknown>>(
      `SELECT ${this.selectColumns(resource)} FROM ${resource} WHERE tenant_id=? AND id=?`,
      principal.tenantId,
      id
    )
    if (!row) return fail(404, 'record_not_found')
    if (resource === 'roles') return await this.publicRole(principal.tenantId, row as unknown as RoleRow)
    return resource === 'audit' ? publicAudit(row) : row
  }
  private async countApprovers(tenant: string, excludedUsers: string[], excludedRole?: string) {
    const groups = await this.store.all<ReviewerGroup>(...reviewerGroups(tenant, excludedUsers, excludedRole))
    return countReviewers(groups)
  }
  async governance(principal: Principal) {
    if (
      !['access:read', 'role:update', 'user:update'].some((permission) =>
        permits(principal.role.permissions, permission)
      )
    )
      fail(403, 'forbidden')
    const independentReviewers = await this.countApprovers(principal.tenantId, [principal.user.id])
    return { requiresApproval: independentReviewers > 0, independentReviewers }
  }
  private async affectedUsers(
    tenant: string,
    kind: AccessKind,
    targetId: string,
    roleCode?: string
  ): Promise<AffectedUsers> {
    const users =
      kind === 'role'
        ? await this.store.all<Pick<User, 'id' | 'name' | 'email'>>(
            'SELECT id,name,email FROM users WHERE tenant_id=? AND role=? ORDER BY id',
            tenant,
            roleCode ?? ''
          )
        : await this.store.all<Pick<User, 'id' | 'name' | 'email'>>(
            'SELECT id,name,email FROM users WHERE tenant_id=? AND id=? ORDER BY id',
            tenant,
            targetId
          )
    return {
      count: users.length,
      digest: createHash('sha256')
        .update(users.map(({ id }) => id).join('\0'))
        .digest('hex'),
      sample: users.slice(0, 20),
    }
  }
  async previewAccess(principal: Principal, value: unknown): Promise<AccessPreview> {
    const input = object(value)
    onlyFields(input, ['kind', 'targetId', 'change'])
    if (!isAccessKind(input.kind)) return fail(400, 'invalid_access_kind')
    const kind = input.kind
    const targetId = text(input.targetId, 'target_id', 128)
    const change = object(input.change)
    const permission = kind === 'opportunity' ? 'crm:update' : `${kind}:update`
    this.require(principal, permission, targetId)
    let before: Role | User | OpportunitySnapshot
    let after: Role | User | OpportunitySnapshot
    let affected: AffectedUsers
    if (kind === 'opportunity') {
      const next = parseOpportunityChange(change)
      const row = await this.getCrm(principal, 'opportunities', targetId)
      before = {
        id: String(row.id),
        title: String(row.title),
        stage: String(row.stage),
        customerId: String(row.customerId),
      }
      if (before.stage !== next.expectedStage) return fail(409, 'stale_stage')
      after = { ...before, expectedStage: next.expectedStage, stage: next.stage, lostReason: next.lostReason ?? null }
      if (before.stage === after.stage) return fail(400, 'no_access_change')
      affected = { count: 0, digest: createHash('sha256').update(targetId).digest('hex'), sample: [] }
    } else if (kind === 'role') {
      onlyFields(change, ['permissions', 'scopes'])
      const row = await this.store.one<RoleRow>(
        'SELECT id,name,code,permissions FROM roles WHERE tenant_id=? AND id=?',
        principal.tenantId,
        targetId
      )
      if (!row) return fail(404, 'record_not_found')
      before = await this.publicRole(principal.tenantId, row)
      if (before.code === reservedRole || !this.canDelegateRole(principal, before)) return fail(403, 'protected_role')
      after = { ...before, ...this.parseRole({ ...before, ...change }) }
      if (!this.canDelegateRole(principal, after)) return fail(403, 'grant_escalation')
      await this.protectReviewerRole(principal.tenantId, before, after)
      if (
        JSON.stringify({ permissions: before.permissions, scopes: before.scopes }) ===
        JSON.stringify({ permissions: after.permissions, scopes: after.scopes })
      )
        return fail(400, 'no_access_change')
      affected = await this.affectedUsers(principal.tenantId, kind, targetId, before.code)
    } else {
      onlyFields(change, ['role', 'status'])
      const row = await this.store.one<User>(
        'SELECT id,name,email,role,status FROM users WHERE tenant_id=? AND id=?',
        principal.tenantId,
        targetId
      )
      if (!row) return fail(404, 'record_not_found')
      before = row
      after = { ...before, ...change } as User
      if (after.status !== 'active' && after.status !== 'disabled') return fail(400, 'invalid_status')
      const nextRole = await this.role(principal.tenantId, text(after.role, 'role', 64))
      if (
        !this.canDelegateRole(principal, await this.role(principal.tenantId, before.role)) ||
        !this.canDelegateRole(principal, nextRole)
      )
        return fail(403, 'grant_escalation')
      await this.protectLastAdmin(principal, before, after)
      await this.protectReviewer(principal.tenantId, before, after)
      if (before.role === after.role && before.status === after.status) return fail(400, 'no_access_change')
      affected = await this.affectedUsers(principal.tenantId, kind, targetId)
    }
    const fingerprint = createHash('sha256')
      .update(JSON.stringify([principal.tenantId, kind, targetId, before, after, affected.digest]))
      .digest('hex')
    return { kind, targetId, before, after, affected, fingerprint }
  }
  private publicAccessRequest(row: AccessRequestRow) {
    return {
      id: row.id,
      kind: row.kind,
      targetId: row.target_id,
      actorId: row.actor_id,
      actor: row.actor_email,
      before: JSON.parse(row.before_json) as Role | User | OpportunitySnapshot,
      after: JSON.parse(row.after_json) as Role | User | OpportunitySnapshot,
      affected: JSON.parse(row.affected_json) as AffectedUsers,
      reason: row.reason,
      fingerprint: row.fingerprint,
      status: row.status,
      reviewerId: row.reviewer_id,
      decisionReason: row.decision_reason,
      createdAt: row.created_at,
      decidedAt: row.decided_at,
      expiresAt: row.expires_at ?? new Date(Date.parse(row.created_at) + ACCESS_REQUEST_TTL_MS).toISOString(),
      workflow: storedWorkflow(row.workflow_json),
    }
  }
  private publicNotification(row: NotificationRow) {
    return {
      id: row.id,
      kind: row.kind,
      title: row.title,
      description: row.body,
      read: Number(row.read) === 1,
      time: row.created_at,
      resource: row.resource,
      resourceId: row.resource_id,
    }
  }
  private async notify(tenantId: string, recipientId: string, kind: AccessNotificationKind, resourceId: string) {
    const copy = ACCESS_NOTIFICATION_COPY[kind]
    await this.store.run(
      `INSERT INTO notifications
       (id,tenant_id,recipient_id,kind,title,body,resource,resource_id,read,created_at)
       VALUES (?,?,?,?,?,?,?,?,0,?)`,
      randomUUID(),
      tenantId,
      recipientId,
      kind,
      copy.title,
      copy.body,
      'access_requests',
      resourceId,
      new Date(this.now()).toISOString()
    )
  }
  private async listApproverIds(tenant: string, excludedUsers: string[], excludedRole?: string) {
    const conditions = ['u.tenant_id=?', "u.status='active'"]
    const values: string[] = [tenant]
    if (excludedUsers.length) {
      conditions.push(`u.id NOT IN (${excludedUsers.map(() => '?').join(',')})`)
      values.push(...excludedUsers)
    }
    if (excludedRole !== undefined) {
      conditions.push('u.role<>?')
      values.push(excludedRole)
    }
    const rows = await this.store.all<{ id: string; permissions: string }>(
      `SELECT u.id, r.permissions FROM users u
       JOIN roles r ON r.tenant_id=u.tenant_id AND r.code=u.role
       WHERE ${conditions.join(' AND ')}`,
      ...values
    )
    return rows.filter((row) => permits(JSON.parse(row.permissions) as string[], 'access:approve')).map((row) => row.id)
  }
  private async expirePendingAccess(tenantId: string) {
    const now = this.now()
    const pending = await this.store.all<AccessRequestRow>(
      "SELECT * FROM access_requests WHERE tenant_id=? AND status='pending'",
      tenantId
    )
    const decidedAt = new Date(now).toISOString()
    for (const row of pending) {
      if (!isAccessRequestExpired(row.created_at, row.expires_at, now)) continue
      await this.store.run(
        `UPDATE access_requests SET status='expired', decision_reason=?, decided_at=?
         WHERE tenant_id=? AND id=? AND status='pending'`,
        'sla_expired',
        decidedAt,
        tenantId,
        row.id
      )
      await this.notify(tenantId, row.actor_id, 'access_expired', row.id)
    }
  }
  async listAccessRequests(principal: Principal, value: unknown) {
    this.require(principal, 'access:read')
    await this.expirePendingAccess(principal.tenantId)
    const query = object(value)
    onlyFields(query, ['page', 'pageSize', 'status'])
    const page = Number(query.page ?? 1)
    const pageSize = Number(query.pageSize ?? 20)
    if (!Number.isInteger(page) || page < 1 || !Number.isInteger(pageSize) || pageSize < 1 || pageSize > 100)
      return fail(400, 'invalid_pagination')
    const status = query.status
    if (status !== undefined && !ACCESS_STATUSES.includes(status as AccessStatus))
      return fail(400, 'invalid_access_status')
    const where = `tenant_id=?${status ? ' AND status=?' : ''}`
    const bindings = status ? [principal.tenantId, String(status)] : [principal.tenantId]
    const total =
      (
        await this.store.one<{ total: number }>(
          `SELECT COUNT(*) AS total FROM access_requests WHERE ${where}`,
          ...bindings
        )
      )?.total ?? 0
    const rows = await this.store.all<AccessRequestRow>(
      `SELECT * FROM access_requests WHERE ${where} ORDER BY created_at DESC,id DESC LIMIT ? OFFSET ?`,
      ...bindings,
      pageSize,
      (page - 1) * pageSize
    )
    return { items: rows.map((row) => this.publicAccessRequest(row)), total }
  }
  async proposeAccess(principal: Principal, value: unknown) {
    const input = object(value)
    onlyFields(input, ['kind', 'targetId', 'change', 'reason', 'fingerprint', 'workflow', 'approverIds'])
    const reason = text(input.reason, 'reason', 500)
    const expected = text(input.fingerprint, 'fingerprint', 64)
    const workflow = parseWorkflowInput(input.workflow, input.approverIds)
    return await this.store.transaction(async () => {
      const actor = await this.authenticateHash(principal.sessionHash)
      await this.expirePendingAccess(actor.tenantId)
      const preview = await this.previewAccess(actor, {
        kind: input.kind,
        targetId: input.targetId,
        change: input.change,
      })
      if (preview.fingerprint !== expected) return fail(409, 'stale_access_preview')
      const pending = await this.store.one<AccessRequestRow>(
        pendingAccessRequestSql,
        actor.tenantId,
        actor.user.id,
        preview.kind,
        preview.targetId,
        preview.fingerprint,
        reason
      )
      if (pending) {
        if (pending.reason !== reason) return fail(409, 'access_request_pending')
        return this.publicAccessRequest(pending)
      }
      const excludedRole = preview.kind === 'role' ? (preview.before as Role).code : undefined
      const excludedUsers = preview.kind === 'user' ? [actor.user.id, preview.targetId] : [actor.user.id]
      const reviewers = await this.countApprovers(actor.tenantId, excludedUsers, excludedRole)
      if (!reviewers) return fail(409, 'independent_reviewer_required')
      if (workflow.approverIds.some((id) => excludedUsers.includes(id))) return fail(400, 'invalid_approvers')
      const id = randomUUID()
      const createdAt = new Date(this.now()).toISOString()
      await this.store.run(
        `INSERT INTO access_requests
         (id,tenant_id,kind,target_id,actor_id,actor_email,before_json,after_json,affected_json,reason,
          fingerprint,status,reviewer_id,decision_reason,created_at,decided_at,expires_at,workflow_json)
         VALUES (?,?,?,?,?,?,?,?,?,?,?,'pending',NULL,NULL,?,NULL,?,?)`,
        id,
        actor.tenantId,
        preview.kind,
        preview.targetId,
        actor.user.id,
        actor.user.email,
        JSON.stringify(preview.before),
        JSON.stringify(preview.after),
        JSON.stringify(preview.affected),
        reason,
        preview.fingerprint,
        createdAt,
        nextAccessExpiry(this.now()),
        JSON.stringify(workflow)
      )
      await this.audit(actor, 'access_propose', 'access_requests', id)
      const recipients = workflow.approverIds.length
        ? workflow.approverIds
        : await this.listApproverIds(actor.tenantId, excludedUsers, excludedRole)
      for (const recipientId of recipients) await this.notify(actor.tenantId, recipientId, 'access_pending', id)
      return this.publicAccessRequest(
        (await this.store.one<AccessRequestRow>('SELECT * FROM access_requests WHERE id=?', id))!
      )
    })
  }
  async decideAccess(principal: Principal, id: string, value: unknown) {
    const input = object(value)
    onlyFields(input, ['decision', 'reason'])
    if (input.decision !== 'approve' && input.decision !== 'reject') return fail(400, 'invalid_access_decision')
    const reason = text(input.reason, 'reason', 500)
    const requestId = text(id, 'id', 128)
    return await this.store.transaction(async () => {
      const reviewer = await this.authenticateHash(principal.sessionHash)
      this.require(reviewer, 'access:approve')
      await this.expirePendingAccess(reviewer.tenantId)
      const row = await this.store.one<AccessRequestRow>(
        'SELECT * FROM access_requests WHERE tenant_id=? AND id=?',
        reviewer.tenantId,
        requestId
      )
      if (!row) return fail(404, 'record_not_found')
      if (row.status !== 'pending') return fail(409, 'access_request_closed')
      const before = JSON.parse(row.before_json) as Role | User | OpportunitySnapshot
      const workflow = storedWorkflow(row.workflow_json)
      if (
        row.actor_id === reviewer.user.id ||
        (row.kind === 'user' && row.target_id === reviewer.user.id) ||
        (row.kind === 'role' && reviewer.user.role === (before as Role).code) ||
        !canReviewWorkflow(workflow, reviewer.user.id)
      )
        return fail(403, 'independent_review_required')
      const decidedAt = new Date(this.now()).toISOString()
      const complete = async (status: AccessStatus, decisionReason: string) => {
        await this.store.run(
          `UPDATE access_requests SET status=?,reviewer_id=?,decision_reason=?,decided_at=?,workflow_json=?
           WHERE tenant_id=? AND id=? AND status='pending'`,
          status,
          reviewer.user.id,
          decisionReason,
          decidedAt,
          JSON.stringify(workflow),
          reviewer.tenantId,
          requestId
        )
        await this.audit(reviewer, `access_${status}`, 'access_requests', requestId)
        if (status === 'approved' || status === 'rejected' || status === 'stale')
          await this.notify(reviewer.tenantId, row.actor_id, `access_${status}`, requestId)
        return this.publicAccessRequest(
          (await this.store.one<AccessRequestRow>('SELECT * FROM access_requests WHERE id=?', requestId))!
        )
      }
      if (input.decision === 'reject') return complete('rejected', reason)

      const proposer = await this.store.one<UserRow>(
        "SELECT * FROM users WHERE tenant_id=? AND id=? AND status='active'",
        reviewer.tenantId,
        row.actor_id
      )
      if (!proposer) return complete('stale', 'proposer_unavailable')
      let current: AccessPreview
      const actor: Principal = {
        principalId: proposer.principal_id,
        tenantId: reviewer.tenantId,
        user: publicUser(proposer),
        role: await this.role(reviewer.tenantId, proposer.role),
        sessionHash: '',
      }
      try {
        const desired = JSON.parse(row.after_json) as Role | User | OpportunitySnapshot
        const change =
          row.kind === 'role'
            ? { permissions: (desired as Role).permissions, scopes: (desired as Role).scopes }
            : row.kind === 'user'
              ? { role: (desired as User).role, status: (desired as User).status }
              : {
                  expectedStage:
                    (desired as OpportunitySnapshot).expectedStage ?? (before as OpportunitySnapshot).stage,
                  stage: (desired as OpportunitySnapshot).stage,
                  lostReason: (desired as OpportunitySnapshot).lostReason ?? undefined,
                }
        current = await this.previewAccess(actor, { kind: row.kind, targetId: row.target_id, change })
      } catch (error) {
        if (error instanceof BusinessError) return complete('stale', 'target_or_authority_changed')
        throw error
      }
      if (current.fingerprint !== row.fingerprint) return complete('stale', 'target_or_impact_changed')
      recordWorkflowApproval(workflow, reviewer.user.id, decidedAt, reason)
      if (!workflowComplete(workflow)) {
        await this.store.run(
          `UPDATE access_requests SET workflow_json=? WHERE tenant_id=? AND id=? AND status='pending'`,
          JSON.stringify(workflow),
          reviewer.tenantId,
          requestId
        )
        await this.audit(reviewer, 'access_step_approved', 'access_requests', requestId)
        return this.publicAccessRequest(
          (await this.store.one<AccessRequestRow>('SELECT * FROM access_requests WHERE id=?', requestId))!
        )
      }
      if (row.kind === 'role') {
        const next = current.after as Role
        await this.store.run(
          'UPDATE roles SET permissions=? WHERE tenant_id=? AND id=?',
          JSON.stringify(next.permissions),
          reviewer.tenantId,
          row.target_id
        )
        await this.saveScopes(reviewer.tenantId, next.code, next.scopes ?? {})
      } else if (row.kind === 'user') {
        const next = current.after as User
        await this.store.run(
          'UPDATE users SET role=?,status=? WHERE tenant_id=? AND id=?',
          next.role,
          next.status,
          reviewer.tenantId,
          row.target_id
        )
        await this.store.run('DELETE FROM sessions WHERE tenant_id=? AND user_id=?', reviewer.tenantId, row.target_id)
      } else {
        const next = current.after as OpportunitySnapshot
        const mutation = crmMutation(
          actor,
          'opportunities',
          row.target_id,
          {
            expectedStage: next.expectedStage ?? (before as OpportunitySnapshot).stage,
            stage: next.stage,
            ...(next.lostReason ? { lostReason: next.lostReason } : {}),
          },
          decidedAt,
          { operations2027: this.operationsReady() }
        )
        for (const { query, code } of mutation.checks) {
          if (!(await this.store.one(...query))) return fail(code === 'invalid_owner' ? 400 : 404, code)
        }
        for (const statement of mutation.writes) {
          const { changes } = await this.store.run(...statement)
          if (changes !== 1) return fail(409, 'stale_stage')
        }
        await this.audit(actor, mutation.action, mutation.resource, mutation.id)
      }
      return complete('approved', reason)
    })
  }
  async cancelAccess(principal: Principal, id: string) {
    const requestId = text(id, 'id', 128)
    return await this.store.transaction(async () => {
      const actor = await this.authenticateHash(principal.sessionHash)
      this.require(actor, 'access:read')
      await this.expirePendingAccess(actor.tenantId)
      const row = await this.store.one<AccessRequestRow>(
        'SELECT * FROM access_requests WHERE tenant_id=? AND id=?',
        actor.tenantId,
        requestId
      )
      if (!row) return fail(404, 'record_not_found')
      if (row.actor_id !== actor.user.id) return fail(403, 'access_cancel_forbidden')
      if (row.status !== 'pending') return fail(409, 'access_request_closed')
      const decidedAt = new Date(this.now()).toISOString()
      await this.store.run(
        `UPDATE access_requests SET status='cancelled', decision_reason=?, decided_at=?
         WHERE tenant_id=? AND id=? AND status='pending'`,
        'cancelled_by_requester',
        decidedAt,
        actor.tenantId,
        requestId
      )
      await this.audit(actor, 'access_cancelled', 'access_requests', requestId)
      const before = JSON.parse(row.before_json) as Role | User | OpportunitySnapshot
      const excludedRole = row.kind === 'role' ? (before as Role).code : undefined
      const excludedUsers = row.kind === 'user' ? [row.actor_id, row.target_id] : [row.actor_id]
      for (const recipientId of await this.listApproverIds(actor.tenantId, excludedUsers, excludedRole))
        await this.notify(actor.tenantId, recipientId, 'access_cancelled', requestId)
      return this.publicAccessRequest(
        (await this.store.one<AccessRequestRow>('SELECT * FROM access_requests WHERE id=?', requestId))!
      )
    })
  }
  async getAccessRequest(principal: Principal, id: string) {
    this.require(principal, 'access:read')
    await this.expirePendingAccess(principal.tenantId)
    const requestId = text(id, 'id', 128)
    const row = await this.store.one<AccessRequestRow>(
      'SELECT * FROM access_requests WHERE tenant_id=? AND id=?',
      principal.tenantId,
      requestId
    )
    if (!row) return fail(404, 'record_not_found')
    return {
      ...this.publicAccessRequest(row),
      comments: await this.store.all(
        `SELECT id,actor_id AS "actorId",actor_email AS actor,body,created_at AS "createdAt"
         FROM access_request_comments WHERE tenant_id=? AND request_id=? ORDER BY created_at,id`,
        principal.tenantId,
        requestId
      ),
      attachments: await this.store.all(
        `SELECT id,actor_id AS "actorId",name,content_type AS "contentType",size_bytes AS "sizeBytes",created_at AS "createdAt"
         FROM access_request_attachments WHERE tenant_id=? AND request_id=? ORDER BY created_at,id`,
        principal.tenantId,
        requestId
      ),
    }
  }
  async commentAccess(principal: Principal, id: string, value: unknown) {
    const input = object(value)
    onlyFields(input, ['body'])
    const body = text(input.body, 'body', 1000)
    const requestId = text(id, 'id', 128)
    return await this.store.transaction(async () => {
      const actor = await this.authenticateHash(principal.sessionHash)
      this.require(actor, 'access:read')
      await this.expirePendingAccess(actor.tenantId)
      const row = await this.store.one<AccessRequestRow>(
        'SELECT * FROM access_requests WHERE tenant_id=? AND id=?',
        actor.tenantId,
        requestId
      )
      if (!row) return fail(404, 'record_not_found')
      await this.store.run(
        `INSERT INTO access_request_comments (id,tenant_id,request_id,actor_id,actor_email,body,created_at)
         VALUES (?,?,?,?,?,?,?)`,
        randomUUID(),
        actor.tenantId,
        requestId,
        actor.user.id,
        actor.user.email,
        body,
        new Date(this.now()).toISOString()
      )
      await this.audit(actor, 'access_comment', 'access_requests', requestId)
      return await this.getAccessRequest(actor, requestId)
    })
  }
  async attachAccess(principal: Principal, id: string, value: unknown) {
    const input = object(value)
    onlyFields(
      input,
      this.operationsReady() ? ['name', 'contentType', 'sizeBytes', 'content'] : ['name', 'contentType', 'sizeBytes']
    )
    const name = text(input.name, 'name', 200)
    const contentType = text(input.contentType, 'content_type', 120)
    const content = this.operationsReady() ? parseAttachmentContent(input.content) : null
    const sizeBytes = content ? Buffer.byteLength(content) : Number(input.sizeBytes)
    if (!Number.isInteger(sizeBytes) || sizeBytes < 0 || sizeBytes > 20_000_000) return fail(400, 'invalid_size')
    const requestId = text(id, 'id', 128)
    return await this.store.transaction(async () => {
      const actor = await this.authenticateHash(principal.sessionHash)
      this.require(actor, 'access:read')
      await this.expirePendingAccess(actor.tenantId)
      const row = await this.store.one<AccessRequestRow>(
        'SELECT * FROM access_requests WHERE tenant_id=? AND id=?',
        actor.tenantId,
        requestId
      )
      if (!row) return fail(404, 'record_not_found')
      if (this.operationsReady()) {
        await this.store.run(
          `INSERT INTO access_request_attachments
           (id,tenant_id,request_id,actor_id,name,content_type,size_bytes,created_at,content)
           VALUES (?,?,?,?,?,?,?,?,?)`,
          randomUUID(),
          actor.tenantId,
          requestId,
          actor.user.id,
          name,
          contentType,
          sizeBytes,
          new Date(this.now()).toISOString(),
          content
        )
      } else {
        await this.store.run(
          `INSERT INTO access_request_attachments
           (id,tenant_id,request_id,actor_id,name,content_type,size_bytes,created_at)
           VALUES (?,?,?,?,?,?,?,?)`,
          randomUUID(),
          actor.tenantId,
          requestId,
          actor.user.id,
          name,
          contentType,
          sizeBytes,
          new Date(this.now()).toISOString()
        )
      }
      await this.audit(actor, 'access_attach', 'access_requests', requestId)
      return await this.getAccessRequest(actor, requestId)
    })
  }
  async downloadAccessAttachment(principal: Principal, requestId: string, attachmentId: string) {
    this.requireOperations()
    const actor = await this.authenticateHash(principal.sessionHash)
    const file = await downloadAttachment(this.store, actor, requestId, attachmentId)
    await this.store.transaction(async () => {
      await this.audit(actor, 'access_attachment_download', 'access_requests', requestId)
    })
    return file
  }
  async transferAccess(principal: Principal, id: string, value: unknown) {
    const input = object(value)
    onlyFields(input, ['delegatedTo'])
    const delegatedTo = text(input.delegatedTo, 'delegated_to', 128)
    const requestId = text(id, 'id', 128)
    return await this.store.transaction(async () => {
      const actor = await this.authenticateHash(principal.sessionHash)
      this.require(actor, 'access:approve')
      await this.expirePendingAccess(actor.tenantId)
      const row = await this.store.one<AccessRequestRow>(
        'SELECT * FROM access_requests WHERE tenant_id=? AND id=?',
        actor.tenantId,
        requestId
      )
      if (!row) return fail(404, 'record_not_found')
      if (row.status !== 'pending') return fail(409, 'access_request_closed')
      const workflow = storedWorkflow(row.workflow_json)
      if (!canReviewWorkflow(workflow, actor.user.id) || row.actor_id === actor.user.id)
        return fail(403, 'independent_review_required')
      const target = await this.store.one<UserRow>(
        "SELECT * FROM users WHERE tenant_id=? AND id=? AND status='active'",
        actor.tenantId,
        delegatedTo
      )
      if (!target) return fail(404, 'record_not_found')
      workflow.delegatedTo = delegatedTo
      await this.store.run(
        `UPDATE access_requests SET workflow_json=? WHERE tenant_id=? AND id=? AND status='pending'`,
        JSON.stringify(workflow),
        actor.tenantId,
        requestId
      )
      await this.audit(actor, 'access_transfer', 'access_requests', requestId)
      await this.notify(actor.tenantId, delegatedTo, 'access_pending', requestId)
      return this.publicAccessRequest(
        (await this.store.one<AccessRequestRow>('SELECT * FROM access_requests WHERE id=?', requestId))!
      )
    })
  }
  async listNotifications(principal: Principal, value: unknown) {
    const query = object(value)
    onlyFields(query, ['page', 'pageSize', 'status'])
    const page = Number(query.page ?? 1)
    const pageSize = Number(query.pageSize ?? 50)
    if (!Number.isInteger(page) || page < 1 || !Number.isInteger(pageSize) || pageSize < 1 || pageSize > 100)
      return fail(400, 'invalid_pagination')
    const status = query.status
    if (status !== undefined && status !== 'read' && status !== 'unread')
      return fail(400, 'invalid_notification_status')
    const where = `tenant_id=? AND recipient_id=?${status === 'read' ? ' AND read=1' : status === 'unread' ? ' AND read=0' : ''}`
    const bindings = [principal.tenantId, principal.user.id]
    const total =
      (
        await this.store.one<{ total: number }>(
          `SELECT COUNT(*) AS total FROM notifications WHERE ${where}`,
          ...bindings
        )
      )?.total ?? 0
    const rows = await this.store.all<NotificationRow>(
      `SELECT * FROM notifications WHERE ${where} ORDER BY created_at DESC,id DESC LIMIT ? OFFSET ?`,
      ...bindings,
      pageSize,
      (page - 1) * pageSize
    )
    return { items: rows.map((row) => this.publicNotification(row)), total }
  }
  async markNotificationRead(principal: Principal, id: string) {
    const notificationId = text(id, 'id', 128)
    const row = await this.store.one<NotificationRow>(
      'SELECT * FROM notifications WHERE tenant_id=? AND recipient_id=? AND id=?',
      principal.tenantId,
      principal.user.id,
      notificationId
    )
    if (!row) return fail(404, 'record_not_found')
    await this.store.run(
      'UPDATE notifications SET read=1 WHERE tenant_id=? AND recipient_id=? AND id=?',
      principal.tenantId,
      principal.user.id,
      notificationId
    )
    return this.publicNotification({ ...row, read: 1 })
  }
  async markAllNotificationsRead(principal: Principal) {
    await this.store.run(
      'UPDATE notifications SET read=1 WHERE tenant_id=? AND recipient_id=?',
      principal.tenantId,
      principal.user.id
    )
    return { ok: true }
  }
  async removeNotification(principal: Principal, id: string) {
    const notificationId = text(id, 'id', 128)
    const result = await this.store.run(
      'DELETE FROM notifications WHERE tenant_id=? AND recipient_id=? AND id=?',
      principal.tenantId,
      principal.user.id,
      notificationId
    )
    if (!result.changes) return fail(404, 'record_not_found')
  }
  private publicPasswordReset(row: PasswordResetRow) {
    return {
      id: row.id,
      userId: row.user_id,
      email: row.email,
      name: row.name,
      status: row.status,
      reviewerId: row.reviewer_id,
      decisionReason: row.decision_reason,
      createdAt: row.created_at,
      decidedAt: row.decided_at,
    }
  }
  private async ensurePasswordResetReady() {
    if (this.schemaVersion < 5) {
      const { version } = await verifyPostgresEnterpriseDatabase(this.store, { allowPrevious: true })
      if (version < 5) return fail(503, 'password_reset_migration_required')
      this.schemaVersion = version
    }
  }
  async requestPasswordReset(value: unknown) {
    await this.ensurePasswordResetReady()
    const input = object(value)
    onlyFields(input, ['tenantId', 'email'])
    const id = tenantId(input.tenantId)
    const address = email(input.email)
    return await this.store.transaction(async () => {
      const tenant = await this.store.one<{ status: string }>('SELECT status FROM tenants WHERE id=?', id)
      const user = await this.store.one<UserRow>(
        "SELECT * FROM users WHERE tenant_id=? AND email=? AND status='active'",
        id,
        address
      )
      if (tenant?.status === 'active' && user && (await this.countApprovers(id, [user.id])) > 0) {
        const pending = await this.store.one<PasswordResetRow>(
          "SELECT * FROM password_reset_requests WHERE tenant_id=? AND user_id=? AND status='pending'",
          id,
          user.id
        )
        if (!pending) {
          const requestId = randomUUID()
          await this.store.run(
            `INSERT INTO password_reset_requests
             (id,tenant_id,user_id,email,name,status,reviewer_id,decision_reason,created_at,decided_at)
             VALUES (?,?,?,?,?,'pending',NULL,NULL,?,NULL)`,
            requestId,
            id,
            user.id,
            user.email,
            user.name,
            new Date(this.now()).toISOString()
          )
          await this.audit(
            { tenantId: id, user, principalId: user.principal_id },
            'password_reset_request',
            'password_reset_requests',
            requestId
          )
        }
      }
      return { accepted: true as const }
    })
  }
  async listPasswordResets(principal: Principal, value: unknown) {
    await this.ensurePasswordResetReady()
    this.require(principal, 'access:read')
    const query = object(value)
    onlyFields(query, ['page', 'pageSize', 'status'])
    const page = Number(query.page ?? 1)
    const pageSize = Number(query.pageSize ?? 20)
    if (!Number.isInteger(page) || page < 1 || !Number.isInteger(pageSize) || pageSize < 1 || pageSize > 100)
      return fail(400, 'invalid_pagination')
    const status = query.status
    if (status !== undefined && !['pending', 'approved', 'rejected', 'stale'].includes(String(status)))
      return fail(400, 'invalid_access_status')
    const where = `tenant_id=?${status ? ' AND status=?' : ''}`
    const bindings = status ? [principal.tenantId, String(status)] : [principal.tenantId]
    const total =
      (
        await this.store.one<{ total: number }>(
          `SELECT COUNT(*) AS total FROM password_reset_requests WHERE ${where}`,
          ...bindings
        )
      )?.total ?? 0
    const rows = await this.store.all<PasswordResetRow>(
      `SELECT * FROM password_reset_requests WHERE ${where} ORDER BY created_at DESC,id DESC LIMIT ? OFFSET ?`,
      ...bindings,
      pageSize,
      (page - 1) * pageSize
    )
    return { items: rows.map((row) => this.publicPasswordReset(row)), total }
  }
  async decidePasswordReset(principal: Principal, id: string, value: unknown) {
    await this.ensurePasswordResetReady()
    const input = object(value)
    onlyFields(input, ['decision', 'reason', 'password'])
    if (input.decision !== 'approve' && input.decision !== 'reject') return fail(400, 'invalid_access_decision')
    if (input.decision === 'reject' && input.password !== undefined) return fail(400, 'unknown_field')
    const reason = text(input.reason, 'reason', 500)
    const requestId = text(id, 'id', 128)
    const passwordHash = input.decision === 'approve' ? await hashPassword(password(input.password)) : undefined
    return await this.store.transaction(async () => {
      const reviewer = await this.authenticateHash(principal.sessionHash)
      this.require(reviewer, 'access:approve')
      const row = await this.store.one<PasswordResetRow>(
        'SELECT * FROM password_reset_requests WHERE tenant_id=? AND id=?',
        reviewer.tenantId,
        requestId
      )
      if (!row) return fail(404, 'record_not_found')
      if (row.status !== 'pending') return fail(409, 'access_request_closed')
      if (row.user_id === reviewer.user.id) return fail(403, 'independent_review_required')
      const decidedAt = new Date(this.now()).toISOString()
      const complete = async (status: AccessStatus, decisionReason: string) => {
        await this.store.run(
          `UPDATE password_reset_requests SET status=?,reviewer_id=?,decision_reason=?,decided_at=?
           WHERE tenant_id=? AND id=? AND status='pending'`,
          status,
          reviewer.user.id,
          decisionReason,
          decidedAt,
          reviewer.tenantId,
          requestId
        )
        await this.audit(reviewer, `password_reset_${status}`, 'password_reset_requests', requestId)
        return this.publicPasswordReset(
          (await this.store.one<PasswordResetRow>('SELECT * FROM password_reset_requests WHERE id=?', requestId))!
        )
      }
      if (input.decision === 'reject') return complete('rejected', reason)
      if (!passwordHash) return fail(400, 'invalid_password')
      const user = await this.store.one<UserRow>(
        "SELECT * FROM users WHERE tenant_id=? AND id=? AND status='active'",
        reviewer.tenantId,
        row.user_id
      )
      if (!user) return complete('stale', 'target_unavailable')
      await this.store.run(
        'UPDATE users SET password_hash=? WHERE tenant_id=? AND id=?',
        passwordHash,
        reviewer.tenantId,
        row.user_id
      )
      await this.store.run('DELETE FROM sessions WHERE tenant_id=? AND user_id=?', reviewer.tenantId, row.user_id)
      return complete('approved', reason)
    })
  }
  private parseRole(input: Record<string, unknown>): Omit<Role, 'id'> {
    const code = text(input.code, 'role_code', 64)
    if (!/^[a-z][a-z0-9_-]*$/.test(code)) fail(400, 'invalid_role_code')
    if (
      !Array.isArray(input.permissions) ||
      input.permissions.length > 200 ||
      !input.permissions.every(
        (permission) =>
          typeof permission === 'string' &&
          (permissionCatalog.has(permission.startsWith('deny:') ? permission.slice(5) : permission) ||
            permission === '*:*' ||
            permission === 'deny:*:*' ||
            (/^(?:deny:)?[a-z][a-z0-9-]*:\*$/.test(permission) &&
              [...permissionCatalog].some((entry) =>
                entry.startsWith(
                  (permission.startsWith('deny:') ? permission.slice(5) : permission).split(':')[0] + ':'
                )
              )))
      )
    )
      return fail(400, 'invalid_permissions')
    return {
      name: text(input.name, 'name'),
      code,
      permissions: [...new Set(input.permissions as string[])],
      scopes: parseScopes(input.scopes),
    }
  }
  private async protectLastAdmin(principal: Principal, old: User, next?: Omit<User, 'id'>) {
    if (
      old.role !== reservedRole ||
      old.status !== 'active' ||
      (next?.role === reservedRole && next.status === 'active')
    )
      return
    const count =
      (
        await this.store.one<{ total: number }>(
          'SELECT COUNT(*) AS total FROM users WHERE tenant_id=? AND role=? AND status=?',
          principal.tenantId,
          reservedRole,
          'active'
        )
      )?.total ?? 0
    if (count <= 1) fail(409, 'last_tenant_admin')
  }
  private async protectReviewer(tenant: string, old: User, next?: Pick<User, 'role' | 'status'>) {
    if (
      old.status !== 'active' ||
      !permits((await this.role(tenant, old.role)).permissions, 'access:approve') ||
      (next?.status === 'active' && permits((await this.role(tenant, next.role)).permissions, 'access:approve'))
    )
      return
    if ((await this.countApprovers(tenant, [old.id])) < 2) fail(409, 'last_reviewer')
  }
  private async protectReviewerRole(tenant: string, old: Role, next: Role) {
    if (!permits(old.permissions, 'access:approve') || permits(next.permissions, 'access:approve')) return
    if ((await this.countApprovers(tenant, [], old.code)) < 2) fail(409, 'last_reviewer')
  }
  async write(
    principal: Principal,
    resource: 'users' | 'roles',
    action: 'create' | 'update' | 'delete',
    id: string | undefined,
    value: unknown
  ) {
    this.require(principal, `${resourcePermission[resource]}:${action}`, id)
    const input = action === 'delete' ? {} : object(value)
    onlyFields(
      input,
      resource === 'users' ? ['name', 'email', 'role', 'status', 'password'] : ['name', 'code', 'permissions', 'scopes']
    )
    const passwordHash = input.password === undefined ? undefined : await hashPassword(password(input.password))
    try {
      return await this.store.transaction(async () => {
        // Recheck after asynchronous password hashing, inside the write transaction.
        const actor = await this.authenticateHash(principal.sessionHash)
        this.require(actor, `${resourcePermission[resource]}:${action}`, id)
        const recordId = action === 'create' ? randomUUID() : text(id, 'id', 128)
        const old =
          action === 'create'
            ? undefined
            : await this.store.one<Record<string, unknown>>(
                `SELECT ${this.selectColumns(resource)} FROM ${resource} WHERE tenant_id=? AND id=?`,
                actor.tenantId,
                recordId
              )
        if (action !== 'create' && !old) fail(404, 'record_not_found')
        if (resource === 'roles') {
          const previous = old ? await this.publicRole(actor.tenantId, old as unknown as RoleRow) : undefined
          if (previous?.code === reservedRole || input.code === reservedRole) fail(409, 'protected_role')
          if (previous && !this.canDelegateRole(actor, previous)) fail(403, 'grant_escalation')
          if (action === 'delete') {
            if (
              await this.store.one(
                'SELECT id FROM users WHERE tenant_id=? AND role=? LIMIT 1',
                actor.tenantId,
                previous!.code
              )
            )
              fail(409, 'role_in_use')
            await this.store.run('DELETE FROM roles WHERE tenant_id=? AND id=?', actor.tenantId, recordId)
          } else {
            const next = this.parseRole({ ...previous, ...input })
            if (!this.canDelegateRole(actor, next as Role)) fail(403, 'grant_escalation')
            if (previous) await this.protectReviewerRole(actor.tenantId, previous, { ...previous, ...next })
            if (
              (await this.countApprovers(actor.tenantId, [actor.user.id])) > 0 &&
              ((action === 'create' && next.permissions.length > 0) ||
                (previous &&
                  JSON.stringify({ permissions: previous.permissions, scopes: previous.scopes }) !==
                    JSON.stringify({ permissions: next.permissions, scopes: next.scopes })))
            )
              fail(409, 'approval_required')
            if (
              previous &&
              previous.code !== next.code &&
              (await this.store.one(
                'SELECT id FROM users WHERE tenant_id=? AND role=? LIMIT 1',
                actor.tenantId,
                previous.code
              ))
            )
              fail(409, 'role_in_use')
            if (action === 'create')
              await this.store.run(
                'INSERT INTO roles VALUES (?,?,?,?,?)',
                recordId,
                actor.tenantId,
                next.name,
                next.code,
                JSON.stringify(next.permissions)
              )
            else
              await this.store.run(
                'UPDATE roles SET name=?,code=?,permissions=? WHERE tenant_id=? AND id=?',
                next.name,
                next.code,
                JSON.stringify(next.permissions),
                actor.tenantId,
                recordId
              )
            await this.saveScopes(actor.tenantId, next.code, next.scopes ?? {})
          }
        } else {
          const previous = old as unknown as User | undefined
          if (previous && !this.canDelegateRole(actor, await this.role(actor.tenantId, previous.role)))
            fail(403, 'grant_escalation')
          if (action === 'delete') {
            await this.protectLastAdmin(actor, previous!)
            await this.protectReviewer(actor.tenantId, previous!)
            await this.store.run('DELETE FROM users WHERE tenant_id=? AND id=?', actor.tenantId, recordId)
          } else {
            const merged = { ...previous, ...input }
            const next = {
              name: text(merged.name, 'name'),
              email: email(merged.email),
              role: text(merged.role, 'role', 64),
              status: merged.status,
            }
            if (next.status !== 'active' && next.status !== 'disabled') fail(400, 'invalid_status')
            const role = await this.role(actor.tenantId, next.role)
            if (!this.canDelegateRole(actor, role)) fail(403, 'grant_escalation')
            if (previous) await this.protectLastAdmin(actor, previous, next as Omit<User, 'id'>)
            if (previous) await this.protectReviewer(actor.tenantId, previous, next as Pick<User, 'role' | 'status'>)
            if (
              (await this.countApprovers(actor.tenantId, [actor.user.id])) > 0 &&
              ((action === 'create' && next.status === 'active' && role.permissions.length > 0) ||
                (previous &&
                  (next.role !== previous.role || (previous.status === 'disabled' && next.status === 'active'))))
            )
              fail(409, 'approval_required')
            if (action === 'create') {
              const principalId = randomUUID()
              await this.store.run(
                'INSERT INTO principals (id,created_at) VALUES (?,?)',
                principalId,
                new Date(this.now()).toISOString()
              )
              await this.store.run(
                `INSERT INTO users (id,tenant_id,name,email,role,status,password_hash,principal_id)
                 VALUES (?,?,?,?,?,?,?,?)`,
                recordId,
                actor.tenantId,
                next.name,
                next.email,
                next.role,
                String(next.status),
                passwordHash ?? null,
                principalId
              )
            } else {
              await this.store.run(
                'UPDATE users SET name=?,email=?,role=?,status=? WHERE tenant_id=? AND id=?',
                next.name,
                next.email,
                next.role,
                String(next.status),
                actor.tenantId,
                recordId
              )
              if (passwordHash !== undefined)
                await this.store.run(
                  'UPDATE users SET password_hash=? WHERE tenant_id=? AND id=?',
                  passwordHash,
                  actor.tenantId,
                  recordId
                )
              if (passwordHash !== undefined)
                await this.store.run('DELETE FROM sessions WHERE tenant_id=? AND user_id=?', actor.tenantId, recordId)
              if (next.role !== previous!.role || next.status !== previous!.status || next.email !== previous!.email)
                await this.store.run('DELETE FROM sessions WHERE tenant_id=? AND user_id=?', actor.tenantId, recordId)
            }
          }
        }
        await this.audit(actor, action, resource, recordId)
        if (action === 'delete') return undefined
        const row = (await this.store.one<Record<string, unknown>>(
          `SELECT ${this.selectColumns(resource)} FROM ${resource} WHERE tenant_id=? AND id=?`,
          actor.tenantId,
          recordId
        ))!
        return resource === 'roles' ? await this.publicRole(actor.tenantId, row as unknown as RoleRow) : row
      })
    } catch (error) {
      if (error instanceof BusinessError) throw error
      if (error && typeof error === 'object' && 'code' in error && error.code === '23505') fail(409, 'duplicate_record')
      throw error
    }
  }
  async beginAssistantAudit(principal: Principal, entry: { id: string; questionSummary: string; citations: string[] }) {
    await this.store.run(
      `INSERT INTO assistant_audit
        (id,tenant_id,principal_id,actor,question_summary,citations,status,error_code,created_at,completed_at)
       VALUES (?,?,?,?,?,?,?,?,?,?)`,
      entry.id,
      principal.tenantId,
      principal.principalId,
      principal.user.email,
      entry.questionSummary,
      JSON.stringify(entry.citations),
      'accepted',
      null,
      new Date(this.now()).toISOString(),
      null
    )
  }
  async finishAssistantAudit(
    principal: Principal,
    entry: { id: string; status: 'completed' | 'failed' | 'cancelled'; errorCode?: string | null }
  ) {
    const result = await this.store.run(
      `UPDATE assistant_audit SET status=?, error_code=?, completed_at=? WHERE id=? AND tenant_id=?`,
      entry.status,
      entry.errorCode ?? null,
      new Date(this.now()).toISOString(),
      entry.id,
      principal.tenantId
    )
    if (result.changes !== 1) fail(500, 'assistant_audit_failed')
  }
  async listAssistantAudit(principal: Principal, value: unknown) {
    this.require(principal, 'audit:read', undefined, true)
    const query = object(value)
    const page = Number(query.page ?? 1)
    const pageSize = Number(query.pageSize ?? 20)
    if (
      !Number.isSafeInteger(page) ||
      page < 1 ||
      page > 1_000_000 ||
      !Number.isInteger(pageSize) ||
      pageSize < 1 ||
      pageSize > 200
    )
      fail(400, 'invalid_pagination')
    const total =
      (
        await this.store.one<{ total: number }>(
          'SELECT COUNT(*) AS total FROM assistant_audit WHERE tenant_id=?',
          principal.tenantId
        )
      )?.total ?? 0
    const items = await this.store.all<Record<string, unknown>>(
      `SELECT id,tenant_id AS "tenantId",principal_id AS "principalId",actor,question_summary AS "questionSummary",
              citations,status,error_code AS "errorCode",created_at AS "createdAt",completed_at AS "completedAt"
       FROM assistant_audit WHERE tenant_id=? ORDER BY created_at DESC, id ASC LIMIT ? OFFSET ?`,
      principal.tenantId,
      pageSize,
      (page - 1) * pageSize
    )
    return {
      items: items.map((item) => ({
        ...item,
        citations: typeof item.citations === 'string' ? JSON.parse(item.citations) : item.citations,
      })),
      total,
      page,
      pageSize,
    }
  }
  oidcStatus() {
    return { enabled: this.oidc.enabled() && this.oidcReady(), appUrl: this.oidc.config?.appUrl ?? null }
  }
  private requireOidc() {
    if (!this.oidcReady()) return fail(503, 'oidc_migration_required')
    if (!this.oidc.enabled()) return fail(404, 'oidc_disabled')
    return this.oidc.requireConfig()
  }
  private async issueSession(user: UserRow, tenant: string) {
    const token = randomBytes(32).toString('base64url'),
      csrfToken = randomBytes(32).toString('base64url'),
      sessionId = randomUUID(),
      now = this.now(),
      expiresAt = now + this.sessionTtlMs
    const context = currentRequestContext()
    await this.store.run('DELETE FROM sessions WHERE expires_at<=?', now)
    await this.store.run(
      'DELETE FROM sessions WHERE hash IN (SELECT hash FROM sessions WHERE tenant_id=? AND user_id=? ORDER BY expires_at DESC OFFSET 9)',
      tenant,
      user.id
    )
    await this.store.run(
      `INSERT INTO sessions
        (hash,tenant_id,user_id,expires_at,id,csrf_hash,created_at,last_seen_at,ip_address,user_agent)
       VALUES (?,?,?,?,?,?,?,?,?,?)`,
      tokenHash(token),
      tenant,
      user.id,
      expiresAt,
      sessionId,
      tokenHash(csrfToken),
      now,
      now,
      context.ipAddress ?? null,
      context.userAgent ?? null
    )
    await this.audit({ tenantId: tenant, user, principalId: user.principal_id }, 'login', 'sessions', user.id)
    return { token, csrfToken, sessionId, tenantId: tenant, expiresAt, user: publicUser(user) }
  }
  private async saveOidcState(input: {
    state: string
    nonce: string
    verifier: string
    tenantId: string
    purpose: 'login' | 'bind' | 'totp'
    principalId: string | null
    redirectUri: string
  }) {
    const now = this.now()
    await this.store.run('DELETE FROM oidc_login_states WHERE expires_at<=?', now)
    await this.store.run(
      `INSERT INTO oidc_login_states
        (state_hash,nonce,code_verifier,tenant_id,purpose,principal_id,redirect_uri,expires_at)
       VALUES (?,?,?,?,?,?,?,?)`,
      hashOidcState(input.state),
      input.nonce,
      input.verifier,
      input.tenantId,
      input.purpose,
      input.principalId,
      input.redirectUri,
      now + OIDC_STATE_TTL_MS
    )
  }
  async beginOidcLogin(value: unknown) {
    const config = this.requireOidc()
    const input = object(value)
    onlyFields(input, ['tenantId'])
    const id = tenantId(input.tenantId)
    const tenant = await this.store.one<{ status: string }>('SELECT status FROM tenants WHERE id=?', id)
    if (!tenant || tenant.status !== 'active') return fail(401, 'invalid_credentials')
    const pkce = createPkce()
    const discovery = await this.oidc.discover()
    await this.saveOidcState({
      state: pkce.state,
      nonce: pkce.nonce,
      verifier: pkce.verifier,
      tenantId: id,
      purpose: 'login',
      principalId: null,
      redirectUri: config.redirectUri,
    })
    return {
      authorizationUrl: authorizationUrl(discovery, config, {
        state: pkce.state,
        nonce: pkce.nonce,
        challenge: pkce.challenge,
      }),
    }
  }
  async beginOidcBind(principal: Principal, value: unknown) {
    const config = this.requireOidc()
    const input = object(value)
    onlyFields(input, ['password', 'totpCode', 'recoveryCode'])
    const expectedHash = await this.checkCurrentPassword(principal, input.password)
    const authenticator = await this.store.one<TotpRow>(
      'SELECT * FROM totp_credentials WHERE principal_id=?',
      principal.principalId
    )
    if (authenticator?.enabled) await this.chargeSecondFactor(principal.principalId)
    const actor = await this.store.transaction(async () => {
      const current = await this.reauthenticate(principal, expectedHash)
      if (authenticator?.enabled) {
        await this.consumeSecondFactor(authenticator, input.totpCode, input.recoveryCode)
        await this.clearSecondFactorLimit(current.principalId)
      } else if (input.totpCode !== undefined || input.recoveryCode !== undefined) {
        return fail(400, 'totp_not_enabled')
      }
      const existing = await this.store.one(
        'SELECT subject FROM identity_bindings WHERE principal_id=? AND issuer=?',
        current.principalId,
        config.issuer
      )
      if (existing) return fail(409, 'oidc_already_bound')
      return current
    })
    const pkce = createPkce()
    const discovery = await this.oidc.discover()
    await this.saveOidcState({
      state: pkce.state,
      nonce: pkce.nonce,
      verifier: pkce.verifier,
      tenantId: actor.tenantId,
      purpose: 'bind',
      principalId: actor.principalId,
      redirectUri: config.redirectUri,
    })
    return {
      authorizationUrl: authorizationUrl(discovery, config, {
        state: pkce.state,
        nonce: pkce.nonce,
        challenge: pkce.challenge,
      }),
    }
  }
  async listOidcBindings(principal: Principal) {
    this.requireOidc()
    const actor = await this.authenticateHash(principal.sessionHash)
    return this.store.all<{ issuer: string; subject: string; createdAt: string }>(
      'SELECT issuer,subject,created_at AS "createdAt" FROM identity_bindings WHERE principal_id=? ORDER BY issuer',
      actor.principalId
    )
  }
  async unbindOidc(principal: Principal, value: unknown) {
    const config = this.requireOidc()
    const input = object(value)
    onlyFields(input, ['password', 'totpCode', 'recoveryCode'])
    const expectedHash = await this.checkCurrentPassword(principal, input.password)
    const authenticator = await this.store.one<TotpRow>(
      'SELECT * FROM totp_credentials WHERE principal_id=?',
      principal.principalId
    )
    if (authenticator?.enabled) await this.chargeSecondFactor(principal.principalId)
    return this.store.transaction(async () => {
      const actor = await this.reauthenticate(principal, expectedHash)
      if (authenticator?.enabled) {
        await this.consumeSecondFactor(authenticator, input.totpCode, input.recoveryCode)
        await this.clearSecondFactorLimit(actor.principalId)
      } else if (input.totpCode !== undefined || input.recoveryCode !== undefined) {
        return fail(400, 'totp_not_enabled')
      }
      const row = await this.store.one<UserRow>(
        'SELECT * FROM users WHERE tenant_id=? AND id=?',
        actor.tenantId,
        actor.user.id
      )
      if (!row?.password_hash) return fail(409, 'oidc_last_credential')
      const removed = await this.store.run(
        'DELETE FROM identity_bindings WHERE principal_id=? AND issuer=?',
        actor.principalId,
        config.issuer
      )
      if (!removed.changes) return fail(404, 'oidc_binding_not_found')
      await this.audit(actor, 'oidc_unbind', 'identity_bindings', actor.principalId)
      return { unbound: true as const }
    })
  }
  async completeOidc(value: unknown, sessionToken?: string) {
    const config = this.requireOidc()
    const input = object(value)
    onlyFields(input, ['code', 'state'])
    const code = text(input.code, 'code', 2048)
    const state = text(input.state, 'state', 256)
    if (!code || !state) return fail(400, 'oidc_invalid_callback')
    const pending = await this.store.transaction(async () => {
      const row = await this.store.one<{
        nonce: string
        code_verifier: string
        tenant_id: string
        purpose: 'login' | 'bind' | 'totp'
        principal_id: string | null
        redirect_uri: string
        expires_at: number
      }>('SELECT * FROM oidc_login_states WHERE state_hash=?', hashOidcState(state))
      await this.store.run('DELETE FROM oidc_login_states WHERE state_hash=?', hashOidcState(state))
      if (!row || Number(row.expires_at) <= this.now() || row.redirect_uri !== config.redirectUri)
        return fail(401, 'oidc_invalid_state')
      return row
    })
    const discovery = await this.oidc.discover()
    const idToken = await exchangeOidcCode(
      discovery,
      config,
      { code, verifier: pending.code_verifier },
      this.oidc.getFetch()
    )
    const identity = await verifyIdToken(idToken, discovery, config, pending.nonce, this.oidc.getFetch(), this.now())
    if (pending.purpose === 'bind') {
      if (!sessionToken) return fail(401, 'session_expired')
      const actor = await this.authenticate(sessionToken)
      if (actor.principalId !== pending.principal_id) return fail(403, 'oidc_bind_mismatch')
      return this.store.transaction(async () => {
        const taken = await this.store.one<{ principal_id: string }>(
          'SELECT principal_id FROM identity_bindings WHERE issuer=? AND subject=?',
          identity.issuer,
          identity.subject
        )
        if (taken && taken.principal_id !== actor.principalId) return fail(409, 'oidc_already_bound')
        const existing = await this.store.one(
          'SELECT subject FROM identity_bindings WHERE principal_id=? AND issuer=?',
          actor.principalId,
          identity.issuer
        )
        if (existing) return fail(409, 'oidc_already_bound')
        await this.store.run(
          'INSERT INTO identity_bindings (principal_id,issuer,subject,created_at) VALUES (?,?,?,?)',
          actor.principalId,
          identity.issuer,
          identity.subject,
          new Date(this.now()).toISOString()
        )
        await this.audit(actor, 'oidc_bind', 'identity_bindings', actor.principalId)
        return { bound: true as const, appUrl: config.appUrl }
      })
    }
    if (pending.purpose !== 'login') return fail(401, 'oidc_invalid_state')
    const binding = await this.store.one<{ principal_id: string }>(
      'SELECT principal_id FROM identity_bindings WHERE issuer=? AND subject=?',
      identity.issuer,
      identity.subject
    )
    if (!binding) return fail(401, 'oidc_unbound')
    const user = await this.store.one<UserRow>(
      'SELECT * FROM users WHERE tenant_id=? AND principal_id=?',
      pending.tenant_id,
      binding.principal_id
    )
    const tenant = await this.store.one<{ status: string }>('SELECT status FROM tenants WHERE id=?', pending.tenant_id)
    if (!user || user.status !== 'active' || tenant?.status !== 'active') return fail(401, 'oidc_unbound')
    const authenticator = await this.store.one<TotpRow>(
      'SELECT * FROM totp_credentials WHERE principal_id=?',
      user.principal_id
    )
    if (authenticator?.enabled) {
      const pendingToken = randomBytes(32).toString('base64url')
      const expiresAt = this.now() + OIDC_STATE_TTL_MS
      await this.saveOidcState({
        state: pendingToken,
        nonce: 'totp',
        verifier: user.id,
        tenantId: pending.tenant_id,
        purpose: 'totp',
        principalId: user.principal_id,
        redirectUri: config.redirectUri,
      })
      return { totpRequired: true as const, pendingToken, expiresAt, appUrl: config.appUrl }
    }
    return this.store.transaction(async () => ({
      ...(await this.issueSession(user, pending.tenant_id)),
      appUrl: config.appUrl,
    }))
  }
  async completeOidcTotp(value: unknown, pendingToken?: string) {
    const config = this.requireOidc()
    const input = object(value)
    onlyFields(input, ['totpCode', 'recoveryCode', 'pendingToken'])
    const token =
      (typeof input.pendingToken === 'string' && input.pendingToken.trim()) ||
      (typeof pendingToken === 'string' && pendingToken.trim()) ||
      ''
    if (!token) return fail(401, 'oidc_invalid_state')
    const pending = await this.store.transaction(async () => {
      const row = await this.store.one<{
        tenant_id: string
        purpose: string
        principal_id: string | null
        code_verifier: string
        expires_at: number
      }>('SELECT * FROM oidc_login_states WHERE state_hash=?', hashOidcState(token))
      await this.store.run('DELETE FROM oidc_login_states WHERE state_hash=?', hashOidcState(token))
      if (!row || row.purpose !== 'totp' || Number(row.expires_at) <= this.now() || !row.principal_id)
        return fail(401, 'oidc_invalid_state')
      return row
    })
    const user = await this.store.one<UserRow>(
      'SELECT * FROM users WHERE tenant_id=? AND id=? AND principal_id=?',
      pending.tenant_id,
      pending.code_verifier,
      pending.principal_id
    )
    if (!user || user.status !== 'active') return fail(401, 'oidc_unbound')
    const authenticator = await this.store.one<TotpRow>(
      'SELECT * FROM totp_credentials WHERE principal_id=?',
      user.principal_id
    )
    if (!authenticator?.enabled) return fail(400, 'totp_not_enabled')
    await this.chargeSecondFactor(user.principal_id)
    return this.store.transaction(async () => {
      const usedRecovery =
        (await this.consumeSecondFactor(authenticator, input.totpCode, input.recoveryCode)) === 'recovery'
      await this.clearSecondFactorLimit(user.principal_id)
      const session = await this.issueSession(user, pending.tenant_id)
      if (usedRecovery)
        await this.audit(
          { tenantId: pending.tenant_id, user, principalId: user.principal_id },
          'totp_recovery_login',
          'authenticators',
          user.principal_id
        )
      return { ...session, appUrl: config.appUrl }
    })
  }
  async listDepartments(principal: Principal) {
    this.requireOperations()
    return listDepartments(this.store, await this.authenticateHash(principal.sessionHash))
  }
  async createDepartment(principal: Principal, value: unknown) {
    this.requireOperations()
    try {
      return await this.store.transaction(async () => {
        const actor = await this.authenticateHash(principal.sessionHash)
        const created = await createDepartment(this.store, actor, value, this.now())
        await this.audit(actor, 'department_create', 'departments', created.id)
        return created
      })
    } catch (error) {
      if (error instanceof BusinessError) throw error
      if (error && typeof error === 'object' && 'code' in error && error.code === '23505') fail(409, 'duplicate_record')
      throw error
    }
  }
  async updateDepartment(principal: Principal, departmentId: string, value: unknown) {
    this.requireOperations()
    try {
      return await this.store.transaction(async () => {
        const actor = await this.authenticateHash(principal.sessionHash)
        const updated = await updateDepartment(this.store, actor, departmentId, value)
        await this.audit(actor, 'department_update', 'departments', departmentId)
        return updated
      })
    } catch (error) {
      if (error instanceof BusinessError) throw error
      if (error && typeof error === 'object' && 'code' in error && error.code === '23505') fail(409, 'duplicate_record')
      throw error
    }
  }
  async deleteDepartment(principal: Principal, departmentId: string) {
    this.requireOperations()
    return this.store.transaction(async () => {
      const actor = await this.authenticateHash(principal.sessionHash)
      const deleted = await deleteDepartment(this.store, actor, departmentId)
      await this.audit(actor, 'department_delete', 'departments', departmentId)
      return deleted
    })
  }
  async listDepartmentMembers(principal: Principal, departmentId: string) {
    this.requireOperations()
    return listDepartmentMembers(this.store, await this.authenticateHash(principal.sessionHash), departmentId)
  }
  async assignDepartment(principal: Principal, userId: string, value: unknown) {
    this.requireOperations()
    return this.store.transaction(async () => {
      const actor = await this.authenticateHash(principal.sessionHash)
      const assigned = await assignDepartment(this.store, actor, userId, value)
      await this.audit(actor, 'department_assign', 'users', userId)
      return assigned
    })
  }
  async listInvitations(principal: Principal) {
    this.requireOperations()
    return listInvitations(this.store, await this.authenticateHash(principal.sessionHash))
  }
  async createInvitation(principal: Principal, value: unknown) {
    this.requireOperations()
    return this.store.transaction(async () => {
      const actor = await this.authenticateHash(principal.sessionHash)
      const created = await createInvitation(this.store, actor, value, this.now())
      await this.audit(actor, 'invitation_create', 'invitations', created.id)
      return created
    })
  }
  async revokeInvitation(principal: Principal, id: string) {
    this.requireOperations()
    return this.store.transaction(async () => {
      const actor = await this.authenticateHash(principal.sessionHash)
      const revoked = await revokeInvitation(this.store, actor, id)
      await this.audit(actor, 'invitation_revoke', 'invitations', id)
      return revoked
    })
  }
  async previewInvitation(tenantId: string, token: string) {
    this.requireOperations()
    return previewInvitation(this.store, tenantId, token, this.now())
  }
  async acceptInvitation(value: unknown) {
    this.requireOperations()
    return this.store.transaction(async () => {
      const accepted = await acceptInvitation(this.store, value, this.now(), async (created) => {
        const existing = await this.store.one(
          'SELECT id FROM users WHERE tenant_id=? AND email=?',
          created.tenantId,
          created.email
        )
        if (existing) return fail(409, 'email_taken')
        const role = await this.store.one(
          'SELECT code FROM roles WHERE tenant_id=? AND code=?',
          created.tenantId,
          created.role
        )
        if (!role) return fail(400, 'invalid_role')
        const id = randomUUID()
        const principalId = randomUUID()
        await this.store.run(
          'INSERT INTO principals (id,created_at) VALUES (?,?)',
          principalId,
          new Date(this.now()).toISOString()
        )
        await this.store.run(
          `INSERT INTO users (id,tenant_id,name,email,role,status,password_hash,principal_id)
           VALUES (?,?,?,?,?,'active',?,?)`,
          id,
          created.tenantId,
          created.name,
          created.email,
          created.role,
          created.passwordHash,
          principalId
        )
        return { id }
      })
      await this.audit(
        {
          tenantId: accepted.tenantId,
          user: { id: accepted.id, name: '', email: accepted.email, role: '', status: 'active' },
        },
        'invitation_accept',
        'invitations',
        accepted.id
      )
      return accepted
    })
  }
  async changeOwnPassword(principal: Principal, value: unknown) {
    this.requireOperations()
    return this.store.transaction(async () => {
      const actor = await this.authenticateHash(principal.sessionHash)
      const result = await changeOwnPassword(this.store, actor, value, async () => {
        const row = await this.store.one<{ password_hash: string | null }>(
          'SELECT password_hash FROM users WHERE tenant_id=? AND id=?',
          actor.tenantId,
          actor.user.id
        )
        return row?.password_hash ?? null
      })
      await this.audit(actor, 'password_change', 'users', actor.user.id)
      return result
    })
  }
  async unlockSession(principal: Principal, value: unknown) {
    const actor = await this.authenticateHash(principal.sessionHash)
    const input = object(value)
    onlyFields(input, ['password'])
    const row = await this.store.one<{ password_hash: string | null }>(
      'SELECT password_hash FROM users WHERE tenant_id=? AND id=?',
      actor.tenantId,
      actor.user.id
    )
    if (!row?.password_hash || !(await verifyPassword(password(input.password), row.password_hash)))
      return fail(401, 'invalid_credentials')
    return { unlocked: true }
  }
  async resetMemberTotp(principal: Principal, userId: string) {
    this.requireOperations()
    return this.store.transaction(async () => {
      const actor = await this.authenticateHash(principal.sessionHash)
      const result = await resetMemberTotp(this.store, actor, userId)
      await this.audit(actor, 'totp_admin_reset', 'authenticators', userId)
      return result
    })
  }
  async offboardUser(principal: Principal, userId: string, value: unknown) {
    this.requireOperations()
    return this.store.transaction(async () => {
      const actor = await this.authenticateHash(principal.sessionHash)
      const result = await offboardUser(this.store, actor, userId, value, this.now())
      await this.audit(actor, 'user_offboard', 'users', userId)
      return result
    })
  }
  async verifyAuditChain(principal: Principal) {
    this.requireOperations()
    return verifyTenantAuditChain(this.store, await this.authenticateHash(principal.sessionHash))
  }
  async archiveAudit(principal: Principal, value: unknown) {
    this.requireOperations()
    return this.store.transaction(async () => {
      const actor = await this.authenticateHash(principal.sessionHash)
      const result = await archiveAudit(this.store, actor, value, this.now())
      await this.audit(actor, 'audit_archive', 'audit', actor.tenantId)
      return result
    })
  }
  async listAuditArchives(principal: Principal) {
    this.requireOperations()
    return listAuditArchives(this.store, await this.authenticateHash(principal.sessionHash))
  }
  async saveAuditWebhook(principal: Principal, value: unknown) {
    this.requireOperations()
    const input = object(value)
    onlyFields(input, ['url', 'secret', 'enabled'])
    await assertPublicHttpsUrl(text(input.url, 'url', 500))
    return this.store.transaction(async () => {
      const actor = await this.authenticateHash(principal.sessionHash)
      const saved = await saveAuditWebhook(this.store, actor, value, this.now())
      await this.audit(actor, 'audit_webhook_save', 'audit', actor.tenantId)
      return saved
    })
  }
  async getAuditWebhook(principal: Principal) {
    this.requireOperations()
    return getAuditWebhook(this.store, await this.authenticateHash(principal.sessionHash))
  }
  async flushAuditWebhooks() {
    if (!this.operationsReady()) return
    await flushAuditWebhooks(this.store)
  }
  async listContacts(principal: Principal, customerId: string) {
    this.requireOperations()
    return listContacts(this.store, await this.authenticateHash(principal.sessionHash), customerId)
  }
  async createContact(principal: Principal, customerId: string, value: unknown) {
    this.requireOperations()
    return this.store.transaction(async () => {
      const actor = await this.authenticateHash(principal.sessionHash)
      const created = await createContact(this.store, actor, customerId, value, this.now())
      await this.audit(actor, 'crm_contact_create', 'crm_contacts', created.id)
      return created
    })
  }
  async listTasks(principal: Principal, customerId: string) {
    this.requireOperations()
    return listTasks(this.store, await this.authenticateHash(principal.sessionHash), customerId)
  }
  async createTask(principal: Principal, customerId: string, value: unknown) {
    this.requireOperations()
    return this.store.transaction(async () => {
      const actor = await this.authenticateHash(principal.sessionHash)
      const created = await createTask(this.store, actor, customerId, value, this.now())
      await this.audit(actor, 'crm_task_create', 'crm_tasks', created.id)
      return created
    })
  }
  async completeTask(principal: Principal, taskId: string) {
    this.requireOperations()
    return this.store.transaction(async () => {
      const actor = await this.authenticateHash(principal.sessionHash)
      const result = await completeTask(this.store, actor, taskId, this.now())
      await this.audit(actor, 'crm_task_complete', 'crm_tasks', taskId)
      return result
    })
  }
  async listRelations(principal: Principal, customerId: string) {
    this.requireOperations()
    return listRelations(this.store, await this.authenticateHash(principal.sessionHash), customerId)
  }
  async createRelation(principal: Principal, customerId: string, value: unknown) {
    this.requireOperations()
    return this.store.transaction(async () => {
      const actor = await this.authenticateHash(principal.sessionHash)
      const created = await createRelation(this.store, actor, customerId, value, this.now())
      await this.audit(actor, 'crm_relation_create', 'crm_relations', created.id)
      return created
    })
  }
  async mergeCustomers(principal: Principal, value: unknown) {
    this.requireOperations()
    return this.store.transaction(async () => {
      const actor = await this.authenticateHash(principal.sessionHash)
      const result = await mergeCustomers(this.store, actor, value, this.now())
      await this.audit(actor, 'crm_merge', 'crm_customers', result.sourceId)
      return result
    })
  }
  async importCustomers(principal: Principal, value: unknown) {
    this.requireOperations()
    return this.store.transaction(async () => {
      const actor = await this.authenticateHash(principal.sessionHash)
      if ((await this.countApprovers(actor.tenantId, [actor.user.id])) > 0) {
        assertImportPayload(value)
        const created = await createTransferRequest(this.store, actor, 'import', value, 'Customer import', this.now())
        await this.audit(actor, 'crm_transfer_request', 'crm_transfer_requests', created.id)
        return { ...created, pending: true }
      }
      const result = await importCustomers(this.store, actor, value, this.now())
      await this.audit(actor, 'crm_import', 'crm_customers', actor.tenantId)
      return result
    })
  }
  async exportCustomers(
    principal: Principal,
    requestId?: string
  ): Promise<
    Awaited<ReturnType<typeof exportCustomers>> | { pending: true; id: string; kind: 'export'; status: 'pending' }
  > {
    this.requireOperations()
    const actor = await this.authenticateHash(principal.sessionHash)
    customerExportQuery(actor)
    if (requestId) {
      const result = await this.store.transaction(async () => {
        const current = await this.authenticateHash(principal.sessionHash)
        const exported = await consumeApprovedExport(this.store, current, requestId, this.now())
        await this.audit(current, 'crm_export', 'crm_customers', current.tenantId)
        return exported
      })
      return result
    }
    if ((await this.countApprovers(actor.tenantId, [actor.user.id])) > 0) {
      const open = await findOpenExportRequest(this.store, actor)
      if (open?.status === 'approved') return this.exportCustomers(principal, String(open.id))
      if (open?.status === 'pending') return { pending: true, id: String(open.id), kind: 'export', status: 'pending' }
      return this.store.transaction(async () => {
        const current = await this.authenticateHash(principal.sessionHash)
        customerExportQuery(current)
        const created = await createTransferRequest(this.store, current, 'export', {}, 'Customer export', this.now())
        await this.audit(current, 'crm_transfer_request', 'crm_transfer_requests', created.id)
        return { pending: true, id: created.id, kind: 'export' as const, status: 'pending' as const }
      })
    }
    return this.store.transaction(async () => {
      const current = await this.authenticateHash(principal.sessionHash)
      const result = await exportCustomers(this.store, current)
      await this.audit(current, 'crm_export', 'crm_customers', current.tenantId)
      return result
    })
  }
  async listTransferRequests(principal: Principal) {
    this.requireOperations()
    return listTransferRequests(this.store, await this.authenticateHash(principal.sessionHash))
  }
  async decideTransferRequest(principal: Principal, id: string, value: unknown) {
    this.requireOperations()
    return this.store.transaction(async () => {
      const actor = await this.authenticateHash(principal.sessionHash)
      const result = await decideTransferRequest(this.store, actor, id, value, this.now())
      await this.audit(actor, 'crm_transfer_decide', 'crm_transfer_requests', id)
      if (result.status === 'approved' && result.kind === 'import')
        await this.audit(actor, 'crm_import', 'crm_customers', actor.tenantId)
      return result
    })
  }
  async getScimStatus(principal: Principal) {
    this.requireOperations()
    return getScimStatus(this.store, await this.authenticateHash(principal.sessionHash))
  }
  async issueScimToken(principal: Principal) {
    this.requireOperations()
    return this.store.transaction(async () => {
      const actor = await this.authenticateHash(principal.sessionHash)
      const issued = await issueScimToken(this.store, actor, this.now())
      await this.audit(actor, 'scim_token_issue', 'scim_credentials', actor.tenantId)
      return issued
    })
  }
  async revokeScimToken(principal: Principal) {
    this.requireOperations()
    return this.store.transaction(async () => {
      const actor = await this.authenticateHash(principal.sessionHash)
      const revoked = await revokeScimToken(this.store, actor)
      await this.audit(actor, 'scim_token_revoke', 'scim_credentials', actor.tenantId)
      return revoked
    })
  }
  async authenticateScim(authorization: string | undefined) {
    this.requireOperations()
    return authenticateScim(this.store, authorization)
  }
  async listScimUsers(tenantId: string) {
    this.requireOperations()
    return listScimUsers(this.store, tenantId)
  }
  async getScimUser(tenantId: string, id: string) {
    this.requireOperations()
    return getScimUser(this.store, tenantId, id)
  }
  private async ensureMfeWorkflowReady() {
    if (this.schemaVersion >= 12) return
    const { version } = await verifyPostgresEnterpriseDatabase(this.store, { allowPrevious: true })
    if (version < 12) return fail(409, 'schema_upgrade_required')
    this.schemaVersion = version
  }
  async listMfeWorkflow(principal: Principal, resource: WorkflowResource) {
    await this.ensureMfeWorkflowReady()
    const actor = await this.authenticateHash(principal.sessionHash)
    return this.store.all<Record<string, unknown>>(...workflowList(actor, resource))
  }
  async getMfeWorkflow(principal: Principal, resource: WorkflowResource, id: string) {
    await this.ensureMfeWorkflowReady()
    const actor = await this.authenticateHash(principal.sessionHash)
    return (
      (await this.store.one<Record<string, unknown>>(...workflowGet(actor, resource, id))) ??
      fail(404, 'record_not_found')
    )
  }
  async createMfeRequirement(principal: Principal, value: unknown) {
    await this.ensureMfeWorkflowReady()
    return this.store.transaction(async () => {
      const actor = await this.authenticateHash(principal.sessionHash)
      const plan = createRequirementPlan(actor, value, this.now())
      await this.store.run(...plan.query)
      await this.audit(actor, 'mfe_requirement_create', 'mfe_requirements', plan.id)
      return this.store.one<Record<string, unknown>>(...workflowGet(actor, 'requirements', plan.id))
    })
  }
  async updateMfeRequirement(principal: Principal, id: string, value: unknown) {
    await this.ensureMfeWorkflowReady()
    return this.store.transaction(async () => {
      const actor = await this.authenticateHash(principal.sessionHash)
      const plan = updateRequirementPlan(actor, id, value, this.now())
      if (!(await this.store.one(...workflowGet(actor, 'requirements', plan.id)))) return fail(404, 'record_not_found')
      if (await this.store.one(...requirementHasTests(actor, plan.id))) return fail(409, 'requirement_has_tests')
      if ((await this.store.run(...plan.query)).changes !== 1) return fail(404, 'record_not_found')
      await this.audit(actor, 'mfe_requirement_update', 'mfe_requirements', plan.id)
      return this.store.one<Record<string, unknown>>(...workflowGet(actor, 'requirements', plan.id))
    })
  }
  async createMfeTestTask(principal: Principal, value: unknown) {
    await this.ensureMfeWorkflowReady()
    return this.store.transaction(async () => {
      const actor = await this.authenticateHash(principal.sessionHash)
      const plan = createTestTaskPlan(actor, value, this.now())
      if (!(await this.store.one(...workflowGet(actor, 'requirements', plan.requirementId))))
        return fail(404, 'record_not_found')
      await this.store.run(...plan.query)
      await this.store.run(...updateRequirementFromTests(actor, plan.requirementId, plan.time))
      await this.audit(actor, 'mfe_test_create', 'mfe_test_tasks', plan.id)
      return this.store.one<Record<string, unknown>>(...workflowGet(actor, 'test-tasks', plan.id))
    })
  }
  async completeMfeTestTask(principal: Principal, id: string, value: unknown) {
    await this.ensureMfeWorkflowReady()
    return this.store.transaction(async () => {
      const actor = await this.authenticateHash(principal.sessionHash)
      const plan = completeTestTaskPlan(actor, id, value, this.now())
      const previous = await this.store.one<{ requirementId: string }>(...workflowGet(actor, 'test-tasks', plan.id))
      if (!previous) return fail(404, 'record_not_found')
      if ((await this.store.run(...plan.query)).changes !== 1) return fail(404, 'record_not_found')
      await this.store.run(...updateRequirementFromTests(actor, previous.requirementId, plan.time))
      await this.audit(actor, 'mfe_test_complete', 'mfe_test_tasks', plan.id)
      return this.store.one<Record<string, unknown>>(...workflowGet(actor, 'test-tasks', plan.id))
    })
  }
  async createScimUser(tenantId: string, value: unknown) {
    this.requireOperations()
    return this.store.transaction(async () => {
      const created = await createScimUser(this.store, tenantId, value, this.now())
      await this.audit(
        { tenantId, user: { id: 'scim', name: 'SCIM', email: 'scim', role: '', status: 'active' } },
        'scim_user_create',
        'users',
        String(created.id)
      )
      return created
    })
  }
  async patchScimUser(tenantId: string, id: string, value: unknown) {
    this.requireOperations()
    return this.store.transaction(async () => {
      const updated = await patchScimUser(this.store, tenantId, id, value)
      await this.audit(
        { tenantId, user: { id: 'scim', name: 'SCIM', email: 'scim', role: '', status: 'active' } },
        'scim_user_update',
        'users',
        id
      )
      return updated
    })
  }
  async listScimGroups(tenantId: string) {
    this.requireOperations()
    return listScimGroups(this.store, tenantId)
  }
  async createScimGroup(tenantId: string, value: unknown) {
    this.requireOperations()
    return this.store.transaction(async () => {
      const created = await createScimGroup(this.store, tenantId, value, this.now())
      await this.audit(
        { tenantId, user: { id: 'scim', name: 'SCIM', email: 'scim', role: '', status: 'active' } },
        'scim_group_create',
        'departments',
        String(created.id)
      )
      return created
    })
  }
  async patchScimGroup(tenantId: string, id: string, value: unknown) {
    this.requireOperations()
    return this.store.transaction(async () => {
      const updated = await patchScimGroup(this.store, tenantId, id, value)
      await this.audit(
        { tenantId, user: { id: 'scim', name: 'SCIM', email: 'scim', role: '', status: 'active' } },
        'scim_group_update',
        'departments',
        id
      )
      return updated
    })
  }
}
