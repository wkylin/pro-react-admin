import type { FC } from 'react'
import { Outlet } from 'react-router-dom'
import { getAppShellAuthRouter } from '../runtime'

const RootLayout: FC = () => {
  const AuthRouter = getAppShellAuthRouter()
  return (
    <AuthRouter>
      <Outlet />
    </AuthRouter>
  )
}

export default RootLayout
