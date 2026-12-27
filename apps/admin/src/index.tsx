import { renderApp, Application, configureAppShell } from '@pro-react-admin/app-shell'
import rootRouter from './routers'
import AuthRouter from './routers/authRouter'
import IdleLock from './features/administration/IdleLock'

configureAppShell({ router: rootRouter, AuthRouter })

renderApp({
  projectId: 'enterprise',
  identifierPrefix: 'enterprise',
  children: (
    <>
      <Application name="Pro React Admin" watermark={false} />
      <IdleLock />
    </>
  ),
})
