import { Navigate } from 'react-router-dom'
import type { ReactNode } from 'react'
import { annotateRoutesWithPermissions, normalizeRouteTree, type RouteNode } from '@platform/navigation/routes'
import EnterpriseSignIn from '@platform/auth/components/EnterpriseSignIn'
import { LanguageSwitcher } from '@pro-react-admin/i18n'
import QualityApp from '../workflow/QualityApp'
import ProjectBNotFound from '../pages/NotFound'
import styles from '../workflow/quality.module.less'

function StandaloneFrame({ children }: { children: ReactNode }) {
  return (
    <>
      <header className={styles.standaloneToolbar}>
        <LanguageSwitcher />
      </header>
      {children}
    </>
  )
}

const rawRootRouter: RouteNode[] = [
  { path: '/', name: 'Project B', auth: false, element: <Navigate to="/projectB/tasks" replace /> },
  {
    path: '/signin',
    name: 'Sign in',
    auth: false,
    element: (
      <StandaloneFrame>
        <EnterpriseSignIn />
      </StandaloneFrame>
    ),
  },
  {
    path: '/projectB/*',
    name: 'Project B',
    auth: false,
    element: (
      <StandaloneFrame>
        <QualityApp />
      </StandaloneFrame>
    ),
  },
  {
    path: '*',
    auth: false,
    element: (
      <StandaloneFrame>
        <ProjectBNotFound />
      </StandaloneFrame>
    ),
  },
]

const rootRouter = normalizeRouteTree(rawRootRouter)
const annotatedRootRouter = annotateRoutesWithPermissions(rootRouter)

export { flattenRouteNodes as flattenRoutes } from '@platform/navigation/routes'
export { rootRouter, annotatedRootRouter }
export default annotatedRootRouter
