import { lazy } from 'react'
import type { RouteNode } from '@platform/navigation/routes'

const AiWorkbench = lazy(() => import('./workbench'))
const ChatGpt = lazy(() => import('./chatgpt'))

export const aiRoutes: RouteNode[] = [
  {
    path: 'ai-workbench',
    name: 'AI Workbench',
    i18nKey: 'menu.aiWorkbench',
    element: <AiWorkbench />,
  },
  {
    path: 'chatgpt',
    name: 'ChatGPT Markmap',
    element: <ChatGpt />,
  },
]
