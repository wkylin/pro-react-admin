import type { ApplicationModule } from '@platform/modules'
import { assistantRoutes } from './routes'
import { AssistantProvider } from './model/session'
import { AssistantAction } from './components/AssistantAction'
import { assistantManifest } from './manifest'

export const assistantModule: ApplicationModule = {
  ...assistantManifest,
  routes: assistantRoutes,
  Provider: AssistantProvider,
  headerAction: { Component: AssistantAction, route: '/assistant' },
}
