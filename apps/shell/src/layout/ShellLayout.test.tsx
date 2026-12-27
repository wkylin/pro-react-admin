import type { PropsWithChildren } from 'react'
import { fireEvent, render, screen, within } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'

const mockUpdateSettings = jest.fn()
jest.doMock('@ant-design/icons', () => ({
  ApartmentOutlined: () => null,
  AppstoreOutlined: () => null,
  BulbOutlined: () => null,
  CloudOutlined: () => null,
  DeploymentUnitOutlined: () => null,
  HomeOutlined: () => null,
  MessageOutlined: () => null,
}))
jest.doMock('antd', () => ({
  Button: ({ children, icon, size: _size, ...props }: PropsWithChildren<{ icon?: React.ReactNode; size?: string }>) => (
    <button {...props}>
      {icon}
      {children}
    </button>
  ),
  Tooltip: ({ children }: PropsWithChildren) => children,
}))
jest.doMock('react-i18next', () => ({ useTranslation: () => ({ t: (key: string) => key }) }))
jest.doMock('@pro-react-admin/i18n', () => ({ LanguageSwitcher: () => <button>language</button> }))
jest.doMock('@pro-react-admin/auth/browser', () => ({
  useSessionIdentity: () => 'anonymous',
  readEnterpriseSession: () => null,
}))
jest.doMock('@platform/config/env', () => ({ getEnvBool: () => true }))
jest.doMock('@theme/hooks', () => ({
  useProThemeContext: () => ({ resolvedTheme: 'light', updateSettings: mockUpdateSettings }),
}))
jest.doMock('../model/ShellState', () => ({
  ShellStateProvider: ({ children }: PropsWithChildren) => children,
}))

const ShellAuthRouter = require('../routers/authRouter').default as typeof import('../routers/authRouter').default

function App({ initial }: { initial: string }) {
  return (
    <MemoryRouter initialEntries={[initial]}>
      <ShellAuthRouter>
        <Routes>
          <Route path="/portal" element={<div>portal content</div>} />
          <Route path="/projectA/*" element={<div>requirement content</div>} />
          <Route path="/projectB/*" element={<div>quality content</div>} />
          <Route path="/signin" element={<div>sign in content</div>} />
        </Routes>
      </ShellAuthRouter>
    </MemoryRouter>
  )
}

test('keeps shell navigation and controls visible while switching nested remote routes', () => {
  render(<App initial="/projectA/requirements/123" />)
  const shellNav = screen.getByRole('navigation', { name: 'mfeShell.localPages' })
  const appsNav = screen.getByRole('navigation', { name: 'mfeShell.apps' })
  expect(within(shellNav).getByRole('link', { name: 'mfeShell.portal' })).toBeVisible()
  expect(within(appsNav).getByRole('link', { name: 'mfeShell.projectA' })).toHaveAttribute('aria-current', 'page')
  expect(screen.getByText('requirement content')).toBeVisible()
  fireEvent.click(within(appsNav).getByRole('link', { name: 'mfeShell.projectB' }))
  expect(screen.getByText('quality content')).toBeVisible()
  expect(within(appsNav).getByRole('link', { name: 'mfeShell.projectB' })).toHaveAttribute('aria-current', 'page')
  expect(screen.getByRole('button', { name: 'language' })).toBeVisible()
  fireEvent.click(screen.getByRole('button', { name: 'header.themeDark' }))
  expect(mockUpdateSettings).toHaveBeenCalledWith({ themeMode: 'dark' })
})

test('sign-in stays full-page and retains its language control', () => {
  render(<App initial="/signin" />)
  expect(screen.getByText('sign in content')).toBeVisible()
  expect(screen.queryByRole('navigation', { name: 'mfeShell.apps' })).not.toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'language' })).toBeVisible()
})
