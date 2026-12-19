import { lazy, type ReactNode } from 'react'
import {
  createModuleRegistry,
  normalizeRouteTree,
  type ModuleRoutePolicy,
  type RouteNode,
} from '@pro-react-admin/platform'

const DashboardPage = lazy(() => import('../pages/DashboardPage'))
const UsersPage = lazy(() => import('../pages/UsersPage'))
const AuditPage = lazy(() => import('../pages/AuditPage'))
const SettingsPage = lazy(() => import('../pages/SettingsPage'))

/** Application-owned home stays outside the module contract. `/` is not a feature route. */
const applicationRoutes = normalizeRouteTree([{ path: '/', name: 'Overview', element: <DashboardPage /> }])

const modulePolicies: Readonly<Record<string, ModuleRoutePolicy>> = {
  '/users': { permission: 'users:read', title: 'Team & Users' },
  '/audit': { permission: 'audit:read', title: 'Audit Trail' },
  '/settings': { permission: 'settings:read', title: 'Settings' },
}

const workspaceRegistry = createModuleRegistry(
  [
    {
      id: 'workspace',
      contractVersion: 2,
      version: '1.0.0',
      compatibility: { application: '>=1.0.0 <2.0.0' },
      capabilities: ['routes'],
      routes: [
        { path: '/users', element: <UsersPage /> },
        { path: '/audit', element: <AuditPage /> },
        { path: '/settings', element: <SettingsPage /> },
      ],
      data: { minimumSupportedVersion: 0, currentVersion: 0, migrations: [] },
      uninstall: { dataPolicy: 'ephemeral', cleanup: 'none' },
    },
  ],
  {
    hostVersion: '1.0.0',
    resolvePolicy: (path) => modulePolicies[path],
  }
)

export const starterRoutes: readonly RouteNode[] = [...applicationRoutes, ...workspaceRegistry.routes]

export function starterRouteElement(route: RouteNode): ReactNode {
  return (route.element ?? null) as ReactNode
}
