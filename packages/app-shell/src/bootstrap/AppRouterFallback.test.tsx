import { StrictMode, type PropsWithChildren } from 'react'
import { render, screen } from '@testing-library/react'

const created: Array<{ dispose: jest.Mock }> = []
jest.doMock('react-router-dom', () => ({
  createHashRouter: () => {
    const router = { dispose: jest.fn() }
    created.push(router)
    return router
  },
  RouterProvider: () => <div>Application routes</div>,
}))
jest.doMock('../routing/RootLayout', () => () => null)
jest.doMock('../routing/RouterErrorElement', () => () => null)
jest.doMock('../runtime', () => ({ getAppShellRouter: () => [] }))
jest.doMock('antd', () => ({
  ConfigProvider: ({ children }: PropsWithChildren) => children,
  App: ({ children }: PropsWithChildren) => children,
}))
jest.doMock('@ant-design/cssinjs', () => ({ StyleProvider: ({ children }: PropsWithChildren) => children }))
jest.doMock('@theme/hooks', () => ({
  useProThemeContext: () => ({
    themeSettings: { colorPrimary: '#1677ff', compactAlgorithm: false },
    resolvedTheme: 'light',
  }),
}))
jest.doMock('@theme/createTheme', () => ({ createAdminTheme: () => ({}) }))
jest.doMock('react-i18next', () => ({ useTranslation: () => ({ i18n: { resolvedLanguage: 'en' } }) }))
jest.doMock('../theme/ThemeFeedback', () => () => null)
jest.doMock('../hooks/useRemoveGlobalLoader', () => ({ useRemoveGlobalLoader: () => undefined }))
jest.doMock('@platform/pwa/ServiceWorkerUpdatePrompt', () => () => null)

const { AppRouterScope, AppRouterView } = require('./AppRouterScope') as typeof import('./AppRouterScope')
const ProThemeIndex = require('../ProThemeIndex').default as typeof import('../ProThemeIndex').default

beforeEach(() => {
  created.length = 0
})

test('direct mounts create and dispose routers through StrictMode effect replay', () => {
  const view = render(
    <StrictMode>
      <ProThemeIndex />
    </StrictMode>
  )
  expect(screen.getByText('Application routes')).toBeInTheDocument()
  expect(created).toHaveLength(2)
  expect(created[0].dispose).toHaveBeenCalledTimes(1)
  expect(created[1].dispose).not.toHaveBeenCalled()
  view.unmount()
  expect(created[1].dispose).toHaveBeenCalledTimes(1)
})

test('an externally supplied router remains owned by its application root', () => {
  const router = { dispose: jest.fn() } as unknown as import('./AppRouterScope').AppRouter
  const view = render(
    <AppRouterScope router={router}>
      <AppRouterView />
    </AppRouterScope>
  )
  expect(screen.getByText('Application routes')).toBeInTheDocument()
  expect(created).toHaveLength(0)
  view.unmount()
  expect(router.dispose).not.toHaveBeenCalled()
})
