import { ProThemeIndex as ThemeIndex } from '@pro-react-admin/app-shell'
import { ProThemeProvider } from '@theme/hooks'
import WatermarkProvider from '@wui/WatermarkProvider'
import { renderApp, configureAppShell } from '@pro-react-admin/app-shell'
import { registerServiceWorker } from '@platform/pwa/registerServiceWorker'
import { getEnv } from '@platform/config/env'
import rootRouter from '@routers'
import AuthRouter from '@routers/authRouter'
import SoundBar from '@pages/mediaAdapters/SoundBar'

configureAppShell({ router: rootRouter, SoundBar, AuthRouter })

registerServiceWorker()

// Populate the local tracking dashboard with page views during development only.
if (getEnv('NODE_ENV') === 'development') {
  void import('@platform/tracking').then(({ TrackerCore, PageViewPlugin }) => {
    const tracker = new TrackerCore({
      appId: 'pro-react-admin',
      appVersion: 'local',
      endpoint: '/api/tracking/collect',
      batchInterval: 1000,
    })
    tracker.use(PageViewPlugin)
  })
}

renderApp({
  children: (
    <ProThemeProvider projectId="default">
      <WatermarkProvider content="Pro React Admin">
        <ThemeIndex />
      </WatermarkProvider>
    </ProThemeProvider>
  ),
})
