import { randomBytes, randomUUID } from 'node:crypto'
import { fail, object, onlyFields, password, permits, text, tokenHash, type Principal } from './domain.mts'
import type { EnterpriseStore } from './store.mts'
import { MAX_DEPARTMENT_DEPTH } from './department-hierarchy.mts'
import { assertCustomerAccessSync, assertMergeAffectedAccessSync, customerExportQuery } from './customer-access.mts'

type Row = Record<string, unknown>
const INVITE_TTL_MS = 7 * 24 * 60 * 60 * 1000

export function exportCustomersSync(store: EnterpriseStore, principal: Principal) {
  requirePermission(principal, 'crm:export')
  const { sql, values } = customerExportQuery(principal)
  return {
    items: store.all<Row>(sql, ...values).map((row) => ({
      ...row,
      email: permits(principal.role.permissions, 'crm:email') ? row.email : '',
      phone: permits(principal.role.permissions, 'crm:phone') ? row.phone : '',
    })),
  }
}

function requirePermission(principal: Principal, permission: string) {
  if (!permits(principal.role.permissions, permission)) return fail(403, 'forbidden')
}

function iso(now: number) {
  return new Date(now).toISOString()
}

function parentIdOf(value: unknown) {
  if (value === undefined) return undefined
  if (value === null || value === '') return null
  return text(value, 'department', 128)
}

function departmentParentIdSync(store: EnterpriseStore, tenantId: string, departmentId: string) {
  const row = store.one<{ parentId?: string | null }>(
    'SELECT parent_id AS parentId FROM departments WHERE tenant_id=? AND id=?',
    tenantId,
    departmentId
  )
  if (!row) return fail(404, 'record_not_found')
  return row.parentId == null || row.parentId === '' ? null : String(row.parentId)
}

function departmentDepthSync(store: EnterpriseStore, tenantId: string, departmentId: string | null) {
  let depth = 0
  let current = departmentId
  const seen = new Set<string>()
  while (current) {
    if (seen.has(current) || depth >= MAX_DEPARTMENT_DEPTH) return fail(400, 'invalid_department_parent')
    seen.add(current)
    depth += 1
    current = departmentParentIdSync(store, tenantId, current)
  }
  return depth
}

function departmentHeightSync(store: EnterpriseStore, tenantId: string, departmentId: string): number {
  const children = store.all<{ id: string }>(
    'SELECT id FROM departments WHERE tenant_id=? AND parent_id=?',
    tenantId,
    departmentId
  )
  let height = 1
  for (const child of children) {
    height = Math.max(height, 1 + departmentHeightSync(store, tenantId, String(child.id)))
  }
  return height
}

function assertDepartmentParentSync(
  store: EnterpriseStore,
  tenantId: string,
  departmentId: string | null,
  parentId: string | null
) {
  if (!parentId) return
  if (departmentId && parentId === departmentId) return fail(400, 'invalid_department_parent')
  const parentDepth = departmentDepthSync(store, tenantId, parentId)
  const height = departmentId ? departmentHeightSync(store, tenantId, departmentId) : 1
  if (parentDepth + height > MAX_DEPARTMENT_DEPTH) return fail(400, 'invalid_department_parent')
  let current: string | null = parentId
  const seen = new Set<string>()
  while (current) {
    if (departmentId && current === departmentId) return fail(400, 'invalid_department_parent')
    if (seen.has(current)) return fail(400, 'invalid_department_parent')
    seen.add(current)
    current = departmentParentIdSync(store, tenantId, current)
  }
}

export function createDepartmentSync(store: EnterpriseStore, principal: Principal, value: unknown, now: number) {
  requirePermission(principal, 'user:update')
  const input = object(value)
  onlyFields(input, ['name', 'parentId'])
  const name = text(input.name, 'name', 80)
  const parentId = parentIdOf(input.parentId) ?? null
  assertDepartmentParentSync(store, principal.tenantId, null, parentId)
  const id = randomUUID()
  const createdAt = iso(now)
  store.run(
    'INSERT INTO departments (id,tenant_id,name,parent_id,created_at) VALUES (?,?,?,?,?)',
    id,
    principal.tenantId,
    name,
    parentId,
    createdAt
  )
  return { id, name, parentId, createdAt, memberCount: 0 }
}

export function updateDepartmentSync(
  store: EnterpriseStore,
  principal: Principal,
  departmentId: string,
  value: unknown
) {
  requirePermission(principal, 'user:update')
  const id = text(departmentId, 'id', 128)
  const input = object(value)
  onlyFields(input, ['name', 'parentId'])
  if (input.name === undefined && input.parentId === undefined) return fail(400, 'invalid_body')
  const current = store.one<{ id: string; name: string; parentId?: string | null; createdAt: string }>(
    'SELECT id,name,parent_id AS parentId,created_at AS createdAt FROM departments WHERE tenant_id=? AND id=?',
    principal.tenantId,
    id
  )
  if (!current) return fail(404, 'record_not_found')
  const name = input.name === undefined ? String(current.name) : text(input.name, 'name', 80)
  const parentId =
    input.parentId === undefined ? (parentIdOf(current.parentId) ?? null) : (parentIdOf(input.parentId) ?? null)
  assertDepartmentParentSync(store, principal.tenantId, id, parentId)
  store.run(
    'UPDATE departments SET name=?, parent_id=? WHERE tenant_id=? AND id=?',
    name,
    parentId,
    principal.tenantId,
    id
  )
  const members = store.one<{ memberCount: number }>(
    'SELECT COUNT(*) AS memberCount FROM users WHERE tenant_id=? AND department_id=?',
    principal.tenantId,
    id
  )
  return {
    id,
    name,
    parentId,
    createdAt: String(current.createdAt),
    memberCount: Number(members?.memberCount ?? 0),
  }
}

export function deleteDepartmentSync(store: EnterpriseStore, principal: Principal, departmentId: string) {
  requirePermission(principal, 'user:update')
  const id = text(departmentId, 'id', 128)
  const current = store.one('SELECT id FROM departments WHERE tenant_id=? AND id=?', principal.tenantId, id)
  if (!current) return fail(404, 'record_not_found')
  const child = store.one('SELECT id FROM departments WHERE tenant_id=? AND parent_id=?', principal.tenantId, id)
  if (child) return fail(409, 'department_has_children')
  const member = store.one('SELECT id FROM users WHERE tenant_id=? AND department_id=?', principal.tenantId, id)
  if (member) return fail(409, 'department_has_members')
  store.run('DELETE FROM departments WHERE tenant_id=? AND id=?', principal.tenantId, id)
  return { id }
}

export function assignDepartmentSync(store: EnterpriseStore, principal: Principal, userId: string, value: unknown) {
  requirePermission(principal, 'user:update')
  const input = object(value)
  onlyFields(input, ['departmentId'])
  const departmentId =
    input.departmentId === null || input.departmentId === '' ? null : text(input.departmentId, 'department', 128)
  const user = store.one('SELECT id FROM users WHERE tenant_id=? AND id=?', principal.tenantId, text(userId, 'id', 128))
  if (!user) return fail(404, 'record_not_found')
  if (departmentId) {
    const department = store.one(
      'SELECT id FROM departments WHERE tenant_id=? AND id=?',
      principal.tenantId,
      departmentId
    )
    if (!department) return fail(404, 'record_not_found')
  }
  store.run('UPDATE users SET department_id=? WHERE tenant_id=? AND id=?', departmentId, principal.tenantId, userId)
  return { id: userId, departmentId }
}

export function createInvitationSync(store: EnterpriseStore, principal: Principal, value: unknown, now: number) {
  requirePermission(principal, 'user:create')
  const input = object(value)
  onlyFields(input, ['email', 'name', 'role'])
  const address = text(input.email, 'email', 120).toLowerCase()
  const name = text(input.name, 'name', 80)
  const role = text(input.role, 'role', 64)
  const roleRow = store.one('SELECT code FROM roles WHERE tenant_id=? AND code=?', principal.tenantId, role)
  if (!roleRow) return fail(400, 'invalid_role')
  const existing = store.one('SELECT id FROM users WHERE tenant_id=? AND email=?', principal.tenantId, address)
  if (existing) return fail(409, 'email_taken')
  const pending = store.one(
    "SELECT id FROM invitations WHERE tenant_id=? AND email=? AND status='pending'",
    principal.tenantId,
    address
  )
  if (pending) return fail(409, 'invitation_pending')
  const token = randomBytes(24).toString('base64url')
  const id = randomUUID()
  const expiresAt = iso(now + INVITE_TTL_MS)
  store.run(
    `INSERT INTO invitations (id,tenant_id,email,name,role,token_hash,status,invited_by,expires_at,created_at)
     VALUES (?,?,?,?,?,?,'pending',?,?,?)`,
    id,
    principal.tenantId,
    address,
    name,
    role,
    tokenHash(token),
    principal.user.id,
    expiresAt,
    iso(now)
  )
  return { id, email: address, name, role, status: 'pending', expiresAt, token }
}

export function revokeInvitationSync(store: EnterpriseStore, principal: Principal, id: string) {
  requirePermission(principal, 'user:update')
  const invitationId = text(id, 'id', 128)
  const row = store.one<{ status: string }>(
    'SELECT status FROM invitations WHERE tenant_id=? AND id=?',
    principal.tenantId,
    invitationId
  )
  if (!row) return fail(404, 'record_not_found')
  if (row.status !== 'pending') return fail(409, 'invitation_closed')
  store.run(
    "UPDATE invitations SET status='revoked' WHERE tenant_id=? AND id=? AND status='pending'",
    principal.tenantId,
    invitationId
  )
  return { id: invitationId, status: 'revoked' }
}

export function previewInvitationSync(store: EnterpriseStore, tenant: string, token: string, now: number) {
  const row = store.one<{ id: string; email: string; name: string; role: string; status: string; expires_at: string }>(
    'SELECT id,email,name,role,status,expires_at FROM invitations WHERE tenant_id=? AND token_hash=?',
    text(tenant, 'tenant', 64),
    tokenHash(text(token, 'token', 128))
  )
  if (!row || row.status !== 'pending') return fail(404, 'invitation_not_found')
  if (Date.parse(row.expires_at) <= now) {
    store.run("UPDATE invitations SET status='expired' WHERE id=? AND status='pending'", row.id)
    return fail(410, 'invitation_expired')
  }
  return { email: row.email, name: row.name, role: row.role, expiresAt: row.expires_at }
}

export function acceptInvitationSync(
  store: EnterpriseStore,
  value: unknown,
  now: number,
  passwordHash: string,
  createUser: (input: { tenantId: string; name: string; email: string; role: string; passwordHash: string }) => {
    id: string
  }
) {
  const input = object(value)
  onlyFields(input, ['tenantId', 'token', 'password'])
  const tenant = text(input.tenantId, 'tenant', 64)
  const token = text(input.token, 'token', 128)
  password(input.password)
  const row = store.one<{ id: string; email: string; name: string; role: string; status: string; expires_at: string }>(
    'SELECT id,email,name,role,status,expires_at FROM invitations WHERE tenant_id=? AND token_hash=?',
    tenant,
    tokenHash(token)
  )
  if (!row || row.status !== 'pending') return fail(404, 'invitation_not_found')
  if (Date.parse(row.expires_at) <= now) {
    store.run("UPDATE invitations SET status='expired' WHERE id=? AND status='pending'", row.id)
    return fail(410, 'invitation_expired')
  }
  const created = createUser({
    tenantId: tenant,
    name: row.name,
    email: row.email,
    role: row.role,
    passwordHash,
  })
  store.run("UPDATE invitations SET status='accepted',accepted_at=? WHERE id=? AND status='pending'", iso(now), row.id)
  return { id: created.id, email: row.email, tenantId: tenant }
}

export function changeOwnPasswordSync(store: EnterpriseStore, principal: Principal, nextHash: string) {
  store.run(
    'UPDATE users SET password_hash=? WHERE tenant_id=? AND id=?',
    nextHash,
    principal.tenantId,
    principal.user.id
  )
  store.run(
    'DELETE FROM sessions WHERE tenant_id=? AND user_id=? AND hash<>?',
    principal.tenantId,
    principal.user.id,
    principal.sessionHash
  )
  return { changed: true }
}

export function resetMemberTotpSync(store: EnterpriseStore, principal: Principal, userId: string) {
  requirePermission(principal, 'user:update')
  const id = text(userId, 'id', 128)
  if (id === principal.user.id) return fail(409, 'cannot_reset_own_totp')
  const user = store.one<{ principal_id: string }>(
    'SELECT principal_id FROM users WHERE tenant_id=? AND id=?',
    principal.tenantId,
    id
  )
  if (!user) return fail(404, 'record_not_found')
  store.run('DELETE FROM totp_recovery_codes WHERE principal_id=?', user.principal_id)
  store.run('DELETE FROM totp_credentials WHERE principal_id=?', user.principal_id)
  store.run('DELETE FROM sessions WHERE tenant_id=? AND user_id=?', principal.tenantId, id)
  return { id, reset: true }
}

export function offboardUserSync(
  store: EnterpriseStore,
  principal: Principal,
  userId: string,
  value: unknown,
  now: number
) {
  requirePermission(principal, 'user:update')
  const id = text(userId, 'id', 128)
  if (id === principal.user.id) return fail(409, 'cannot_offboard_self')
  const input = object(value ?? {})
  onlyFields(input, ['reassignTo'])
  const user = store.one<{ id: string; status: string }>(
    'SELECT id,status FROM users WHERE tenant_id=? AND id=?',
    principal.tenantId,
    id
  )
  if (!user) return fail(404, 'record_not_found')
  const reassignTo =
    input.reassignTo === undefined || input.reassignTo === '' ? principal.user.id : text(input.reassignTo, 'owner', 128)
  const owner = store.one(
    "SELECT id FROM users WHERE tenant_id=? AND id=? AND status='active'",
    principal.tenantId,
    reassignTo
  )
  if (!owner) return fail(400, 'invalid_owner')
  store.run("UPDATE users SET status='disabled' WHERE tenant_id=? AND id=?", principal.tenantId, id)
  store.run('DELETE FROM sessions WHERE tenant_id=? AND user_id=?', principal.tenantId, id)
  store.run(
    'UPDATE crm_customers SET owner_id=?,updated_at=? WHERE tenant_id=? AND owner_id=? AND merged_into_id IS NULL',
    reassignTo,
    iso(now),
    principal.tenantId,
    id
  )
  store.run(
    "UPDATE crm_tasks SET owner_id=?,updated_at=? WHERE tenant_id=? AND owner_id=? AND status='open'",
    reassignTo,
    iso(now),
    principal.tenantId,
    id
  )
  return { id, status: 'disabled', reassignTo }
}

export function archiveAuditSync(store: EnterpriseStore, principal: Principal, value: unknown, now: number) {
  requirePermission(principal, 'audit:read')
  const input = object(value)
  onlyFields(input, ['before'])
  const before = text(input.before, 'before', 40)
  if (!Number.isFinite(Date.parse(before))) return fail(400, 'invalid_before')
  const rows = store.all<Row>(
    `SELECT id,tenant_id,actor,action,resource,recordId,at,request_id,principal_id,ip_address,user_agent,outcome,before_json,after_json,prev_hash,entry_hash
     FROM audit WHERE tenant_id=? AND at<? ORDER BY at,id LIMIT 1000`,
    principal.tenantId,
    before
  )
  let archived = 0
  for (const row of rows) {
    const existing = store.one(
      'SELECT id FROM audit_archives WHERE tenant_id=? AND audit_id=?',
      principal.tenantId,
      String(row.id)
    )
    if (existing) continue
    store.run(
      'INSERT INTO audit_archives (id,tenant_id,audit_id,payload_json,archived_at) VALUES (?,?,?,?,?)',
      randomUUID(),
      principal.tenantId,
      String(row.id),
      JSON.stringify(row),
      iso(now)
    )
    archived += 1
  }
  return { archived, retained: rows.length }
}

export function saveAuditWebhookSync(
  store: EnterpriseStore,
  principal: Principal,
  url: string,
  secret: string | null,
  enabled: boolean,
  now: number
) {
  requirePermission(principal, 'audit:read')
  store.run(
    `INSERT INTO audit_webhooks (tenant_id,url,secret,enabled,updated_at) VALUES (?,?,?,?,?)
     ON CONFLICT (tenant_id) DO UPDATE SET url=excluded.url,secret=excluded.secret,enabled=excluded.enabled,updated_at=excluded.updated_at`,
    principal.tenantId,
    url,
    secret,
    enabled ? 1 : 0,
    iso(now)
  )
  return { url, enabled }
}

export function createContactSync(
  store: EnterpriseStore,
  principal: Principal,
  customerId: string,
  value: unknown,
  now: number
) {
  requirePermission(principal, 'crm:update')
  const input = object(value)
  onlyFields(input, ['name', 'email', 'phone', 'title'])
  const id = text(customerId, 'id', 128)
  assertCustomerAccessSync(store, principal, id)
  const contactId = randomUUID()
  store.run(
    `INSERT INTO crm_contacts (id,tenant_id,customer_id,name,email,phone,title,primary_contact,created_at,updated_at)
     VALUES (?,?,?,?,?,?,?,0,?,?)`,
    contactId,
    principal.tenantId,
    id,
    text(input.name, 'name', 80),
    text(input.email, 'email', 120),
    input.phone === undefined || input.phone === '' ? '' : text(input.phone, 'phone', 40),
    input.title === undefined || input.title === '' ? '' : text(input.title, 'title', 80),
    iso(now),
    iso(now)
  )
  return { id: contactId }
}

export function createTaskSync(
  store: EnterpriseStore,
  principal: Principal,
  customerId: string,
  value: unknown,
  now: number
) {
  requirePermission(principal, 'crm:update')
  const input = object(value)
  onlyFields(input, ['title', 'dueOn', 'ownerId'])
  const id = text(customerId, 'id', 128)
  assertCustomerAccessSync(store, principal, id)
  const ownerId = input.ownerId === undefined ? principal.user.id : text(input.ownerId, 'owner', 128)
  const taskId = randomUUID()
  store.run(
    `INSERT INTO crm_tasks (id,tenant_id,customer_id,title,due_on,status,owner_id,created_at,updated_at)
     VALUES (?,?,?,?,?,'open',?,?,?)`,
    taskId,
    principal.tenantId,
    id,
    text(input.title, 'title', 120),
    input.dueOn === undefined || input.dueOn === '' ? null : text(input.dueOn, 'date', 10),
    ownerId,
    iso(now),
    iso(now)
  )
  return { id: taskId }
}

export function completeTaskSync(store: EnterpriseStore, principal: Principal, taskId: string, now: number) {
  requirePermission(principal, 'crm:update')
  const id = text(taskId, 'id', 128)
  const task = store.one<{ customer_id: string }>(
    "SELECT customer_id FROM crm_tasks WHERE tenant_id=? AND id=? AND status='open'",
    principal.tenantId,
    id
  )
  if (!task) return fail(404, 'record_not_found')
  assertCustomerAccessSync(store, principal, task.customer_id)
  const result = store.run(
    "UPDATE crm_tasks SET status='done',updated_at=? WHERE tenant_id=? AND id=? AND status='open'",
    iso(now),
    principal.tenantId,
    id
  )
  if (!result.changes) return fail(404, 'record_not_found')
  return { id, status: 'done' }
}

export function createRelationSync(
  store: EnterpriseStore,
  principal: Principal,
  customerId: string,
  value: unknown,
  now: number
) {
  requirePermission(principal, 'crm:update')
  const input = object(value)
  onlyFields(input, ['relatedCustomerId', 'kind'])
  const id = text(customerId, 'id', 128)
  const related = text(input.relatedCustomerId, 'related_customer', 128)
  const kind = text(input.kind, 'kind', 20)
  if (!['partner', 'subsidiary', 'referral', 'other'].includes(kind)) return fail(400, 'invalid_kind')
  if (id === related) return fail(400, 'invalid_relation')
  assertCustomerAccessSync(store, principal, id)
  assertCustomerAccessSync(store, principal, related)
  const relationId = randomUUID()
  store.run(
    'INSERT INTO crm_relations (id,tenant_id,customer_id,related_customer_id,kind,created_at) VALUES (?,?,?,?,?,?)',
    relationId,
    principal.tenantId,
    id,
    related,
    kind,
    iso(now)
  )
  return { id: relationId }
}

export function mergeCustomersSync(store: EnterpriseStore, principal: Principal, value: unknown, now: number) {
  requirePermission(principal, 'crm:update')
  const input = object(value)
  onlyFields(input, ['sourceId', 'targetId'])
  const sourceId = text(input.sourceId, 'source', 128)
  const targetId = text(input.targetId, 'target', 128)
  if (sourceId === targetId) return fail(400, 'invalid_merge')
  assertCustomerAccessSync(store, principal, sourceId)
  assertCustomerAccessSync(store, principal, targetId)
  assertMergeAffectedAccessSync(store, principal, sourceId)
  store.run(
    'UPDATE crm_follow_ups SET customer_id=? WHERE tenant_id=? AND customer_id=?',
    targetId,
    principal.tenantId,
    sourceId
  )
  store.run(
    'UPDATE crm_opportunities SET customer_id=? WHERE tenant_id=? AND customer_id=?',
    targetId,
    principal.tenantId,
    sourceId
  )
  store.run(
    'UPDATE crm_contacts SET customer_id=?,primary_contact=0,updated_at=? WHERE tenant_id=? AND customer_id=?',
    targetId,
    iso(now),
    principal.tenantId,
    sourceId
  )
  store.run(
    'UPDATE crm_tasks SET customer_id=? WHERE tenant_id=? AND customer_id=?',
    targetId,
    principal.tenantId,
    sourceId
  )
  store.run(
    `DELETE FROM crm_relations WHERE tenant_id=? AND customer_id=? AND EXISTS (
       SELECT 1 FROM crm_relations AS kept
       WHERE kept.tenant_id=crm_relations.tenant_id AND kept.customer_id=?
         AND kept.related_customer_id=crm_relations.related_customer_id AND kept.kind=crm_relations.kind
     )`,
    principal.tenantId,
    sourceId,
    targetId
  )
  store.run(
    'UPDATE crm_relations SET customer_id=? WHERE tenant_id=? AND customer_id=?',
    targetId,
    principal.tenantId,
    sourceId
  )
  store.run(
    `DELETE FROM crm_relations WHERE tenant_id=? AND related_customer_id=? AND EXISTS (
       SELECT 1 FROM crm_relations AS kept
       WHERE kept.tenant_id=crm_relations.tenant_id AND kept.related_customer_id=?
         AND kept.customer_id=crm_relations.customer_id AND kept.kind=crm_relations.kind
     )`,
    principal.tenantId,
    sourceId,
    targetId
  )
  store.run(
    'UPDATE crm_relations SET related_customer_id=? WHERE tenant_id=? AND related_customer_id=?',
    targetId,
    principal.tenantId,
    sourceId
  )
  store.run(
    'DELETE FROM crm_relations WHERE tenant_id=? AND customer_id=related_customer_id AND customer_id=?',
    principal.tenantId,
    targetId
  )
  store.run(
    'UPDATE crm_customers SET merged_into_id=?,updated_at=? WHERE tenant_id=? AND id=?',
    targetId,
    iso(now),
    principal.tenantId,
    sourceId
  )
  return { sourceId, targetId }
}

export function importCustomersSync(store: EnterpriseStore, principal: Principal, value: unknown, now: number) {
  requirePermission(principal, 'crm:import')
  const input = object(value)
  onlyFields(input, ['rows'])
  if (!Array.isArray(input.rows) || input.rows.length < 1 || input.rows.length > 200) return fail(400, 'invalid_import')
  const created: string[] = []
  for (const raw of input.rows) {
    const row = object(raw)
    onlyFields(row, ['company', 'contact', 'email', 'phone'])
    const id = randomUUID()
    const company = text(row.company, 'company', 100)
    const contact = text(row.contact, 'contact', 80)
    const email = text(row.email, 'email', 120)
    const phone = row.phone === undefined || row.phone === '' ? '' : text(row.phone, 'phone', 40)
    store.run(
      `INSERT INTO crm_customers (id,tenant_id,company,contact,email,phone,owner_id,status,created_at,updated_at)
       VALUES (?,?,?,?,?,?,?,'lead',?,?)`,
      id,
      principal.tenantId,
      company,
      contact,
      email,
      phone,
      principal.user.id,
      iso(now),
      iso(now)
    )
    store.run(
      `INSERT INTO crm_contacts (id,tenant_id,customer_id,name,email,phone,title,primary_contact,created_at,updated_at)
       VALUES (?,?,?,?,?,?,'',1,?,?)`,
      `${id}:primary`,
      principal.tenantId,
      id,
      contact,
      email,
      phone,
      iso(now),
      iso(now)
    )
    created.push(id)
  }
  return { created: created.length, ids: created }
}
