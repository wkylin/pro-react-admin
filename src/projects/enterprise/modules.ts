import { createModuleRegistry } from '@platform/modules'
import { administrationModule } from '@features/administration/module'
import { salesModule } from '@features/sales/module'

export const enterpriseModules = createModuleRegistry(
  __APP_DEMO__ ? [administrationModule] : [administrationModule, salesModule],
  {
    hostVersion: __APP_VERSION__,
  }
)
