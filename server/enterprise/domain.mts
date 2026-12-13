import { randomBytes, scrypt, timingSafeEqual, createHash } from 'node:crypto'
import { promisify } from 'node:util'
import {
  permits,
  canDelegate,
  type ResourceScope,
  type ResourceScopes,
} from '../../src/platform/auth/model/accessDecision.ts'

export { permits, canDelegate }

export class BusinessError extends Error {
  status: number
  code: string
  constructor(status: number, code: string, message = code) {
    super(message)
    this.status = status
    this.code = code
  }
}
export const fail = (status: number, code: string): never => {
  throw new BusinessError(status, code)
}
export function object(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return fail(400, 'invalid_body')
  return value as Record<string, unknown>
}
export function text(value: unknown, field: string, max = 80): string {
  if (typeof value !== 'string' || !value.trim() || value.trim().length > max) return fail(400, `invalid_${field}`)
  return value.trim()
}
export function tenantId(value: unknown): string {
  const id = text(value, 'tenant', 64)
  if (!/^[a-z][a-z0-9_-]*$/.test(id)) return fail(400, 'invalid_tenant')
  return id
}
export function email(value: unknown): string {
  const result = text(value, 'email', 254).toLowerCase()
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(result)) return fail(400, 'invalid_email')
  return result
}
export function password(value: unknown): string {
  if (typeof value !== 'string' || value.length < 12 || value.length > 256) return fail(400, 'invalid_password')
  return value
}
export function onlyFields(input: Record<string, unknown>, fields: readonly string[]): void {
  if (Object.keys(input).some((key) => !fields.includes(key))) fail(400, 'unknown_field')
}
const derive = promisify(scrypt)
export async function hashPassword(value: string): Promise<string> {
  const salt = randomBytes(16).toString('hex')
  const hash = (await derive(value, salt, 64)) as Buffer
  return `scrypt:${salt}:${hash.toString('hex')}`
}
export async function verifyPassword(value: string, stored: string | null): Promise<boolean> {
  // Equal-cost derivation for unknown users; no plaintext passwords or recoverable tokens are stored.
  const [, salt, expected] = (stored || `scrypt:${'0'.repeat(32)}:${'0'.repeat(128)}`).split(':')
  const actual = (await derive(value, salt, 64)) as Buffer
  const wanted = Buffer.from(expected, 'hex')
  return Boolean(stored) && wanted.length === actual.length && timingSafeEqual(wanted, actual)
}
export const tokenHash = (token: string): string => createHash('sha256').update(token).digest('hex')

export interface User {
  id: string
  name: string
  email: string
  role: string
  status: 'active' | 'disabled'
}
export interface Role {
  id: string
  name: string
  code: string
  permissions: string[]
  scopes?: ResourceScopes
}
export interface Audit {
  id: string
  actor: string
  action: string
  resource: string
  recordId: string
  at: string
}
export type Resource = 'users' | 'roles' | 'audit'
export interface Principal {
  principalId: string
  tenantId: string
  user: User
  role: Role
  sessionHash: string
}

export function parseScopes(value: unknown): ResourceScopes {
  if (value === undefined) return {}
  const input = object(value)
  onlyFields(input, ['user', 'role'])
  const scopes: ResourceScopes = {}
  for (const resource of ['user', 'role'] as const) {
    if (input[resource] === undefined) continue
    const candidate = object(input[resource])
    onlyFields(candidate, ['mode', 'ids'])
    const ids = candidate.ids
    if (!Array.isArray(ids)) return fail(400, 'invalid_scope')
    if (!['global', 'restricted', 'deny'].includes(String(candidate.mode))) return fail(400, 'invalid_scope')
    if (
      ids.length > 200 ||
      !ids.every((id: unknown) => typeof id === 'string' && id.length > 0 && id.length <= 128) ||
      (candidate.mode === 'restricted' && ids.length === 0) ||
      (candidate.mode !== 'restricted' && ids.length !== 0)
    )
      fail(400, 'invalid_scope')
    scopes[resource] = { mode: candidate.mode as ResourceScope['mode'], ids: [...new Set(ids as string[])] }
  }
  return scopes
}

export function storedScopes(value: string | null | undefined): ResourceScopes {
  if (value == null) return {}
  try {
    return parseScopes(JSON.parse(value))
  } catch {
    return fail(500, 'invalid_stored_scope')
  }
}

export interface ReviewerGroup {
  permissions: string
  scopes: string | null
  total: number
}

// Both stores use bound '?' parameters. Aggregate before loading any role JSON.
export function reviewerGroups(tenant: string, excludedUsers: string[], excludedRole?: string): [string, ...string[]] {
  const conditions = ['tenant_id=?', "status='active'"]
  const values = [tenant]
  if (excludedUsers.length) {
    conditions.push(`id NOT IN (${excludedUsers.map(() => '?').join(',')})`)
    values.push(...excludedUsers)
  }
  if (excludedRole !== undefined) {
    conditions.push('role<>?')
    values.push(excludedRole)
  }
  return [
    `SELECT r.permissions, s.scopes, members.total FROM (
       SELECT tenant_id, role, COUNT(*) AS total FROM users
       WHERE ${conditions.join(' AND ')} GROUP BY tenant_id, role
     ) members
     JOIN roles r ON r.tenant_id=members.tenant_id AND r.code=members.role
     LEFT JOIN role_scopes s ON s.tenant_id=r.tenant_id AND s.role_code=r.code`,
    ...values,
  ]
}

export function countReviewers(groups: ReviewerGroup[]): number {
  let total = 0
  for (const group of groups) {
    // Preserve the role loader's validation of persisted scopes.
    storedScopes(group.scopes)
    if (permits(JSON.parse(group.permissions), 'access:approve')) total += group.total
  }
  return total
}

// Read and insert in the same IMMEDIATE (SQLite) or retryable SERIALIZABLE (PostgreSQL) transaction.
export const pendingAccessRequestSql = `SELECT * FROM access_requests
  WHERE tenant_id=? AND actor_id=? AND kind=? AND target_id=? AND fingerprint=? AND status='pending'
  ORDER BY CASE WHEN reason=? THEN 0 ELSE 1 END, created_at, id LIMIT 1`
