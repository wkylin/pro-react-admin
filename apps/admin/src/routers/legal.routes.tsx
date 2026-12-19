import { lazy } from 'react'
import type { RouteNode } from '@platform/navigation/routes'

const Terms = lazy(() => import('../pages/terms'))
const Privacy = lazy(() => import('../pages/privacy'))

export const legalRoutes: RouteNode[] = [
  { path: 'terms', name: '用户协议', auth: false, element: <Terms /> },
  { path: 'privacy', name: '隐私政策', auth: false, element: <Privacy /> },
]
