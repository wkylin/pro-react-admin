import { lazy } from 'react'
import type { RouteNode } from '@platform/navigation/routes'

const Assistant = lazy(() => import('./pages/AssistantPage'))

export const assistantRoutes: RouteNode[] = [
  { path: 'assistant', name: '技术底座助手', i18nKey: 'assistant.title', auth: true, element: <Assistant /> },
]
