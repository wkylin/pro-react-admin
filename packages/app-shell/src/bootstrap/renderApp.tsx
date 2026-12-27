import { StrictMode, Suspense, useEffect, useState, type ReactNode } from 'react'
import ReactDOM from 'react-dom/client'
import { I18nextProvider } from 'react-i18next'
import { Analytics } from '@vercel/analytics/react'
import { SpeedInsights } from '@vercel/speed-insights/react'
import { App as AntdApp } from 'antd'
import ErrorBoundary from '@platform/errors/ErrorBoundary'
import GlobalBreakpointListener from './providers/GlobalBreakpointListener'
import { AppStoreProvider, createAppStore } from '@app/model'
import { getEnv, getEnvBool, getEnvNumber } from '@platform/config/env'
import SessionScope from './SessionScope'
import { AppRouterScope, createAppRouter } from './AppRouterScope'
import { disableBrowserAutocomplete } from './disableBrowserAutocomplete'
import {
  authService,
  getRequestIdentity,
  getSessionIdentity,
  handleAuthenticationFailure,
  readEnterpriseSession,
  readStoredToken,
  readCsrfToken,
  restoreEnterpriseSession,
  clearSession,
} from '@pro-react-admin/auth/browser'
import { showMessage } from '@platform/feedback/message'
import logger from '@platform/telemetry/logger'
import { configureRequestRuntime } from '@pro-react-admin/data/browser'
import i18n from '@pro-react-admin/i18n'

configureRequestRuntime({
  readStoredToken,
  readEnterpriseSession,
  readCsrfToken,
  getRequestIdentity,
  getSessionIdentity,
  handleAuthenticationFailure,
  showMessage,
  logger,
})

const isLocalhostRuntime = () => {
  try {
    const host = window.location.hostname
    return host === 'localhost' || host === '127.0.0.1' || host === '0.0.0.0'
  } catch {
    return false
  }
}

const isLikelyJavaScriptResponse = (contentType: string | null) => {
  if (!contentType) return false
  const ct = contentType.toLowerCase()
  if (ct.includes('text/html')) return false
  return ct.includes('javascript') || ct.includes('ecmascript')
}

const canUseVercelInsights = async () => {
  try {
    const res = await fetch('/_vercel/insights/script.js', {
      method: 'GET',
      cache: 'no-store',
    })
    if (!res.ok) return false
    return isLikelyJavaScriptResponse(res.headers.get('content-type'))
  } catch {
    return false
  }
}

const getSentryTraceSampleRate = () => {
  const value = getEnvNumber('SENTRY_TRACES_SAMPLE_RATE', 0.1)
  return Number.isFinite(value) && value >= 0 && value <= 1 ? value : 0.1
}

const isSentryDisabledByUser = () => {
  try {
    return localStorage.getItem('SENTRY_DISABLE') === '1'
  } catch {
    return false
  }
}

const VercelInsights = () => {
  const [enabled, setEnabled] = useState(false)

  useEffect(() => {
    if (getEnv('NODE_ENV') !== 'production') return
    let cancelled = false
    void (async () => {
      const ok = await canUseVercelInsights()
      if (!cancelled) setEnabled(ok)
    })()
    return () => {
      cancelled = true
    }
  }, [])

  if (!enabled) return null
  return (
    <>
      <Analytics />
      <SpeedInsights />
    </>
  )
}

export type RenderAppOptions = {
  element?: HTMLElement | null
  identifierPrefix?: string
  children: ReactNode
  projectId?: string
}

export async function renderApp(options: RenderAppOptions) {
  const {
    element = document.getElementById('root'),
    identifierPrefix = 'wui',
    projectId = 'default',
    children,
  } = options

  const sentryDsn = getEnv('SENTRY_DSN')
  const shouldEnableSentry =
    getEnv('NODE_ENV') === 'production' && !!sentryDsn && !isLocalhostRuntime() && !isSentryDisabledByUser()

  if (!element) {
    throw new Error('renderApp: #root element not found')
  }

  await authService.restoreDemoSession()
  if (!getEnvBool('REACT_APP_USE_MOCK', false)) {
    const restored = await restoreEnterpriseSession()
    if (!restored && readEnterpriseSession()) clearSession()
  } else if (readEnterpriseSession()) {
    try {
      await restoreEnterpriseSession()
    } catch {
      clearSession()
    }
  }

  let sentry: typeof import('@sentry/react') | undefined
  if (shouldEnableSentry) {
    const replayEnabled = getEnvBool('SENTRY_ENABLE_REPLAY')
    const collectDefaultPii = getEnvBool('SENTRY_SEND_DEFAULT_PII')
    try {
      sentry = await import('@sentry/react')
      sentry.init({
        dsn: sentryDsn,
        dataCollection: collectDefaultPii
          ? {}
          : {
              userInfo: false,
              cookies: false,
              httpHeaders: false,
              httpBodies: [],
              urlQueryParams: false,
              graphQL: { document: false, variables: false },
              genAI: { inputs: false, outputs: false },
              databaseQueryData: false,
              queues: false,
              stackFrameVariables: false,
            },
        integrations: [sentry.browserTracingIntegration(), ...(replayEnabled ? [sentry.replayIntegration()] : [])],
        tracesSampleRate: getSentryTraceSampleRate(),
        replaysSessionSampleRate: replayEnabled ? 0.1 : 0,
        replaysOnErrorSampleRate: replayEnabled ? 1.0 : 0,
      })
    } catch (error) {
      sentry = undefined
      console.warn('Observability initialization failed', error)
    }
  }

  const sentryErrorHandler = sentry?.reactErrorHandler()
  const root = ReactDOM.createRoot(element as HTMLDivElement, {
    onCaughtError: sentryErrorHandler ?? ((error) => console.warn('caught error', error)),
    onUncaughtError: sentryErrorHandler ?? ((error) => console.error('uncaught error', error)),
    onRecoverableError: sentryErrorHandler ?? ((error) => console.warn('recoverable error', error)),
    identifierPrefix,
  })
  const store = createAppStore(projectId)
  const router = createAppRouter()
  const stopBrowserAutocomplete = disableBrowserAutocomplete()

  root.render(
    <StrictMode>
      <AppRouterScope router={router}>
        <AppStoreProvider projectId={projectId} store={store}>
          <SessionScope>
            <AntdApp>
              <I18nextProvider i18n={i18n}>
                <GlobalBreakpointListener />
                <ErrorBoundary>
                  <Suspense fallback={<div>Loading...</div>}>
                    {children}
                    <VercelInsights />
                  </Suspense>
                </ErrorBoundary>
              </I18nextProvider>
            </AntdApp>
          </SessionScope>
        </AppStoreProvider>
      </AppRouterScope>
    </StrictMode>
  )
  return {
    root,
    store,
    unmount: () => {
      root.unmount()
      router.dispose()
      stopBrowserAutocomplete()
    },
  }
}
