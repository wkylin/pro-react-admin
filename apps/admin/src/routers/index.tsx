import { lazy } from 'react'
import { ProtectedRoute } from '@pro-react-admin/app-shell'
import { normalizeRouteTree, annotateRoutesWithPermissions, type RouteNode } from '@platform/navigation/routes'
import { ApplicationModules } from '@platform/modules'
import { enterpriseModules } from '../modules'
import { SignIn } from '@pro-react-admin/app-shell'
import { errorRoutes } from './error.routes'
import { legalRoutes } from './legal.routes'

const Layout = lazy(() => import('@pro-react-admin/app-shell').then((module) => ({ default: module.AdminLayout })))
const Home = lazy(() => import('../pages/EnterpriseWorkspace'))
const InviteAcceptPage = lazy(() => import('../features/administration/pages/InviteAcceptPage'))
const enterpriseAuthRoutes: RouteNode[] = [
  { path: 'signin', name: 'Sign in', auth: false, element: <SignIn /> },
  { path: 'invite', name: 'Accept invitation', auth: false, element: <InviteAcceptPage /> },
  ...legalRoutes,
]
const raw: RouteNode[] = [
  {
    path: '/',
    name: '工作台',
    auth: true,
    element: (
      <ApplicationModules registry={enterpriseModules}>
        <ProtectedRoute>
          <Layout />
        </ProtectedRoute>
      </ApplicationModules>
    ),
    children: [{ index: true, name: '工作台', element: <Home /> }, ...enterpriseModules.routes],
  },
  ...enterpriseAuthRoutes,
  ...errorRoutes.map((route) => ({ ...route, auth: false })),
]
export const annotatedRootRouter = annotateRoutesWithPermissions(normalizeRouteTree(raw))
export { flattenRouteNodes as flattenRoutes } from '@platform/navigation/routes'
export default annotatedRootRouter
