import { canUseScope, isScopedResource, permits, scopeFor, type ResourceScopes } from './accessDecision.ts'

export interface RoleGrantSummary {
  code: string
  permissions: readonly string[]
  scopes?: ResourceScopes
}

export interface PermissionSnapshot {
  roles: readonly RoleGrantSummary[]
  permissions: readonly string[]
}

export interface AccessRequirements<P extends string = string> {
  permission?: P | readonly P[]
  roles?: string | readonly string[]
  requireAll?: boolean
}

/** Keep one role's grant and scope together; never combine them across roles. */
export function hasEffectivePermission(current: PermissionSnapshot, permission: string, recordId?: string): boolean {
  if (!current.roles.length) return permits(current.permissions, permission)
  const resource = permission.split(':', 1)[0]
  return current.roles.some((role) => {
    if (!permits(role.permissions, permission)) return false
    if (!isScopedResource(resource)) return true
    const scope = scopeFor(role.scopes, resource)
    return scope.mode !== 'deny' && (!recordId || canUseScope(scope, recordId))
  })
}

/** null means no explicit requirement was declared and the caller's fallback whitelist decides. */
export function evaluateAccessRequirements<P extends string = string>(
  current: PermissionSnapshot,
  required: AccessRequirements<P>
): boolean | null {
  const permissions = required.permission
  const roles = required.roles
  if (!permissions && !roles) return null
  const combine = (values: boolean[]) => (required.requireAll ? values.every(Boolean) : values.some(Boolean))
  const permissionAllowed =
    !permissions ||
    (Array.isArray(permissions)
      ? combine(permissions.map((permission) => hasEffectivePermission(current, permission)))
      : hasEffectivePermission(current, permissions as string))
  const roleCodes = current.roles.map((role) => role.code)
  const roleAllowed =
    !roles ||
    (Array.isArray(roles)
      ? combine(roles.map((role) => roleCodes.includes(role)))
      : roleCodes.includes(roles as string))
  return permissionAllowed && roleAllowed
}

export function filterAuthorizedItems<T>(
  current: PermissionSnapshot,
  items: readonly T[],
  getRequirement: (item: T) => AccessRequirements | undefined
): T[] {
  return items.filter((item) => {
    const req = getRequirement(item)
    if (!req) return true
    return evaluateAccessRequirements(current, req) !== false
  })
}
