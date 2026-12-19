import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { App } from 'antd'

jest.doMock('@pro-react-admin/auth/browser', () => ({
  ...jest.requireActual('@pro-react-admin/auth/browser'),
  isDemoPermissionMode: () => false,
  loginEnterprise: jest.fn(),
  authService: { setEnterpriseAuthenticated: jest.fn(), isAuthenticated: () => false },
}))
jest.doMock('@platform/auth/mocks/permission', () => ({
  mockGetUserPermissions: async () => {
    throw new Error('Demo permissions are unavailable in this build')
  },
  mockGetRoles: async () => {
    throw new Error('Demo roles are unavailable in this build')
  },
}))
jest.doMock('react-i18next', () => ({ useTranslation: () => ({ t: (key: string) => key }) }))
jest.doMock('@ant-design/icons', () => ({
  UserOutlined: () => null,
  LockOutlined: () => null,
  GithubOutlined: () => null,
}))
jest.doMock('@wui/AnimatedIcon', () => ({
  __esModule: true,
  default: ({ children }: { children: React.ReactNode }) => children,
}))
jest.doMock('@wui/SliderCaptcha', () => ({
  __esModule: true,
  default: () => null,
}))

const { default: SignIn } = require('./index') as typeof import('./index')

const originalMessageChannel = globalThis.MessageChannel
const originalMatchMedia = window.matchMedia

beforeAll(() => {
  if (!originalMessageChannel) {
    class TestMessageChannel {
      port1 = { onmessage: null as (() => void) | null }
      port2 = { postMessage: () => setTimeout(() => this.port1.onmessage?.(), 0) }
    }
    Object.defineProperty(globalThis, 'MessageChannel', { configurable: true, value: TestMessageChannel })
  }
  if (!originalMatchMedia) {
    Object.defineProperty(window, 'matchMedia', {
      configurable: true,
      value: (query: string) => ({
        matches: false,
        media: query,
        addListener() {},
        removeListener() {},
        addEventListener() {},
        removeEventListener() {},
      }),
    })
  }
})

afterAll(() => {
  if (!originalMessageChannel) delete (globalThis as { MessageChannel?: typeof MessageChannel }).MessageChannel
  if (!originalMatchMedia) delete (window as { matchMedia?: typeof window.matchMedia }).matchMedia
})

test('enterprise builds render tenant sign-in without demo account exports', () => {
  render(
    <MemoryRouter>
      <App>
        <SignIn />
      </App>
    </MemoryRouter>
  )

  expect(screen.getByRole('heading', { name: 'identity.title' })).toBeInTheDocument()
  expect(screen.getByLabelText('identity.tenant')).toBeInTheDocument()
  expect(screen.queryByRole('button', { name: /超级管理员/ })).not.toBeInTheDocument()
})
