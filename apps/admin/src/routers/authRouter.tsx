import { Navigate, useLocation, matchRoutes, type RouteObject } from 'react-router-dom'
import type { PropsWithChildren } from 'react'
import { usePermission } from '@pro-react-admin/auth/browser'
import { readStoredToken } from '@pro-react-admin/auth/browser'
import { evaluateAccessRequirements, canAccessPath, type AccessRequirements } from '@pro-react-admin/auth/browser'
import type { RouteNode } from '@platform/navigation/routes'
import { AccessGate } from '@pro-react-admin/app-shell'
import rootRouter from './index'

const publicRoutes = ['/signin', '/invite', '/terms', '/privacy', '/403', '/404']

function isPublicRoute(path: string) {
  return publicRoutes.some((route) => path === route || path.startsWith(`${route}/`))
}

function isRouteConfigPublic(routeConfig?: { auth?: boolean; meta?: { access?: string } | null }) {
  return !!routeConfig && (routeConfig.auth === false || routeConfig.meta?.access === 'public')
}

export default function AdminAuthRouter({ children }: PropsWithChildren) {
  const { pathname } = useLocation()
  const { current, loading, status, refreshPermissions } = usePermission()
  const token = readStoredToken()
  const matched = matchRoutes(rootRouter as RouteObject[], { pathname })?.at(-1)?.route as RouteNode | undefined
  if (token && pathname === '/signin') return <Navigate to="/" replace />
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
