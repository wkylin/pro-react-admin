import { createModuleRegistry } from '@platform/modules'
import { administrationModule } from './features/administration/module'
import { salesModule } from '@admin/features/sales/module'
import { notificationsModule } from './features/notifications/module'
import { assistantModule } from './features/assistant/module'
import { selectEnterpriseModules } from './moduleSelection'

export const enterpriseModules = createModuleRegistry(
  selectEnterpriseModules({
    isDemo: __APP_DEMO__,
    administrationModule,
    salesModule,
    notificationsModule,
    assistantModule,
  }),
  { hostVersion: __APP_VERSION__ }
)
