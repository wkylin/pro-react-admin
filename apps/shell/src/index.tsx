import { ProThemeIndex as ThemeIndex } from '@pro-react-admin/app-shell'
import { ProThemeProvider } from '@theme/hooks'
import WatermarkProvider from '@wui/WatermarkProvider'
import { renderApp, configureAppShell } from '@pro-react-admin/app-shell'
import rootRouter from './routers'
import AuthRouter from './routers/authRouter'

configureAppShell({ router: rootRouter, AuthRouter })

renderApp({
  projectId: 'shell',
  identifierPrefix: 'wuiShell',
  children: (
    <ProThemeProvider projectId="shell">
      <WatermarkProvider content="Micro Frontend Shell">
        <ThemeIndex />
      </WatermarkProvider>
    </ProThemeProvider>
  ),
})
