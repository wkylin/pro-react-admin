import { lazy } from 'react'
import type { RouteNode } from '@platform/navigation/routes'

const Exception403 = lazy(() => import('../pages/Forbidden'))
const Exception404 = lazy(() => import('@wui/data-display/Exception/exception404'))
const NoMatch = lazy(() => import('@stateless/NoMatch'))

export const errorRoutes: RouteNode[] = [
  { path: '/403', name: '403', element: <Exception403 /> },
  { path: '/404', name: '404', element: <Exception404 /> },
  { path: '*', name: 'No Match', element: <NoMatch /> },
]
