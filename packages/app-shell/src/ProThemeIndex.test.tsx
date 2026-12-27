import type { PropsWithChildren } from 'react'
import { render } from '@testing-library/react'
import type { ThemeConfig } from 'antd'

const capturedThemes: ThemeConfig[] = []
const current = {
  themeSettings: { colorPrimary: '#1677ff', compactAlgorithm: false },
  resolvedTheme: 'light' as 'light' | 'dark',
}

jest.doMock('antd', () => {
  const actual = jest.requireActual<typeof import('antd')>('antd')
  return {
    ...actual,
    ConfigProvider: ({ theme, children }: PropsWithChildren<{ theme: ThemeConfig }>) => {
      capturedThemes.push(theme)
      return children
    },
    App: ({ children }: PropsWithChildren) => children,
  }
})
jest.doMock('@ant-design/cssinjs', () => ({
  ...jest.requireActual<typeof import('@ant-design/cssinjs')>('@ant-design/cssinjs'),
  StyleProvider: ({ children }: PropsWithChildren) => children,
}))
jest.doMock('@theme/hooks', () => ({ useProThemeContext: () => current }))
jest.doMock('react-i18next', () => ({ useTranslation: () => ({ i18n: { resolvedLanguage: 'en' } }) }))
jest.doMock('react-router-dom', () => ({ createHashRouter: () => ({}), RouterProvider: () => null }))
jest.doMock('./bootstrap/AppRouterScope', () => ({ AppRouterView: () => null }))
jest.doMock('@pro-react-admin/app-shell/routing/RootLayout', () => () => null)
jest.doMock('@pro-react-admin/app-shell/routing/RouterErrorElement', () => () => null)
jest.doMock('./runtime', () => ({ getAppShellRouter: () => [] }))
jest.doMock('./theme/ThemeFeedback', () => () => null)
jest.doMock('./hooks/useRemoveGlobalLoader', () => ({ useRemoveGlobalLoader: () => undefined }))
jest.doMock('@platform/pwa/ServiceWorkerUpdatePrompt', () => () => null)

const ProThemeIndex = require('./ProThemeIndex').default as typeof import('./ProThemeIndex').default

test('reuses the appearance when switching back and refreshes both themes when settings change', () => {
  const rendered = render(<ProThemeIndex />)
  const firstLight = capturedThemes.at(-1)!
  current.resolvedTheme = 'dark'
  rendered.rerender(<ProThemeIndex />)
  const firstDark = capturedThemes.at(-1)!
  current.resolvedTheme = 'light'
  rendered.rerender(<ProThemeIndex />)
  expect(capturedThemes.at(-1)).toBe(firstLight)
  current.resolvedTheme = 'dark'
  rendered.rerender(<ProThemeIndex />)
  expect(capturedThemes.at(-1)).toBe(firstDark)

  current.themeSettings = { colorPrimary: '#16a34a', compactAlgorithm: false }
  rendered.rerender(<ProThemeIndex />)
  const updatedDark = capturedThemes.at(-1)!
  expect(updatedDark).not.toBe(firstDark)
  current.resolvedTheme = 'light'
  rendered.rerender(<ProThemeIndex />)
  const updatedLight = capturedThemes.at(-1)!
  expect(updatedLight).not.toBe(firstLight)
  expect(updatedLight.token?.colorPrimary).not.toBe(firstLight.token?.colorPrimary)
  current.resolvedTheme = 'dark'
  rendered.rerender(<ProThemeIndex />)
  expect(capturedThemes.at(-1)).toBe(updatedDark)

  current.themeSettings = { colorPrimary: '#16a34a', compactAlgorithm: true }
  rendered.rerender(<ProThemeIndex />)
  expect(capturedThemes.at(-1)).not.toBe(updatedDark)
  expect(capturedThemes.at(-1)?.token?.controlHeight).toBe(32)
  current.resolvedTheme = 'light'
  rendered.rerender(<ProThemeIndex />)
  expect(capturedThemes.at(-1)).not.toBe(updatedLight)
  expect(capturedThemes.at(-1)?.token?.controlHeight).toBe(32)
})
