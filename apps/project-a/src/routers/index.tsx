import NoMatch from '@stateless/NoMatch'
import { annotateRoutesWithPermissions, normalizeRouteTree, type RouteNode } from '@platform/navigation/routes'

import RemoteHome from '../pages/RemoteHome'

const rawRootRouter: RouteNode[] = [
  {
    path: '/',
    name: 'ProjectA',
    auth: false,
    element: <RemoteHome />,
  },
  {
    path: '*',
    auth: false,
    element: <NoMatch />,
  },
]

const rootRouter = normalizeRouteTree(rawRootRouter)
const annotatedRootRouter = annotateRoutesWithPermissions(rootRouter)

export { flattenRouteNodes as flattenRoutes } from '@platform/navigation/routes'

export { rootRouter, annotatedRootRouter }
export default annotatedRootRouter
