import { createModuleRegistry } from '@platform/modules'
import { notificationsModule } from '@features/notifications/module'
import { pagePatternsModule } from '@features/pagePatterns/module'
import { crmModule } from '@features/crm/module'

export const defaultModules = createModuleRegistry([notificationsModule, pagePatternsModule, crmModule], {
  hostVersion: __APP_VERSION__,
})
