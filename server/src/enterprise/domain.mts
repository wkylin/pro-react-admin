import { randomBytes, scrypt, timingSafeEqual, createHash } from 'node:crypto'
import { promisify } from 'node:util'
import {
  permits,
  canDelegate,
  type ResourceScope,
  type ResourceScopes,
} from '../../../packages/auth/src/accessDecision.ts'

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

export const AUDIT_FILTER_KEYS = ['action', 'resource', 'actor', 'outcome', 'requestId', 'from', 'to'] as const
export const AUDIT_EXPORT_LIMIT = 5000

const firstFilterValue = (value: unknown): string | undefined => {
  if (Array.isArray(value)) return firstFilterValue(value[0])
  if (typeof value === 'number' && Number.isFinite(value)) return String(value)
  if (typeof value === 'boolean') return String(value)
  if (typeof value !== 'string') return undefined
  const trimmed = value.trim()
  return trimmed ? trimmed : undefined
}

export function collectListFilters(query: Record<string, unknown>): Record<string, string> {
  const collected: Record<string, string> = {}
  const assign = (key: string, value: unknown) => {
    const next = firstFilterValue(value)
    if (next) collected[key] = next
  }
  if (query.filters && typeof query.filters === 'object' && !Array.isArray(query.filters)) {
    for (const [key, value] of Object.entries(query.filters as Record<string, unknown>)) assign(key, value)
  }
  for (const [key, value] of Object.entries(query)) {
    const nested = /^filters\[([A-Za-z][A-Za-z0-9_]*)\]$/.exec(key)
    if (nested) assign(nested[1], value)
  }
  return collected
}

export function parseAuditFilters(query: Record<string, unknown>, resource: Resource): Record<string, string> {
  const filters = collectListFilters(query)
  if (resource === 'audit') {
    for (const key of AUDIT_FILTER_KEYS) {
      if (filters[key] === undefined) {
        const top = firstFilterValue(query[key])
        if (top) filters[key] = top
      }
    }
  }
  const allowed = resource === 'audit' ? new Set<string>(AUDIT_FILTER_KEYS) : new Set<string>()
  for (const key of Object.keys(filters)) {
    if (!allowed.has(key) || filters[key].length > 200) fail(400, 'invalid_filter')
  }
  if (filters.outcome && filters.outcome !== 'success' && filters.outcome !== 'denied') fail(400, 'invalid_filter')
  if (filters.from && !Number.isFinite(Date.parse(filters.from))) fail(400, 'invalid_filter')
  if (filters.to && !Number.isFinite(Date.parse(filters.to))) fail(400, 'invalid_filter')
  if (filters.from && filters.to && Date.parse(filters.from) > Date.parse(filters.to)) fail(400, 'invalid_filter')
  return filters
}

export function auditFilterSql(filters: Record<string, string>, like: 'LIKE' | 'ILIKE') {
  const clauses: string[] = []
  const bindings: string[] = []
  const contains = (value: string) => `%${value.replace(/[\\%_]/g, '\\$&')}%`
  if (filters.action) {
    clauses.push('action=?')
    bindings.push(filters.action)
  }
  if (filters.resource) {
    clauses.push('resource=?')
    bindings.push(filters.resource)
  }
  if (filters.actor) {
    clauses.push(`actor ${like} ? ESCAPE '\\'`)
    bindings.push(contains(filters.actor))
  }
  if (filters.outcome) {
    clauses.push('outcome=?')
    bindings.push(filters.outcome)
  }
  if (filters.requestId) {
    clauses.push('request_id=?')
    bindings.push(filters.requestId)
  }
  if (filters.from) {
    clauses.push('at>=?')
    bindings.push(filters.from)
  }
  if (filters.to) {
    clauses.push('at<=?')
    bindings.push(filters.to)
  }
  return { sql: clauses.length ? ` AND ${clauses.join(' AND ')}` : '', bindings }
}

export function formatAuditCsv(items: Record<string, unknown>[]): string {
  const columns = [
    'id',
    'at',
    'actor',
    'action',
    'resource',
    'recordId',
    'requestId',
    'principalId',
    'ipAddress',
    'userAgent',
    'outcome',
    'before',
    'after',
  ]
  const cell = (value: unknown) => {
    const textValue = value == null ? '' : typeof value === 'string' ? value : JSON.stringify(value)
    return `"${textValue.replace(/"/g, '""')}"`
  }
  return [columns.join(','), ...items.map((row) => columns.map((column) => cell(row[column])).join(','))].join('\n')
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
export function hashesEqual(left: string, right: string): boolean {
  const a = Buffer.from(left)
  const b = Buffer.from(right)
  return a.length === b.length && timingSafeEqual(a, b)
}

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
  requestId?: string | null
  principalId?: string | null
  ipAddress?: string | null
  userAgent?: string | null
  outcome?: string | null
  before?: unknown
  after?: unknown
}
export type Resource = 'users' | 'roles' | 'audit'
export interface Principal {
  principalId: string
  tenantId: string
  user: User
  role: Role
  sessionHash: string
  sessionId?: string
  csrfHash?: string | null
  departmentId?: string | null
}

export function parseScopes(value: unknown): ResourceScopes {
  if (value === undefined) return {}
  const input = object(value)
  onlyFields(input, ['user', 'role', 'customer', 'opportunity'])
  const scopes: ResourceScopes = {}
  for (const resource of ['user', 'role', 'customer', 'opportunity'] as const) {
    if (input[resource] === undefined) continue
    const candidate = object(input[resource])
    onlyFields(candidate, ['mode', 'ids', 'owner'])
    const ids = candidate.ids
    if (!Array.isArray(ids)) return fail(400, 'invalid_scope')
    if (!['global', 'restricted', 'deny'].includes(String(candidate.mode))) return fail(400, 'invalid_scope')
    if (candidate.owner !== undefined && candidate.owner !== 'self' && candidate.owner !== 'department')
      return fail(400, 'invalid_scope')
    if (
      ids.length > 200 ||
      !ids.every((id: unknown) => typeof id === 'string' && id.length > 0 && id.length <= 128) ||
      (candidate.mode === 'restricted' && ids.length === 0) ||
      (candidate.mode !== 'restricted' && ids.length !== 0)
    )
      fail(400, 'invalid_scope')
    scopes[resource] = {
      mode: candidate.mode as ResourceScope['mode'],
      ids: [...new Set(ids as string[])],
      ...(candidate.owner === 'self' || candidate.owner === 'department'
        ? { owner: candidate.owner as 'self' | 'department' }
        : {}),
    }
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
