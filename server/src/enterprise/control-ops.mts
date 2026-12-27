import { createHash, randomBytes, randomUUID } from 'node:crypto'
import { fail, object, onlyFields, password, permits, text, tokenHash, type Principal } from './domain.mts'
import { auditEntryHash, verifyAuditChain, type AuditChainPayload } from './audit-chain.mts'
import { assertPublicHttpsUrl, deliverAuditWebhook } from './webhook.mts'
import { hashPassword, verifyPassword } from './domain.mts'
import type { EnterpriseStore } from './store.mts'
import type { PostgresEnterpriseStore } from './postgres-store.mts'
import { MAX_DEPARTMENT_DEPTH } from './department-hierarchy.mts'
import {
  assertCustomerAccess,
  assertMergeAffectedAccess,
  customerExportQuery,
  customerScope,
} from './customer-access.mts'

export type OpsStore = EnterpriseStore | PostgresEnterpriseStore
type Row = Record<string, unknown>

const INVITE_TTL_MS = 7 * 24 * 60 * 60 * 1000
const ATTACHMENT_CONTENT_LIMIT = 256 * 1024

function requirePermission(principal: Principal, permission: string) {
  if (!permits(principal.role.permissions, permission)) return fail(403, 'forbidden')
}

function iso(now: number) {
  return new Date(now).toISOString()
}

function presentDepartment(row: Row) {
  return {
    id: String(row.id),
    name: String(row.name),
    parentId: row.parentId == null || row.parentId === '' ? null : String(row.parentId),
    createdAt: String(row.createdAt),
    memberCount: Number(row.memberCount ?? 0),
  }
}

function parentIdOf(value: unknown) {
  if (value === undefined) return undefined
  if (value === null || value === '') return null
  return text(value, 'department', 128)
}

async function departmentParentId(store: OpsStore, tenantId: string, departmentId: string) {
  const row = await store.one<Row>(
    'SELECT parent_id AS "parentId" FROM departments WHERE tenant_id=? AND id=?',
    tenantId,
    departmentId
  )
  if (!row) return fail(404, 'record_not_found')
  return row.parentId == null || row.parentId === '' ? null : String(row.parentId)
}

async function departmentDepth(store: OpsStore, tenantId: string, departmentId: string | null) {
  let depth = 0
  let current = departmentId
  const seen = new Set<string>()
  while (current) {
    if (seen.has(current) || depth >= MAX_DEPARTMENT_DEPTH) return fail(400, 'invalid_department_parent')
    seen.add(current)
    depth += 1
    current = await departmentParentId(store, tenantId, current)
  }
  return depth
}

async function departmentHeight(store: OpsStore, tenantId: string, departmentId: string) {
  const children = await store.all<Row>(
    'SELECT id FROM departments WHERE tenant_id=? AND parent_id=?',
    tenantId,
    departmentId
  )
  let height = 1
  for (const child of children) {
    height = Math.max(height, 1 + (await departmentHeight(store, tenantId, String(child.id))))
  }
  return height
}

async function assertDepartmentParent(
  store: OpsStore,
  tenantId: string,
  departmentId: string | null,
  parentId: string | null
) {
  if (!parentId) return
  if (departmentId && parentId === departmentId) return fail(400, 'invalid_department_parent')
  const parentDepth = await departmentDepth(store, tenantId, parentId)
  const height = departmentId ? await departmentHeight(store, tenantId, departmentId) : 1
  if (parentDepth + height > MAX_DEPARTMENT_DEPTH) return fail(400, 'invalid_department_parent')
  let current: string | null = parentId
  const seen = new Set<string>()
  while (current) {
    if (departmentId && current === departmentId) return fail(400, 'invalid_department_parent')
    if (seen.has(current)) return fail(400, 'invalid_department_parent')
    seen.add(current)
    current = await departmentParentId(store, tenantId, current)
  }
}

export async function listDepartments(store: OpsStore, principal: Principal) {
  requirePermission(principal, 'user:read')
  const rows = await store.all<Row>(
    `SELECT d.id,d.name,d.parent_id AS "parentId",d.created_at AS "createdAt",
            (SELECT COUNT(*) FROM users u WHERE u.tenant_id=d.tenant_id AND u.department_id=d.id) AS "memberCount"
     FROM departments d WHERE d.tenant_id=? ORDER BY d.name,d.id`,
    principal.tenantId
  )
  return rows.map(presentDepartment)
}

export async function createDepartment(store: OpsStore, principal: Principal, value: unknown, now: number) {
  requirePermission(principal, 'user:update')
  const input = object(value)
  onlyFields(input, ['name', 'parentId'])
  const name = text(input.name, 'name', 80)
  const parentId = parentIdOf(input.parentId) ?? null
  await assertDepartmentParent(store, principal.tenantId, null, parentId)
  const id = randomUUID()
  const createdAt = iso(now)
  await store.run(
    'INSERT INTO departments (id,tenant_id,name,parent_id,created_at) VALUES (?,?,?,?,?)',
    id,
    principal.tenantId,
    name,
    parentId,
    createdAt
  )
  return { id, name, parentId, createdAt, memberCount: 0 }
}

export async function updateDepartment(store: OpsStore, principal: Principal, departmentId: string, value: unknown) {
  requirePermission(principal, 'user:update')
  const id = text(departmentId, 'id', 128)
  const input = object(value)
  onlyFields(input, ['name', 'parentId'])
  if (input.name === undefined && input.parentId === undefined) return fail(400, 'invalid_body')
  const current = await store.one<Row>(
    'SELECT id,name,parent_id AS "parentId",created_at AS "createdAt" FROM departments WHERE tenant_id=? AND id=?',
    principal.tenantId,
    id
  )
  if (!current) return fail(404, 'record_not_found')
  const name = input.name === undefined ? String(current.name) : text(input.name, 'name', 80)
  const parentId =
    input.parentId === undefined ? (parentIdOf(current.parentId) ?? null) : (parentIdOf(input.parentId) ?? null)
  await assertDepartmentParent(store, principal.tenantId, id, parentId)
  await store.run(
    'UPDATE departments SET name=?, parent_id=? WHERE tenant_id=? AND id=?',
    name,
    parentId,
    principal.tenantId,
    id
  )
  const members = await store.one<Row>(
    'SELECT COUNT(*) AS "memberCount" FROM users WHERE tenant_id=? AND department_id=?',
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

export async function deleteDepartment(store: OpsStore, principal: Principal, departmentId: string) {
  requirePermission(principal, 'user:update')
  const id = text(departmentId, 'id', 128)
  const current = await store.one('SELECT id FROM departments WHERE tenant_id=? AND id=?', principal.tenantId, id)
  if (!current) return fail(404, 'record_not_found')
  const child = await store.one('SELECT id FROM departments WHERE tenant_id=? AND parent_id=?', principal.tenantId, id)
  if (child) return fail(409, 'department_has_children')
  const member = await store.one('SELECT id FROM users WHERE tenant_id=? AND department_id=?', principal.tenantId, id)
  if (member) return fail(409, 'department_has_members')
  await store.run('DELETE FROM departments WHERE tenant_id=? AND id=?', principal.tenantId, id)
  return { id }
}

export async function listDepartmentMembers(store: OpsStore, principal: Principal, departmentId: string) {
  requirePermission(principal, 'user:read')
  const id = text(departmentId, 'id', 128)
  if (id !== 'none') {
    const department = await store.one('SELECT id FROM departments WHERE tenant_id=? AND id=?', principal.tenantId, id)
    if (!department) return fail(404, 'record_not_found')
  }
  return store.all<Row>(
    id === 'none'
      ? 'SELECT id,name,email,role,status FROM users WHERE tenant_id=? AND department_id IS NULL ORDER BY name,id'
      : 'SELECT id,name,email,role,status FROM users WHERE tenant_id=? AND department_id=? ORDER BY name,id',
    ...(id === 'none' ? [principal.tenantId] : [principal.tenantId, id])
  )
}

export async function assignDepartment(store: OpsStore, principal: Principal, userId: string, value: unknown) {
  requirePermission(principal, 'user:update')
  const input = object(value)
  onlyFields(input, ['departmentId'])
  const departmentId =
    input.departmentId === null || input.departmentId === '' ? null : text(input.departmentId, 'department', 128)
  const user = await store.one(
    'SELECT id FROM users WHERE tenant_id=? AND id=?',
    principal.tenantId,
    text(userId, 'id', 128)
  )
  if (!user) return fail(404, 'record_not_found')
  if (departmentId) {
    const department = await store.one(
      'SELECT id FROM departments WHERE tenant_id=? AND id=?',
      principal.tenantId,
      departmentId
    )
    if (!department) return fail(404, 'record_not_found')
  }
  await store.run(
    'UPDATE users SET department_id=? WHERE tenant_id=? AND id=?',
    departmentId,
    principal.tenantId,
    userId
  )
  return { id: userId, departmentId }
}

export async function listInvitations(store: OpsStore, principal: Principal) {
  requirePermission(principal, 'user:read')
  return store.all<Row>(
    `SELECT id,email,name,role,status,invited_by AS "invitedBy",expires_at AS "expiresAt",created_at AS "createdAt",accepted_at AS "acceptedAt"
     FROM invitations WHERE tenant_id=? ORDER BY created_at DESC,id`,
    principal.tenantId
  )
}

export async function createInvitation(store: OpsStore, principal: Principal, value: unknown, now: number) {
  requirePermission(principal, 'user:create')
  const input = object(value)
  onlyFields(input, ['email', 'name', 'role'])
  const address = text(input.email, 'email', 120).toLowerCase()
  const name = text(input.name, 'name', 80)
  const role = text(input.role, 'role', 64)
  const roleRow = await store.one('SELECT code FROM roles WHERE tenant_id=? AND code=?', principal.tenantId, role)
  if (!roleRow) return fail(400, 'invalid_role')
  const existing = await store.one('SELECT id FROM users WHERE tenant_id=? AND email=?', principal.tenantId, address)
  if (existing) return fail(409, 'email_taken')
  const pending = await store.one(
    "SELECT id FROM invitations WHERE tenant_id=? AND email=? AND status='pending'",
    principal.tenantId,
    address
  )
  if (pending) return fail(409, 'invitation_pending')
  const token = randomBytes(24).toString('base64url')
  const id = randomUUID()
  const expiresAt = iso(now + INVITE_TTL_MS)
  await store.run(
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

export async function revokeInvitation(store: OpsStore, principal: Principal, id: string) {
  requirePermission(principal, 'user:update')
  const invitationId = text(id, 'id', 128)
  const row = await store.one<{ status: string }>(
    'SELECT status FROM invitations WHERE tenant_id=? AND id=?',
    principal.tenantId,
    invitationId
  )
  if (!row) return fail(404, 'record_not_found')
  if (row.status !== 'pending') return fail(409, 'invitation_closed')
  await store.run(
    "UPDATE invitations SET status='revoked' WHERE tenant_id=? AND id=? AND status='pending'",
    principal.tenantId,
    invitationId
  )
  return { id: invitationId, status: 'revoked' }
}

export async function previewInvitation(store: OpsStore, tenant: string, token: string, now: number) {
  const row = await store.one<{
    id: string
    email: string
    name: string
    role: string
    status: string
    expires_at: string
  }>(
    'SELECT id,email,name,role,status,expires_at FROM invitations WHERE tenant_id=? AND token_hash=?',
    text(tenant, 'tenant', 64),
    tokenHash(text(token, 'token', 128))
  )
  if (!row || row.status !== 'pending') return fail(404, 'invitation_not_found')
  if (Date.parse(row.expires_at) <= now) {
    await store.run("UPDATE invitations SET status='expired' WHERE id=? AND status='pending'", row.id)
    return fail(410, 'invitation_expired')
  }
  return { email: row.email, name: row.name, role: row.role, expiresAt: row.expires_at }
}

export async function acceptInvitation(
  store: OpsStore,
  value: unknown,
  now: number,
  createUser: (input: {
    tenantId: string
    name: string
    email: string
    role: string
    passwordHash: string
  }) => Promise<{ id: string }>
) {
  const input = object(value)
  onlyFields(input, ['tenantId', 'token', 'password'])
  const tenant = text(input.tenantId, 'tenant', 64)
  const token = text(input.token, 'token', 128)
  const secret = password(input.password)
  const row = await store.one<{
    id: string
    email: string
    name: string
    role: string
    status: string
    expires_at: string
  }>(
    'SELECT id,email,name,role,status,expires_at FROM invitations WHERE tenant_id=? AND token_hash=?',
    tenant,
    tokenHash(token)
  )
  if (!row || row.status !== 'pending') return fail(404, 'invitation_not_found')
  if (Date.parse(row.expires_at) <= now) {
    await store.run("UPDATE invitations SET status='expired' WHERE id=? AND status='pending'", row.id)
    return fail(410, 'invitation_expired')
  }
  const created = await createUser({
    tenantId: tenant,
    name: row.name,
    email: row.email,
    role: row.role,
    passwordHash: await hashPassword(secret),
  })
  await store.run(
    "UPDATE invitations SET status='accepted',accepted_at=? WHERE id=? AND status='pending'",
    iso(now),
    row.id
  )
  return { id: created.id, email: row.email, tenantId: tenant }
}

export async function changeOwnPassword(
  store: OpsStore,
  principal: Principal,
  value: unknown,
  loadHash: () => Promise<string | null>
) {
  const input = object(value)
  onlyFields(input, ['currentPassword', 'nextPassword'])
  const current = password(input.currentPassword)
  const next = password(input.nextPassword)
  const stored = await loadHash()
  if (!stored || !(await verifyPassword(current, stored))) return fail(401, 'invalid_credentials')
  await store.run(
    'UPDATE users SET password_hash=? WHERE tenant_id=? AND id=?',
    await hashPassword(next),
    principal.tenantId,
    principal.user.id
  )
  await store.run(
    'DELETE FROM sessions WHERE tenant_id=? AND user_id=? AND hash<>?',
    principal.tenantId,
    principal.user.id,
    principal.sessionHash
  )
  return { changed: true }
}

export async function unlockSession(
  store: OpsStore,
  principal: Principal,
  value: unknown,
  loadHash: () => Promise<string | null>
) {
  const input = object(value)
  onlyFields(input, ['password'])
  const stored = await loadHash()
  if (!stored || !(await verifyPassword(password(input.password), stored))) return fail(401, 'invalid_credentials')
  return { unlocked: true }
}

export async function resetMemberTotp(store: OpsStore, principal: Principal, userId: string) {
  requirePermission(principal, 'user:update')
  const id = text(userId, 'id', 128)
  if (id === principal.user.id) return fail(409, 'cannot_reset_own_totp')
  const user = await store.one<{ principal_id: string }>(
    'SELECT principal_id FROM users WHERE tenant_id=? AND id=?',
    principal.tenantId,
    id
  )
  if (!user) return fail(404, 'record_not_found')
  await store.run('DELETE FROM totp_recovery_codes WHERE principal_id=?', user.principal_id)
  await store.run('DELETE FROM totp_credentials WHERE principal_id=?', user.principal_id)
  await store.run('DELETE FROM sessions WHERE tenant_id=? AND user_id=?', principal.tenantId, id)
  return { id, reset: true }
}

export async function offboardUser(store: OpsStore, principal: Principal, userId: string, value: unknown, now: number) {
  requirePermission(principal, 'user:update')
  const id = text(userId, 'id', 128)
  if (id === principal.user.id) return fail(409, 'cannot_offboard_self')
  const input = object(value ?? {})
  onlyFields(input, ['reassignTo'])
  const user = await store.one<{ id: string; status: string }>(
    'SELECT id,status FROM users WHERE tenant_id=? AND id=?',
    principal.tenantId,
    id
  )
  if (!user) return fail(404, 'record_not_found')
  const reassignTo =
    input.reassignTo === undefined || input.reassignTo === '' ? principal.user.id : text(input.reassignTo, 'owner', 128)
  const owner = await store.one(
    "SELECT id FROM users WHERE tenant_id=? AND id=? AND status='active'",
    principal.tenantId,
    reassignTo
  )
  if (!owner) return fail(400, 'invalid_owner')
  await store.run("UPDATE users SET status='disabled' WHERE tenant_id=? AND id=?", principal.tenantId, id)
  await store.run('DELETE FROM sessions WHERE tenant_id=? AND user_id=?', principal.tenantId, id)
  await store.run(
    'UPDATE crm_customers SET owner_id=?,updated_at=? WHERE tenant_id=? AND owner_id=? AND merged_into_id IS NULL',
    reassignTo,
    iso(now),
    principal.tenantId,
    id
  )
  await store.run(
    "UPDATE crm_tasks SET owner_id=?,updated_at=? WHERE tenant_id=? AND owner_id=? AND status='open'",
    reassignTo,
    iso(now),
    principal.tenantId,
    id
  )
  return { id, status: 'disabled', reassignTo }
}

export async function verifyTenantAuditChain(store: OpsStore, principal: Principal) {
  requirePermission(principal, 'audit:read')
  const rows = await store.all<
    AuditChainPayload & { prevHash: string | null; entryHash: string | null; tenant_id?: string }
  >(
    `SELECT id,tenant_id AS "tenantId",actor,action,resource,recordId,at,
            request_id AS "requestId",principal_id AS "principalId",ip_address AS "ipAddress",
            user_agent AS "userAgent",outcome,before_json AS "beforeJson",after_json AS "afterJson",
            prev_hash AS "prevHash",entry_hash AS "entryHash"
     FROM audit WHERE tenant_id=?`,
    principal.tenantId
  )
  const head = await store.one<{ entry_hash: string }>(
    'SELECT entry_hash FROM audit_chain_heads WHERE tenant_id=?',
    principal.tenantId
  )
  return verifyAuditChain(rows, head?.entry_hash ?? (rows.some((row) => row.entryHash) ? '' : null))
}

export async function archiveAudit(store: OpsStore, principal: Principal, value: unknown, now: number) {
  requirePermission(principal, 'audit:read')
  const input = object(value)
  onlyFields(input, ['before'])
  const before = text(input.before, 'before', 40)
  if (!Number.isFinite(Date.parse(before))) return fail(400, 'invalid_before')
  const rows = await store.all<Row>(
    `SELECT id,tenant_id,actor,action,resource,recordId,at,request_id,principal_id,ip_address,user_agent,outcome,before_json,after_json,prev_hash,entry_hash
     FROM audit WHERE tenant_id=? AND at<? ORDER BY at,id LIMIT 1000`,
    principal.tenantId,
    before
  )
  let archived = 0
  for (const row of rows) {
    const existing = await store.one(
      'SELECT id FROM audit_archives WHERE tenant_id=? AND audit_id=?',
      principal.tenantId,
      String(row.id)
    )
    if (existing) continue
    await store.run(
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

export async function listAuditArchives(store: OpsStore, principal: Principal) {
  requirePermission(principal, 'audit:read')
  return store.all<Row>(
    `SELECT id,audit_id AS "auditId",archived_at AS "archivedAt" FROM audit_archives
     WHERE tenant_id=? ORDER BY archived_at DESC,id LIMIT 200`,
    principal.tenantId
  )
}

export async function saveAuditWebhook(store: OpsStore, principal: Principal, value: unknown, now: number) {
  requirePermission(principal, 'audit:read')
  const input = object(value)
  onlyFields(input, ['url', 'secret', 'enabled'])
  const url = text(input.url, 'url', 500)
  await assertPublicHttpsUrl(url)
  const enabled = input.enabled === false ? 0 : 1
  const secret = input.secret === undefined || input.secret === '' ? null : text(input.secret, 'secret', 200)
  await store.run(
    `INSERT INTO audit_webhooks (tenant_id,url,secret,enabled,updated_at) VALUES (?,?,?,?,?)
     ON CONFLICT (tenant_id) DO UPDATE SET url=excluded.url,secret=excluded.secret,enabled=excluded.enabled,updated_at=excluded.updated_at`,
    principal.tenantId,
    url,
    secret,
    enabled,
    iso(now)
  )
  return { url, enabled: enabled === 1 }
}

export async function getAuditWebhook(store: OpsStore, principal: Principal) {
  requirePermission(principal, 'audit:read')
  const row = await store.one<{ url: string; enabled: number; updated_at: string }>(
    'SELECT url,enabled,updated_at FROM audit_webhooks WHERE tenant_id=?',
    principal.tenantId
  )
  return row ? { url: row.url, enabled: row.enabled === 1, updatedAt: row.updated_at } : { url: '', enabled: false }
}

export async function enqueueAuditWebhook(
  store: OpsStore,
  tenantId: string,
  auditId: string,
  payload: unknown,
  now: number
) {
  const hook = await store.one<{ enabled: number }>('SELECT enabled FROM audit_webhooks WHERE tenant_id=?', tenantId)
  if (!hook?.enabled) return
  await store.run(
    `INSERT INTO audit_webhook_outbox (id,tenant_id,audit_id,payload_json,status,attempts,created_at)
     VALUES (?,?,?,?,'pending',0,?)`,
    randomUUID(),
    tenantId,
    auditId,
    JSON.stringify(payload),
    iso(now)
  )
}

export async function flushAuditWebhooks(store: OpsStore, fetchImpl: typeof fetch = fetch) {
  const pending = await store.all<{ id: string; tenant_id: string; payload_json: string; attempts: number }>(
    "SELECT id,tenant_id,payload_json,attempts FROM audit_webhook_outbox WHERE status='pending' ORDER BY created_at,id LIMIT 20"
  )
  for (const row of pending) {
    const hook = await store.one<{ url: string; enabled: number; secret: string | null }>(
      'SELECT url,enabled,secret FROM audit_webhooks WHERE tenant_id=?',
      row.tenant_id
    )
    if (!hook?.enabled) {
      await store.run(
        "UPDATE audit_webhook_outbox SET status='failed',last_error=? WHERE id=?",
        'webhook_disabled',
        row.id
      )
      continue
    }
    try {
      await deliverAuditWebhook(hook.url, JSON.parse(row.payload_json), fetchImpl, hook.secret)
      await store.run(
        "UPDATE audit_webhook_outbox SET status='delivered',attempts=? WHERE id=?",
        row.attempts + 1,
        row.id
      )
    } catch (error) {
      const attempts = row.attempts + 1
      await store.run(
        'UPDATE audit_webhook_outbox SET status=?,attempts=?,last_error=? WHERE id=?',
        attempts >= 5 ? 'failed' : 'pending',
        attempts,
        error instanceof Error ? error.message.slice(0, 200) : 'webhook_failed',
        row.id
      )
    }
  }
}

export async function nextAuditHashes(store: OpsStore, tenantId: string, payload: AuditChainPayload) {
  const head = await store.one<{ entry_hash: string }>(
    'SELECT entry_hash FROM audit_chain_heads WHERE tenant_id=?',
    tenantId
  )
  const previous = head?.entry_hash ?? ''
  const entry = auditEntryHash(previous, payload)
  return { previous, entry }
}

export async function rememberAuditHead(store: OpsStore, tenantId: string, auditId: string, entryHash: string) {
  await store.run(
    `INSERT INTO audit_chain_heads (tenant_id,entry_hash,audit_id) VALUES (?,?,?)
     ON CONFLICT (tenant_id) DO UPDATE SET entry_hash=excluded.entry_hash,audit_id=excluded.audit_id`,
    tenantId,
    entryHash,
    auditId
  )
}

export async function listContacts(store: OpsStore, principal: Principal, customerId: string) {
  requirePermission(principal, 'crm:read')
  const id = text(customerId, 'id', 128)
  await assertCustomerAccess(store, principal, id)
  const where = ['x.tenant_id=?', 'x.customer_id=?']
  const values: (string | number | null)[] = [principal.tenantId, id]
  customerScope(principal, where, values)
  const rows = await store.all<Row>(
    `SELECT x.id,x.customer_id AS "customerId",x.name,x.email,x.phone,x.title,x.primary_contact AS "primaryContact",x.created_at AS "createdAt"
     FROM crm_contacts x JOIN crm_customers r ON r.tenant_id=x.tenant_id AND r.id=x.customer_id
     WHERE ${where.join(' AND ')} ORDER BY x.primary_contact DESC,x.id`,
    ...values
  )
  return rows.map((row) => ({
    ...row,
    email: permits(principal.role.permissions, 'crm:email') ? row.email : '',
    phone: permits(principal.role.permissions, 'crm:phone') ? row.phone : '',
    primaryContact: Number(row.primaryContact) === 1,
  }))
}

export async function createContact(
  store: OpsStore,
  principal: Principal,
  customerId: string,
  value: unknown,
  now: number
) {
  requirePermission(principal, 'crm:update')
  const input = object(value)
  onlyFields(input, ['name', 'email', 'phone', 'title'])
  const id = text(customerId, 'id', 128)
  await assertCustomerAccess(store, principal, id)
  const contactId = randomUUID()
  await store.run(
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

export async function listTasks(store: OpsStore, principal: Principal, customerId: string) {
  requirePermission(principal, 'crm:read')
  const id = text(customerId, 'id', 128)
  await assertCustomerAccess(store, principal, id)
  const where = ['x.tenant_id=?', 'x.customer_id=?']
  const values: (string | number | null)[] = [principal.tenantId, id]
  customerScope(principal, where, values)
  return store.all<Row>(
    `SELECT x.id,x.customer_id AS "customerId",x.title,x.due_on AS "dueOn",x.status,x.owner_id AS "ownerId",x.created_at AS "createdAt"
     FROM crm_tasks x JOIN crm_customers r ON r.tenant_id=x.tenant_id AND r.id=x.customer_id
     WHERE ${where.join(' AND ')} ORDER BY x.status,x.id`,
    ...values
  )
}

export async function createTask(
  store: OpsStore,
  principal: Principal,
  customerId: string,
  value: unknown,
  now: number
) {
  requirePermission(principal, 'crm:update')
  const input = object(value)
  onlyFields(input, ['title', 'dueOn', 'ownerId'])
  const id = text(customerId, 'id', 128)
  await assertCustomerAccess(store, principal, id)
  const ownerId = input.ownerId === undefined ? principal.user.id : text(input.ownerId, 'owner', 128)
  const taskId = randomUUID()
  await store.run(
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

export async function completeTask(store: OpsStore, principal: Principal, taskId: string, now: number) {
  requirePermission(principal, 'crm:update')
  const id = text(taskId, 'id', 128)
  const task = await store.one<{ customer_id: string }>(
    "SELECT customer_id FROM crm_tasks WHERE tenant_id=? AND id=? AND status='open'",
    principal.tenantId,
    id
  )
  if (!task) return fail(404, 'record_not_found')
  await assertCustomerAccess(store, principal, task.customer_id)
  const result = await store.run(
    "UPDATE crm_tasks SET status='done',updated_at=? WHERE tenant_id=? AND id=? AND status='open'",
    iso(now),
    principal.tenantId,
    id
  )
  if (!result.changes) return fail(404, 'record_not_found')
  return { id, status: 'done' }
}

export async function listRelations(store: OpsStore, principal: Principal, customerId: string) {
  requirePermission(principal, 'crm:read')
  const id = text(customerId, 'id', 128)
  await assertCustomerAccess(store, principal, id)
  const where = ['x.tenant_id=?', 'x.customer_id=?', 'x.customer_id<>x.related_customer_id']
  const values: (string | number | null)[] = [principal.tenantId, id]
  customerScope(principal, where, values)
  const sourceWhere = ['r.tenant_id=x.tenant_id', 'r.id=x.customer_id']
  customerScope(principal, sourceWhere, values)
  where.push(`EXISTS (SELECT 1 FROM crm_customers r WHERE ${sourceWhere.join(' AND ')})`)
  return store.all<Row>(
    `SELECT x.id,x.related_customer_id AS "relatedCustomerId",r.company AS "relatedCompany",x.kind,x.created_at AS "createdAt"
     FROM crm_relations x JOIN crm_customers r ON r.tenant_id=x.tenant_id AND r.id=x.related_customer_id
     WHERE ${where.join(' AND ')} ORDER BY x.id`,
    ...values
  )
}

export async function createRelation(
  store: OpsStore,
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
  await assertCustomerAccess(store, principal, id)
  await assertCustomerAccess(store, principal, related)
  const relationId = randomUUID()
  await store.run(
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

export async function mergeCustomers(store: OpsStore, principal: Principal, value: unknown, now: number) {
  requirePermission(principal, 'crm:update')
  const input = object(value)
  onlyFields(input, ['sourceId', 'targetId'])
  const sourceId = text(input.sourceId, 'source', 128)
  const targetId = text(input.targetId, 'target', 128)
  if (sourceId === targetId) return fail(400, 'invalid_merge')
  await assertCustomerAccess(store, principal, sourceId)
  await assertCustomerAccess(store, principal, targetId)
  await assertMergeAffectedAccess(store, principal, sourceId)
  await store.run(
    'UPDATE crm_follow_ups SET customer_id=? WHERE tenant_id=? AND customer_id=?',
    targetId,
    principal.tenantId,
    sourceId
  )
  await store.run(
    'UPDATE crm_opportunities SET customer_id=? WHERE tenant_id=? AND customer_id=?',
    targetId,
    principal.tenantId,
    sourceId
  )
  await store.run(
    'UPDATE crm_contacts SET customer_id=?,primary_contact=0,updated_at=? WHERE tenant_id=? AND customer_id=?',
    targetId,
    iso(now),
    principal.tenantId,
    sourceId
  )
  await store.run(
    'UPDATE crm_tasks SET customer_id=? WHERE tenant_id=? AND customer_id=?',
    targetId,
    principal.tenantId,
    sourceId
  )
  await store.run(
    `DELETE FROM crm_relations WHERE tenant_id=? AND customer_id=? AND EXISTS (
       SELECT 1 FROM crm_relations AS kept
       WHERE kept.tenant_id=crm_relations.tenant_id AND kept.customer_id=?
         AND kept.related_customer_id=crm_relations.related_customer_id AND kept.kind=crm_relations.kind
     )`,
    principal.tenantId,
    sourceId,
    targetId
  )
  await store.run(
    'UPDATE crm_relations SET customer_id=? WHERE tenant_id=? AND customer_id=?',
    targetId,
    principal.tenantId,
    sourceId
  )
  await store.run(
    `DELETE FROM crm_relations WHERE tenant_id=? AND related_customer_id=? AND EXISTS (
       SELECT 1 FROM crm_relations AS kept
       WHERE kept.tenant_id=crm_relations.tenant_id AND kept.related_customer_id=?
         AND kept.customer_id=crm_relations.customer_id AND kept.kind=crm_relations.kind
     )`,
    principal.tenantId,
    sourceId,
    targetId
  )
  await store.run(
    'UPDATE crm_relations SET related_customer_id=? WHERE tenant_id=? AND related_customer_id=?',
    targetId,
    principal.tenantId,
    sourceId
  )
  await store.run(
    'DELETE FROM crm_relations WHERE tenant_id=? AND customer_id=related_customer_id AND customer_id=?',
    principal.tenantId,
    targetId
  )
  await store.run(
    'UPDATE crm_customers SET merged_into_id=?,updated_at=? WHERE tenant_id=? AND id=?',
    targetId,
    iso(now),
    principal.tenantId,
    sourceId
  )
  return { sourceId, targetId }
}

export async function importCustomers(store: OpsStore, principal: Principal, value: unknown, now: number) {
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
    await store.run(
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
    await store.run(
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

export async function exportCustomers(store: OpsStore, principal: Principal) {
  requirePermission(principal, 'crm:export')
  const { sql, values } = customerExportQuery(principal)
  const rows = await store.all<Row>(sql, ...values)
  return {
    items: rows.map((row) => ({
      ...row,
      email: permits(principal.role.permissions, 'crm:email') ? row.email : '',
      phone: permits(principal.role.permissions, 'crm:phone') ? row.phone : '',
    })),
  }
}

export async function downloadAttachment(
  store: OpsStore,
  principal: Principal,
  requestId: string,
  attachmentId: string
) {
  requirePermission(principal, 'access:read')
  const row = await store.one<{ name: string; content_type: string; content: string | null; size_bytes: number }>(
    `SELECT name,content_type,content,size_bytes FROM access_request_attachments
     WHERE tenant_id=? AND request_id=? AND id=?`,
    principal.tenantId,
    text(requestId, 'id', 128),
    text(attachmentId, 'id', 128)
  )
  if (!row) return fail(404, 'record_not_found')
  if (!row.content) return fail(404, 'attachment_content_missing')
  return { name: row.name, contentType: row.content_type, content: row.content, sizeBytes: row.size_bytes }
}

export function parseAttachmentContent(value: unknown) {
  if (value === undefined || value === null || value === '') return null
  if (typeof value !== 'string' || value.length > ATTACHMENT_CONTENT_LIMIT) return fail(400, 'invalid_content')
  return value
}

export function attachmentDigest(content: string) {
  return createHash('sha256').update(content).digest('hex')
}
