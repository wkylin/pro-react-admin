import type { ApplicationModule } from '@platform/modules'
import { chatRoomManifest } from './manifest'
import { chatRoomRoutes } from './routes'

export const chatRoomModule: ApplicationModule = {
  ...chatRoomManifest,
  routes: chatRoomRoutes,
}
