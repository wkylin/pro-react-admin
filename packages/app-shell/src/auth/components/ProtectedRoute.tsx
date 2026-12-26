import type { ReactNode, FC } from 'react'
import { Navigate } from 'react-router-dom'
import { readStoredToken } from '@pro-react-admin/auth/browser'
import { usePermission } from '@pro-react-admin/auth/browser'
import { evaluateAccessRequirements } from '@pro-react-admin/auth/browser'
import type { PermissionCode } from '@pro-react-admin/auth/browser'
import AccessGate from './AccessGate'

interface ProtectedRouteProps {
  children: ReactNode
  // 可选的权限/角色检查
  permission?: PermissionCode | PermissionCode[]
  roles?: string[]
  requireAll?: boolean
  fallback?: ReactNode
}

export const ProtectedRoute: FC<ProtectedRouteProps> = ({
  children,
  permission,
  roles,
  requireAll = false,
  fallback,
}) => {
  const { current, loading, status, refreshPermissions } = usePermission()
  if (!readStoredToken()) return <Navigate to="/signin" replace />
  if (!permission && !roles?.length) return <>{children}</>
  if (!current && (loading || status === 'idle' || status === 'error'))
    return <AccessGate failed={status === 'error'} onRetry={() => void refreshPermissions()} />
  const allowed = current && evaluateAccessRequirements(current, { permission, roles, requireAll })
  return allowed ? <>{children}</> : fallback !== undefined ? <>{fallback}</> : <Navigate to="/403" replace />
}
