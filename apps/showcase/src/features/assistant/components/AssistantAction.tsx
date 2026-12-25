import type { ModuleActionProps } from '@platform/modules'
import PermissionGuard from '@platform/auth/components/PermissionGuard'
import { AssistantDrawer } from './AssistantDrawer'

export function AssistantAction({ buttonStyle }: ModuleActionProps) {
  return (
    <PermissionGuard permission="assistant:read">
      <AssistantDrawer buttonStyle={buttonStyle} />
    </PermissionGuard>
  )
}
