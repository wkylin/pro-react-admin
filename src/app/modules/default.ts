import { createModuleRegistry } from '@platform/modules'
import { administrationModule } from '@features/administration/module'
import { notificationsModule } from '@features/notifications/module'
import { pagePatternsModule } from '@features/pagePatterns/module'
import { crmModule } from '@features/crm/module'
import { aiModule } from '@features/ai/module'
import { chatRoomModule } from '@features/chatRoom/module'

export const defaultModules = createModuleRegistry(
  [administrationModule, notificationsModule, pagePatternsModule, crmModule, aiModule, chatRoomModule],
  {
    hostVersion: __APP_VERSION__,
  }
)
