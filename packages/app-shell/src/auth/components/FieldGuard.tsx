import type { FC, ReactNode } from 'react'
import type { PermissionCode } from '@pro-react-admin/auth/browser'
import PermissionGuard from './PermissionGuard'

const FieldGuard: FC<{
  permission: PermissionCode
  fallback?: ReactNode
  children: ReactNode
}> = ({ permission, fallback = null, children }) => (
  <PermissionGuard permission={permission} fallback={fallback}>
    {children}
  </PermissionGuard>
)

export default FieldGuard
