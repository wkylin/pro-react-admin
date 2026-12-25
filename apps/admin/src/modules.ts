import { createModuleRegistry } from '@platform/modules'
import { administrationModule } from './features/administration/module'
import { salesModule } from '@admin/features/sales/module'
import { assistantModule } from './features/assistant/module'
import { selectEnterpriseModules } from './moduleSelection'

export const enterpriseModules = createModuleRegistry(
  selectEnterpriseModules({ isDemo: __APP_DEMO__, administrationModule, salesModule, assistantModule }),
  { hostVersion: __APP_VERSION__ }
)
