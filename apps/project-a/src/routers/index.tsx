import { Navigate } from 'react-router-dom'
import type { ReactNode } from 'react'
import NoMatch from '@stateless/NoMatch'
import { annotateRoutesWithPermissions, normalizeRouteTree, type RouteNode } from '@platform/navigation/routes'
import EnterpriseSignIn from '@platform/auth/components/EnterpriseSignIn'
import { LanguageSwitcher } from '@pro-react-admin/i18n'
import { ProjectAStandaloneApp } from '../mfe/App'
import styles from '../mfe/requirements.module.less'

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
  { path: '/', name: 'ProjectA', auth: false, element: <Navigate to="/projectA/requirements" replace /> },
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
    path: '/projectA/*',
    name: 'ProjectA',
    auth: false,
    element: (
      <StandaloneFrame>
        <ProjectAStandaloneApp />
      </StandaloneFrame>
    ),
  },
  {
    path: '*',
    auth: false,
    element: (
      <StandaloneFrame>
        <NoMatch />
      </StandaloneFrame>
    ),
  },
]

const rootRouter = normalizeRouteTree(rawRootRouter)
const annotatedRootRouter = annotateRoutesWithPermissions(rootRouter)

export { flattenRouteNodes as flattenRoutes } from '@platform/navigation/routes'
export { rootRouter, annotatedRootRouter }
export default annotatedRootRouter
