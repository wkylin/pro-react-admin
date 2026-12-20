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
// Skip collection when the local API (127.0.0.1:5200 by default) is not running,
// so frontend-only dev sessions do not flood the proxy with failed requests.
if (getEnv('NODE_ENV') === 'development') {
  void (async () => {
    try {
      const response = await fetch('/__pra/tracking-status', { cache: 'no-store' })
      if (!response.ok) return
      const status = (await response.json()) as { available?: boolean }
      if (!status.available) return
    } catch {
      return
    }
    const { TrackerCore, PageViewPlugin } = await import('@platform/tracking')
    const tracker = new TrackerCore({
      appId: 'pro-react-admin',
      appVersion: 'local',
      endpoint: '/api/tracking/collect',
      batchInterval: 1000,
    })
    tracker.use(PageViewPlugin)
  })()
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
