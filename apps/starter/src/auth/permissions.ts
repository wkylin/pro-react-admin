import {
  filterAuthorizedItems,
  hasEffectivePermission,
  type AccessRequirements,
  type PermissionSnapshot,
} from '@pro-react-admin/auth'

export type StarterRole = 'admin' | 'editor' | 'viewer'

export type StarterPermission =
  'dashboard:read' | 'users:read' | 'users:create' | 'users:update' | 'users:delete' | 'audit:read' | 'settings:read'

const ROLE_PERMISSIONS: Readonly<Record<StarterRole, readonly StarterPermission[]>> = {
  admin: [
    'dashboard:read',
    'users:read',
    'users:create',
    'users:update',
    'users:delete',
    'audit:read',
    'settings:read',
  ],
  editor: ['dashboard:read', 'users:read', 'users:create', 'users:update', 'audit:read', 'settings:read'],
  viewer: ['dashboard:read', 'users:read', 'settings:read'],
}

export function getPermissionsForRole(role: StarterRole): readonly StarterPermission[] {
  return ROLE_PERMISSIONS[role]
}

export function getPermissionSnapshot(role: StarterRole): PermissionSnapshot {
  const permissions = ROLE_PERMISSIONS[role]
  return {
    roles: [{ code: role, permissions }],
    permissions,
  }
}

export function canPerform(role: StarterRole, permission?: StarterPermission): boolean {
  if (!permission) return true
  return hasEffectivePermission(getPermissionSnapshot(role), permission)
}

export function filterByStarterPermission<T>(
  role: StarterRole,
  items: readonly T[],
  getRequirement: (item: T) => AccessRequirements | undefined
): T[] {
  return filterAuthorizedItems(getPermissionSnapshot(role), items, getRequirement)
}
