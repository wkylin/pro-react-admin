import { randomBytes, randomUUID } from 'node:crypto'
import { email, fail, hashesEqual, object, onlyFields, permits, text, tokenHash, type Principal } from './domain.mts'
import { exportCustomers, importCustomers } from './control-ops.mts'
import type { EnterpriseStore } from './store.mts'
import type { PostgresEnterpriseStore } from './postgres-store.mts'

export type DirectoryStore = EnterpriseStore | PostgresEnterpriseStore
type Row = Record<string, unknown>

function requirePermission(principal: Principal, permission: string) {
  if (!permits(principal.role.permissions, permission)) return fail(403, 'forbidden')
}

function iso(now: number) {
  return new Date(now).toISOString()
}

function publicTransfer(row: Row) {
  return {
    id: row.id,
    kind: row.kind,
    status: row.status,
    requesterId: row.requester_id,
    reason: row.reason,
    reviewerId: row.reviewer_id ?? null,
    decisionReason: row.decision_reason ?? null,
    createdAt: row.created_at,
    decidedAt: row.decided_at ?? null,
    consumedAt: row.consumed_at ?? null,
  }
}

export async function listTransferRequests(store: DirectoryStore, principal: Principal) {
  const canReview = permits(principal.role.permissions, 'access:approve')
  const canExport = permits(principal.role.permissions, 'crm:export')
  const canImport = permits(principal.role.permissions, 'crm:import')
  if (!canReview && !canExport && !canImport) return fail(403, 'forbidden')
  const rows = canReview
    ? await store.all<Row>(
        `SELECT id,kind,status,requester_id,reason,reviewer_id,decision_reason,created_at,decided_at,consumed_at
         FROM crm_transfer_requests WHERE tenant_id=? ORDER BY created_at DESC,id LIMIT 200`,
        principal.tenantId
      )
    : await store.all<Row>(
        `SELECT id,kind,status,requester_id,reason,reviewer_id,decision_reason,created_at,decided_at,consumed_at
         FROM crm_transfer_requests WHERE tenant_id=? AND requester_id=? ORDER BY created_at DESC,id LIMIT 200`,
        principal.tenantId,
        principal.user.id
      )
  return rows.map(publicTransfer)
}

export function assertImportPayload(value: unknown) {
  const input = object(value)
  onlyFields(input, ['rows'])
  if (!Array.isArray(input.rows) || input.rows.length < 1 || input.rows.length > 200) return fail(400, 'invalid_import')
  return input
}

export async function findOpenExportRequest(store: DirectoryStore, principal: Principal) {
  return store.one<Row>(
    `SELECT * FROM crm_transfer_requests
     WHERE tenant_id=? AND requester_id=? AND kind='export' AND status IN ('pending','approved')
     ORDER BY created_at DESC,id LIMIT 1`,
    principal.tenantId,
    principal.user.id
  )
}

export async function createTransferRequest(
  store: DirectoryStore,
  principal: Principal,
  kind: 'export' | 'import',
  payload: unknown,
  reason: string,
  now: number
) {
  requirePermission(principal, kind === 'export' ? 'crm:export' : 'crm:import')
  const id = randomUUID()
  await store.run(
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

export async function decideTransferRequest(
  store: DirectoryStore,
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
  const row = await store.one<Row>(
    'SELECT * FROM crm_transfer_requests WHERE tenant_id=? AND id=?',
    principal.tenantId,
    requestId
  )
  if (!row) return fail(404, 'record_not_found')
  if (row.status !== 'pending') return fail(409, 'stale_request')
  if (row.requester_id === principal.user.id) return fail(403, 'self_review')
  if (decision === 'approved' && row.kind === 'import') {
    const requester = await store.one<{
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
    const role = await store.one<{ id: string; name: string; code: string; permissions: string }>(
      'SELECT id,name,code,permissions FROM roles WHERE tenant_id=? AND code=?',
      principal.tenantId,
      requester.role
    )
    if (!role) return fail(409, 'stale_request')
    await importCustomers(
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
  await store.run(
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

export async function consumeApprovedExport(store: DirectoryStore, principal: Principal, id: string, now: number) {
  requirePermission(principal, 'crm:export')
  const requestId = text(id, 'id', 128)
  const row = await store.one<Row>(
    'SELECT * FROM crm_transfer_requests WHERE tenant_id=? AND id=?',
    principal.tenantId,
    requestId
  )
  if (!row || row.kind !== 'export') return fail(404, 'record_not_found')
  if (row.requester_id !== principal.user.id) return fail(403, 'forbidden')
  if (row.status !== 'approved') return fail(409, 'export_not_approved')
  const result = await exportCustomers(store, principal)
  await store.run(
    `UPDATE crm_transfer_requests SET status='consumed',consumed_at=? WHERE tenant_id=? AND id=?`,
    iso(now),
    principal.tenantId,
    requestId
  )
  return result
}

export async function getScimStatus(store: DirectoryStore, principal: Principal) {
  requirePermission(principal, 'user:update')
  const row = await store.one<{ created_at: string }>(
    'SELECT created_at FROM scim_credentials WHERE tenant_id=?',
    principal.tenantId
  )
  return { enabled: Boolean(row), createdAt: row?.created_at ?? null }
}

export async function issueScimToken(store: DirectoryStore, principal: Principal, now: number) {
  requirePermission(principal, 'user:update')
  const token = randomBytes(32).toString('hex')
  await store.run('DELETE FROM scim_credentials WHERE tenant_id=?', principal.tenantId)
  await store.run(
    'INSERT INTO scim_credentials (tenant_id,token_hash,created_at) VALUES (?,?,?)',
    principal.tenantId,
    tokenHash(token),
    iso(now)
  )
  return { token, enabled: true, createdAt: iso(now) }
}

export async function revokeScimToken(store: DirectoryStore, principal: Principal) {
  requirePermission(principal, 'user:update')
  await store.run('DELETE FROM scim_credentials WHERE tenant_id=?', principal.tenantId)
  return { enabled: false }
}

export async function authenticateScim(store: DirectoryStore, authorization: string | undefined) {
  const token = authorization?.startsWith('Bearer ') ? authorization.slice(7).trim() : ''
  if (!token) return fail(401, 'scim_unauthorized')
  const hash = tokenHash(token)
  const row = await store.one<{ tenant_id: string; token_hash: string }>(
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

function scimGroup(row: Row, members: Array<{ id: string; name: string }>) {
  return {
    schemas: ['urn:ietf:params:scim:schemas:core:2.0:Group'],
    id: row.id,
    displayName: row.name,
    members: members.map((member) => ({ value: member.id, display: member.name })),
  }
}

async function provisionedRole(store: DirectoryStore, tenantId: string) {
  const roles = await store.all<{ code: string; permissions: string }>(
    'SELECT code,permissions FROM roles WHERE tenant_id=?',
    tenantId
  )
  const empty = roles.find((role) => role.permissions === '[]')
  if (empty) return empty.code
  const code = 'scim-provisioned'
  await store.run(
    'INSERT INTO roles (id,tenant_id,name,code,permissions) VALUES (?,?,?,?,?) ON CONFLICT (tenant_id,code) DO NOTHING',
    randomUUID(),
    tenantId,
    'SCIM provisioned',
    code,
    '[]'
  )
  const role = await store.one<{ permissions: string }>(
    'SELECT permissions FROM roles WHERE tenant_id=? AND code=?',
    tenantId,
    code
  )
  if (!role || role.permissions !== '[]') return fail(409, 'scim_role_conflict')
  return code
}

export async function listScimUsers(store: DirectoryStore, tenantId: string) {
  const rows = await store.all<Row>(
    'SELECT id,name,email,status FROM users WHERE tenant_id=? ORDER BY email,id',
    tenantId
  )
  return {
    schemas: ['urn:ietf:params:scim:api:messages:2.0:ListResponse'],
    totalResults: rows.length,
    Resources: rows.map(scimUser),
  }
}

export async function getScimUser(store: DirectoryStore, tenantId: string, id: string) {
  const row = await store.one<Row>(
    'SELECT id,name,email,status FROM users WHERE tenant_id=? AND id=?',
    tenantId,
    text(id, 'id', 128)
  )
  if (!row) return fail(404, 'record_not_found')
  return scimUser(row)
}

export async function createScimUser(store: DirectoryStore, tenantId: string, value: unknown, now: number) {
  const input = object(value)
  const userName = email(input.userName ?? (Array.isArray(input.emails) ? object(input.emails[0]).value : undefined))
  const displayName = text(input.displayName ?? userName, 'name', 80)
  const active = input.active === false ? 'disabled' : 'active'
  if (await store.one('SELECT id FROM users WHERE tenant_id=? AND email=?', tenantId, userName))
    return fail(409, 'email_taken')
  const role = await provisionedRole(store, tenantId)
  const id = randomUUID()
  const principalId = randomUUID()
  await store.run('INSERT INTO principals (id,created_at) VALUES (?,?)', principalId, iso(now))
  await store.run(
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

export async function patchScimUser(store: DirectoryStore, tenantId: string, id: string, value: unknown) {
  const userId = text(id, 'id', 128)
  const current = await store.one<{ id: string; name: string; email: string; role: string; status: string }>(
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
    const taken = await store.one(
      'SELECT id FROM users WHERE tenant_id=? AND email=? AND id<>?',
      tenantId,
      nextEmail,
      userId
    )
    if (taken) return fail(409, 'email_taken')
  }
  if (current.role === 'tenant-admin' && current.status === 'active' && nextStatus === 'disabled') {
    const admins = await store.one<{ count: number }>(
      `SELECT COUNT(*) AS count FROM users WHERE tenant_id=? AND role='tenant-admin' AND status='active'`,
      tenantId
    )
    if ((admins?.count ?? 0) < 2) return fail(409, 'last_admin')
  }
  await store.run(
    'UPDATE users SET name=?,email=?,status=? WHERE tenant_id=? AND id=?',
    nextName,
    nextEmail,
    nextStatus,
    tenantId,
    userId
  )
  if (nextStatus === 'disabled')
    await store.run('DELETE FROM sessions WHERE tenant_id=? AND user_id=?', tenantId, userId)
  return scimUser({ id: userId, name: nextName, email: nextEmail, status: nextStatus })
}

export async function listScimGroups(store: DirectoryStore, tenantId: string) {
  const rows = await store.all<Row>('SELECT id,name FROM departments WHERE tenant_id=? ORDER BY name,id', tenantId)
  const resources = []
  for (const row of rows) {
    const members = await store.all<{ id: string; name: string }>(
      'SELECT id,name FROM users WHERE tenant_id=? AND department_id=? ORDER BY name,id',
      tenantId,
      String(row.id)
    )
    resources.push(scimGroup(row, members))
  }
  return {
    schemas: ['urn:ietf:params:scim:api:messages:2.0:ListResponse'],
    totalResults: resources.length,
    Resources: resources,
  }
}

export async function createScimGroup(store: DirectoryStore, tenantId: string, value: unknown, now: number) {
  const input = object(value)
  const name = text(input.displayName, 'name', 80)
  const id = randomUUID()
  await store.run(
    'INSERT INTO departments (id,tenant_id,name,created_at) VALUES (?,?,?,?)',
    id,
    tenantId,
    name,
    iso(now)
  )
  return scimGroup({ id, name }, [])
}

export async function patchScimGroup(store: DirectoryStore, tenantId: string, id: string, value: unknown) {
  const groupId = text(id, 'id', 128)
  const group = await store.one<Row>('SELECT id,name FROM departments WHERE tenant_id=? AND id=?', tenantId, groupId)
  if (!group) return fail(404, 'record_not_found')
  const input = object(value)
  if (input.displayName !== undefined) {
    const name = text(input.displayName, 'name', 80)
    await store.run('UPDATE departments SET name=? WHERE tenant_id=? AND id=?', name, tenantId, groupId)
    group.name = name
  }
  if (Array.isArray(input.members)) {
    await store.run('UPDATE users SET department_id=NULL WHERE tenant_id=? AND department_id=?', tenantId, groupId)
    for (const member of input.members) {
      const userId = text(object(member).value, 'id', 128)
      const user = await store.one('SELECT id FROM users WHERE tenant_id=? AND id=?', tenantId, userId)
      if (!user) return fail(404, 'record_not_found')
      await store.run('UPDATE users SET department_id=? WHERE tenant_id=? AND id=?', groupId, tenantId, userId)
    }
  }
  const members = await store.all<{ id: string; name: string }>(
    'SELECT id,name FROM users WHERE tenant_id=? AND department_id=? ORDER BY name,id',
    tenantId,
    groupId
  )
  return scimGroup(group, members)
}
