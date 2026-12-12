import type { ApplicationModule } from '@platform/modules'
import { aiManifest } from './manifest'
import { aiRoutes } from './routes'

export const aiModule: ApplicationModule = {
  ...aiManifest,
  routes: aiRoutes,
}
