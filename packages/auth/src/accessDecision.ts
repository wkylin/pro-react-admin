/** The same grant and resource-scope rules are used by the browser and enterprise API. */
export type ScopedResource = 'user' | 'role' | 'customer' | 'opportunity'
export type ScopeMode = 'global' | 'restricted' | 'deny'
export const SCOPED_RESOURCES: readonly ScopedResource[] = ['user', 'role', 'customer', 'opportunity']

export interface ResourceScope {
  mode: ScopeMode
  ids: readonly string[]
  owner?: 'self' | 'department'
}

export type ResourceScopes = Partial<Record<ScopedResource, ResourceScope>>

export function isScopedResource(resource: string): resource is ScopedResource {
  return (SCOPED_RESOURCES as readonly string[]).includes(resource)
}

function denied(grants: readonly string[], permission: string): boolean {
  const resource = permission.split(':', 1)[0]
  return grants.includes(`deny:${permission}`) || grants.includes(`deny:${resource}:*`) || grants.includes('deny:*:*')
}

export function permits(grants: readonly string[], permission: string): boolean {
  if (denied(grants, permission)) return false
  const resource = permission.split(':', 1)[0]
  // Tenant administration is platform-wide; a tenant's *:* must never grant it.
  if (resource === 'tenant') return grants.includes(permission) || grants.includes('tenant:*')
  if (permission === 'crm:email' || permission === 'crm:phone' || permission === 'crm:amount')
    return (
      grants.includes('*:*') || grants.includes('crm:*') || grants.includes('crm:read') || grants.includes(permission)
    )
  return grants.includes('*:*') || grants.includes(permission) || grants.includes(`${resource}:*`)
}

export function canDelegate(grants: readonly string[], requested: readonly string[]): boolean {
  return requested.every((permission) => {
    if (permission.startsWith('deny:')) {
      const positive = permission.slice(5)
      return grants.includes(permission) || permits(grants, positive)
    }
    return permits(grants, permission)
  })
}

export function scopeFor(scopes: ResourceScopes | undefined, resource: ScopedResource): ResourceScope {
  return scopes?.[resource] ?? { mode: 'global', ids: [] }
}

export function canUseScope(scope: ResourceScope, recordId?: string): boolean {
  if (scope.mode === 'deny') return false
  if (scope.mode === 'global') return true
  return Boolean(recordId && scope.ids.includes(recordId))
}

export function canDelegateScope(actor: ResourceScope, requested: ResourceScope): boolean {
  if (requested.mode === 'deny') return true
  if (actor.owner === 'self' && requested.owner !== 'self') return false
  if (actor.owner === 'department' && requested.owner !== 'self' && requested.owner !== 'department') return false
  if (actor.mode === 'global') return true
  if (actor.mode === 'deny' || requested.mode === 'global') return false
  return requested.ids.every((id) => actor.ids.includes(id))
}

export function scopedDecision(
  grants: readonly string[],
  scopes: ResourceScopes | undefined,
  permission: string,
  recordId?: string
): { allowed: boolean; reason: 'missing_permission' | 'scope_denied' | 'outside_scope' | 'allowed' } {
  if (!permits(grants, permission)) return { allowed: false, reason: 'missing_permission' }
  const resource = permission.split(':', 1)[0]
  if (!isScopedResource(resource)) return { allowed: true, reason: 'allowed' }
  const scope = scopeFor(scopes, resource)
  if (scope.mode === 'deny') return { allowed: false, reason: 'scope_denied' }
  if (scope.mode === 'restricted' && !canUseScope(scope, recordId)) return { allowed: false, reason: 'outside_scope' }
  return { allowed: true, reason: 'allowed' }
}
