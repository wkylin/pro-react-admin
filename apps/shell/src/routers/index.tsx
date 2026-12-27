import React from 'react'
import { Navigate } from 'react-router-dom'
import NoMatch from '@stateless/NoMatch'
import EnterpriseSignIn from '@platform/auth/components/EnterpriseSignIn'
import { Architecture, Communications, Portal } from '../pages/Workspace'
import RemoteApp from '../pages/RemoteApp'
import type { RemoteName } from '../remote-components'
import registry from '../../../../config/project-registry.json'

const remoteRoutes = registry.remotes.map((remote) => ({
  path: `${remote.routePath}/*`,
  auth: false,
  element: <RemoteApp remote={remote.name as RemoteName} />,
}))

const routes = [
  { path: '/', auth: false, element: <Navigate to="/portal" replace /> },
  { path: '/portal', auth: false, element: <Portal /> },
  { path: '/architecture', auth: false, element: <Architecture /> },
  { path: '/communications', auth: false, element: <Communications /> },
  { path: '/signin', auth: false, element: <EnterpriseSignIn /> },
  ...remoteRoutes,
  { path: '*', auth: false, element: <NoMatch /> },
]

export default routes
