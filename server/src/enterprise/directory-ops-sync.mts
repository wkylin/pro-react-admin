import { randomBytes, randomUUID } from 'node:crypto'
import { email, fail, hashesEqual, object, onlyFields, permits, text, tokenHash, type Principal } from './domain.mts'
import { importCustomersSync } from './control-ops-sync.mts'
import type { EnterpriseStore } from './store.mts'

type Row = Record<string, unknown>

function requirePermission(principal: Principal, permission: string) {
  if (!permits(principal.role.permissions, permission)) return fail(403, 'forbidden')
}

function iso(now: number) {
  return new Date(now).toISOString()
}

export function findOpenExportRequestSync(store: EnterpriseStore, principal: Principal) {
  return store.one<Row>(
    `SELECT * FROM crm_transfer_requests
     WHERE tenant_id=? AND requester_id=? AND kind='export' AND status IN ('pending','approved')
     ORDER BY created_at DESC,id LIMIT 1`,
    principal.tenantId,
    principal.user.id
  )
}

export function createTransferRequestSync(
  store: EnterpriseStore,
  principal: Principal,
  kind: 'export' | 'import',
  payload: unknown,
  reason: string,
  now: number
) {
  requirePermission(principal, kind === 'export' ? 'crm:export' : 'crm:import')
  const id = randomUUID()
  store.run(
    `INSERT INTO crm_transfer_requests
     (id,tenant_id,kind,status,requester_id,payload_json,reason,created_at)
     VALUES (?,?,?,'pending',?,?,?,?)`,
    id,
    principal.tenantId,
    kind,
    principal.user.id,
    JSON.stringify(payload ?? {}),
    text(reason, 'reason', 200),
    iso(now)
  )
  return { id, kind, status: 'pending' as const }
}

export function decideTransferRequestSync(
  store: EnterpriseStore,
  principal: Principal,
  id: string,
  value: unknown,
  now: number
) {
  requirePermission(principal, 'access:approve')
  const input = object(value)
  onlyFields(input, ['decision', 'reason'])
  const decision =
    input.decision === 'approved' || input.decision === 'rejected' ? input.decision : fail(400, 'invalid_decision')
  const reason = text(input.reason, 'reason', 200)
  const requestId = text(id, 'id', 128)
  const row = store.one<Row>(
    'SELECT * FROM crm_transfer_requests WHERE tenant_id=? AND id=?',
    principal.tenantId,
    requestId
  )
  if (!row) return fail(404, 'record_not_found')
  if (row.status !== 'pending') return fail(409, 'stale_request')
  if (row.requester_id === principal.user.id) return fail(403, 'self_review')
  if (decision === 'approved' && row.kind === 'import') {
    const requester = store.one<{
      id: string
      name: string
      email: string
      role: string
      status: 'active' | 'disabled'
    }>(
      'SELECT id,name,email,role,status FROM users WHERE tenant_id=? AND id=?',
      principal.tenantId,
      String(row.requester_id)
    )
    if (!requester || requester.status !== 'active') return fail(409, 'stale_request')
    const role = store.one<{ id: string; name: string; code: string; permissions: string }>(
      'SELECT id,name,code,permissions FROM roles WHERE tenant_id=? AND code=?',
      principal.tenantId,
      requester.role
    )
    if (!role) return fail(409, 'stale_request')
    importCustomersSync(
      store,
      {
        ...principal,
        user: requester,
        role: { id: role.id, name: role.name, code: role.code, permissions: JSON.parse(role.permissions) as string[] },
      },
      JSON.parse(String(row.payload_json)),
      now
    )
  }
  store.run(
    `UPDATE crm_transfer_requests
     SET status=?,reviewer_id=?,decision_reason=?,decided_at=?
     WHERE tenant_id=? AND id=?`,
    decision,
    principal.user.id,
    reason,
    iso(now),
    principal.tenantId,
    requestId
  )
  return { id: requestId, kind: row.kind, status: decision }
}

export function markExportConsumedSync(store: EnterpriseStore, principal: Principal, id: string, now: number) {
  requirePermission(principal, 'crm:export')
  const requestId = text(id, 'id', 128)
  const row = store.one<Row>(
    'SELECT * FROM crm_transfer_requests WHERE tenant_id=? AND id=?',
    principal.tenantId,
    requestId
  )
  if (!row || row.kind !== 'export') return fail(404, 'record_not_found')
  if (row.requester_id !== principal.user.id) return fail(403, 'forbidden')
  if (row.status !== 'approved') return fail(409, 'export_not_approved')
  store.run(
    `UPDATE crm_transfer_requests SET status='consumed',consumed_at=? WHERE tenant_id=? AND id=?`,
    iso(now),
    principal.tenantId,
    requestId
  )
  return requestId
}

export function issueScimTokenSync(store: EnterpriseStore, principal: Principal, now: number) {
  requirePermission(principal, 'user:update')
  const token = randomBytes(32).toString('hex')
  store.run('DELETE FROM scim_credentials WHERE tenant_id=?', principal.tenantId)
  store.run(
    'INSERT INTO scim_credentials (tenant_id,token_hash,created_at) VALUES (?,?,?)',
    principal.tenantId,
    tokenHash(token),
    iso(now)
  )
  return { token, enabled: true, createdAt: iso(now) }
}

export function revokeScimTokenSync(store: EnterpriseStore, principal: Principal) {
  requirePermission(principal, 'user:update')
  store.run('DELETE FROM scim_credentials WHERE tenant_id=?', principal.tenantId)
  return { enabled: false }
}

export function authenticateScimSync(store: EnterpriseStore, authorization: string | undefined) {
  const token = authorization?.startsWith('Bearer ') ? authorization.slice(7).trim() : ''
  if (!token) return fail(401, 'scim_unauthorized')
  const hash = tokenHash(token)
  const row = store.one<{ tenant_id: string; token_hash: string }>(
    'SELECT tenant_id,token_hash FROM scim_credentials WHERE token_hash=?',
    hash
  )
  if (!row || !hashesEqual(row.token_hash, hash)) return fail(401, 'scim_unauthorized')
  return { tenantId: row.tenant_id }
}

function scimUser(row: Row) {
  return {
    schemas: ['urn:ietf:params:scim:schemas:core:2.0:User'],
    id: row.id,
    userName: row.email,
    displayName: row.name,
    active: row.status === 'active',
    emails: [{ value: row.email, primary: true }],
  }
}

function provisionedRoleSync(store: EnterpriseStore, tenantId: string) {
  const roles = store.all<{ code: string; permissions: string }>(
    'SELECT code,permissions FROM roles WHERE tenant_id=?',
    tenantId
  )
  const empty = roles.find((role) => role.permissions === '[]')
  if (empty) return empty.code
  const code = 'scim-provisioned'
  store.run(
    'INSERT INTO roles (id,tenant_id,name,code,permissions) VALUES (?,?,?,?,?) ON CONFLICT (tenant_id,code) DO NOTHING',
    randomUUID(),
    tenantId,
    'SCIM provisioned',
    code,
    '[]'
  )
  const role = store.one<{ permissions: string }>(
    'SELECT permissions FROM roles WHERE tenant_id=? AND code=?',
    tenantId,
    code
  )
  if (!role || role.permissions !== '[]') return fail(409, 'scim_role_conflict')
  return code
}

export function createScimUserSync(store: EnterpriseStore, tenantId: string, value: unknown, now: number) {
  const input = object(value)
  const userName = email(input.userName ?? (Array.isArray(input.emails) ? object(input.emails[0]).value : undefined))
  const displayName = text(input.displayName ?? userName, 'name', 80)
  const active = input.active === false ? 'disabled' : 'active'
  if (store.one('SELECT id FROM users WHERE tenant_id=? AND email=?', tenantId, userName))
    return fail(409, 'email_taken')
  const role = provisionedRoleSync(store, tenantId)
  const id = randomUUID()
  const principalId = randomUUID()
  store.run('INSERT INTO principals (id,created_at) VALUES (?,?)', principalId, iso(now))
  store.run(
    `INSERT INTO users (id,tenant_id,name,email,role,status,password_hash,principal_id)
     VALUES (?,?,?,?,?,?,NULL,?)`,
    id,
    tenantId,
    displayName,
    userName,
    role,
    active,
    principalId
  )
  return scimUser({ id, name: displayName, email: userName, status: active })
}

export function patchScimUserSync(store: EnterpriseStore, tenantId: string, id: string, value: unknown) {
  const userId = text(id, 'id', 128)
  const current = store.one<{ id: string; name: string; email: string; role: string; status: string }>(
    'SELECT id,name,email,role,status FROM users WHERE tenant_id=? AND id=?',
    tenantId,
    userId
  )
  if (!current) return fail(404, 'record_not_found')
  const input = object(value)
  const nextName = input.displayName === undefined ? current.name : text(input.displayName, 'name', 80)
  const nextEmail = input.userName === undefined ? current.email : email(input.userName)
  const nextStatus = input.active === undefined ? current.status : input.active === false ? 'disabled' : 'active'
  if (nextEmail !== current.email) {
    const taken = store.one('SELECT id FROM users WHERE tenant_id=? AND email=? AND id<>?', tenantId, nextEmail, userId)
    if (taken) return fail(409, 'email_taken')
  }
  if (current.role === 'tenant-admin' && current.status === 'active' && nextStatus === 'disabled') {
    const admins = store.one<{ count: number }>(
      `SELECT COUNT(*) AS count FROM users WHERE tenant_id=? AND role='tenant-admin' AND status='active'`,
      tenantId
    )
    if ((admins?.count ?? 0) < 2) return fail(409, 'last_admin')
  }
  store.run(
    'UPDATE users SET name=?,email=?,status=? WHERE tenant_id=? AND id=?',
    nextName,
    nextEmail,
    nextStatus,
    tenantId,
    userId
  )
  if (nextStatus === 'disabled') store.run('DELETE FROM sessions WHERE tenant_id=? AND user_id=?', tenantId, userId)
  return scimUser({ id: userId, name: nextName, email: nextEmail, status: nextStatus })
}

export function createScimGroupSync(store: EnterpriseStore, tenantId: string, value: unknown, now: number) {
  const input = object(value)
  const name = text(input.displayName, 'name', 80)
  const id = randomUUID()
  store.run('INSERT INTO departments (id,tenant_id,name,created_at) VALUES (?,?,?,?)', id, tenantId, name, iso(now))
  return {
    schemas: ['urn:ietf:params:scim:schemas:core:2.0:Group'],
    id,
    displayName: name,
    members: [],
  }
}

export function patchScimGroupSync(store: EnterpriseStore, tenantId: string, id: string, value: unknown) {
  const groupId = text(id, 'id', 128)
  const group = store.one<{ id: string; name: string }>(
    'SELECT id,name FROM departments WHERE tenant_id=? AND id=?',
    tenantId,
    groupId
  )
  if (!group) return fail(404, 'record_not_found')
  const input = object(value)
  if (input.displayName !== undefined) {
    group.name = text(input.displayName, 'name', 80)
    store.run('UPDATE departments SET name=? WHERE tenant_id=? AND id=?', group.name, tenantId, groupId)
  }
  if (Array.isArray(input.members)) {
    store.run('UPDATE users SET department_id=NULL WHERE tenant_id=? AND department_id=?', tenantId, groupId)
    for (const member of input.members) {
      const userId = text(object(member).value, 'id', 128)
      if (!store.one('SELECT id FROM users WHERE tenant_id=? AND id=?', tenantId, userId))
        return fail(404, 'record_not_found')
      store.run('UPDATE users SET department_id=? WHERE tenant_id=? AND id=?', groupId, tenantId, userId)
    }
  }
  const members = store.all<{ id: string; name: string }>(
    'SELECT id,name FROM users WHERE tenant_id=? AND department_id=? ORDER BY name,id',
    tenantId,
    groupId
  )
  return {
    schemas: ['urn:ietf:params:scim:schemas:core:2.0:Group'],
    id: group.id,
    displayName: group.name,
    members: members.map((member) => ({ value: member.id, display: member.name })),
  }
}
