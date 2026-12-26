import { Navigate, useLocation, matchRoutes, type RouteObject } from 'react-router-dom'
import type { PropsWithChildren } from 'react'
import { usePermission } from '@pro-react-admin/auth/browser'
import { readStoredToken } from '@pro-react-admin/auth/browser'
import { evaluateAccessRequirements, canAccessPath, type AccessRequirements } from '@pro-react-admin/auth/browser'
import { isPublicRoute, isRouteConfigPublic } from '@app/routing/config/publicRoutes'
import rootRouter from '@routers'
import type { RouteNode } from '@platform/navigation/routes'
import { AccessGate } from '@pro-react-admin/app-shell'

/** Check the matched leaf against the same live snapshot as menus and action guards. */
export default function AuthRouterBase({ children }: PropsWithChildren<{ route?: object }>) {
  const { pathname } = useLocation()
  const { current, loading, status, refreshPermissions } = usePermission()
  const token = readStoredToken()
  const matched = matchRoutes(rootRouter as RouteObject[], { pathname })?.at(-1)?.route as RouteNode | undefined
  if (token && (pathname === '/signin' || pathname === '/signup')) return <Navigate to="/" replace />
  const overviewRoute =
    !token && pathname === '/'
      ? (matchRoutes(rootRouter as RouteObject[], { pathname: '/overview' })?.at(-1)?.route as RouteNode | undefined)
      : undefined
  if (overviewRoute?.path === 'overview' || overviewRoute?.path === '/overview')
    return <Navigate to="/overview" replace />
  if (isPublicRoute(pathname) || isRouteConfigPublic(matched)) return <>{children}</>
  if (!token) return <Navigate to="/signin" replace />
  if (!current && (loading || status === 'idle' || status === 'error'))
    return <AccessGate failed={status === 'error'} onRetry={() => void refreshPermissions()} />
  const allowed =
    current &&
    (evaluateAccessRequirements(current, (matched?.meta ?? {}) as AccessRequirements) ??
      canAccessPath(current, pathname))
  return allowed ? <>{children}</> : <Navigate to="/403" replace />
}
