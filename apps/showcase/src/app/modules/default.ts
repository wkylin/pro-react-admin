import { createModuleRegistry } from '@platform/modules'
import { notificationsModule } from '@features/notifications/module'
import { pagePatternsModule } from '@features/pagePatterns/module'
import { crmModule } from '@features/crm/module'
import { assistantModule } from '@features/assistant/module'

export const defaultModules = createModuleRegistry(
  [notificationsModule, pagePatternsModule, crmModule, assistantModule],
  {
    hostVersion: __APP_VERSION__,
  }
)
