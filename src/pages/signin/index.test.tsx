import { webcrypto } from 'node:crypto'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { App } from 'antd'

// Demo password verification runs real PBKDF2-SHA256 at 600k iterations, ~4.5s per sign-in flow.
// Jest's 5s default leaves no headroom under full-suite load or coverage instrumentation.
jest.setTimeout(20_000)

const redirectTo = jest.fn()
const setTestAccountAuthenticated = jest.fn().mockResolvedValue(undefined)
const getAccessibleRoutes = jest.fn().mockResolvedValue(['/'])

jest.doMock('@app/model', () => ({
  useApplicationScope: () => ({ projectId: 'default' }),
  selectIsMobile: () => false,
  useAppStore: () => false,
}))
jest.doMock('@platform/navigation/useSafeNavigate', () => ({ __esModule: true, default: () => ({ redirectTo }) }))
jest.doMock('@platform/auth/hooks/useAuth', () => ({ useAuth: () => ({ isAuthenticated: false }) }))
jest.doMock('@platform/auth/api/permission', () => ({ isDemoPermissionMode: () => true }))
jest.doMock('@platform/auth/services/authService', () => ({
  authService: { setTestAccountAuthenticated, isAuthenticated: () => false },
}))
jest.doMock('@platform/auth/services/permissionService', () => ({ permissionService: { getAccessibleRoutes } }))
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
  default: ({ onSuccess }: { onSuccess: () => void }) => <button onClick={onSuccess}>Complete captcha</button>,
}))

const { default: SignIn } = require('./index') as typeof import('./index')
const originalCrypto = Object.getOwnPropertyDescriptor(globalThis, 'crypto')!
const originalFetch = globalThis.fetch
const originalMatchMedia = window.matchMedia
const originalMessageChannel = globalThis.MessageChannel
const originalResizeObserver = globalThis.ResizeObserver

beforeAll(() => {
  if (!originalResizeObserver) {
    Object.defineProperty(globalThis, 'ResizeObserver', {
      configurable: true,
      value: class {
        observe() {}
        unobserve() {}
        disconnect() {}
      },
    })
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
  if (!originalMessageChannel) {
    class TestMessageChannel {
      port1 = { onmessage: null as (() => void) | null }
      port2 = { postMessage: () => setTimeout(() => this.port1.onmessage?.(), 0) }
    }
    Object.defineProperty(globalThis, 'MessageChannel', { configurable: true, value: TestMessageChannel })
  }
})

beforeEach(() => {
  jest.clearAllMocks()
  localStorage.clear()
  globalThis.fetch = jest.fn().mockResolvedValue({ ok: false })
  Object.defineProperty(globalThis, 'crypto', { configurable: true, value: webcrypto })
})

afterAll(() => {
  Object.defineProperty(globalThis, 'crypto', originalCrypto)
  globalThis.fetch = originalFetch
  if (!originalMatchMedia) delete (window as { matchMedia?: typeof window.matchMedia }).matchMedia
  if (!originalMessageChannel) delete (globalThis as { MessageChannel?: typeof MessageChannel }).MessageChannel
  if (!originalResizeObserver) delete (globalThis as { ResizeObserver?: typeof ResizeObserver }).ResizeObserver
  localStorage.clear()
})

function renderSignIn() {
  return render(
    <MemoryRouter>
      <App>
        <SignIn />
      </App>
    </MemoryRouter>
  )
}

async function fillAccount() {
  const account = screen.getByRole('button', { name: /超级管理员/ })
  await waitFor(() => expect(account).toBeEnabled(), { timeout: 5000 })
  fireEvent.click(account)
}

async function submitWithCaptcha() {
  fireEvent.click(screen.getByRole('button', { name: /^登\s*录$/ }))
  fireEvent.click(await screen.findByRole('button', { name: 'Complete captcha' }))
}

test('waits for hashed credentials before autofill and authenticates the displayed demo password', async () => {
  localStorage.setItem('test_account_passwords', JSON.stringify({ 'admin@test.com': 'old-secret' }))
  renderSignIn()
  expect(screen.getByRole('button', { name: /超级管理员/ })).toBeDisabled()
  expect(screen.getByRole('button', { name: /^登\s*录$/ })).toBeDisabled()

  await fillAccount()
  const password = (screen.getByPlaceholderText('密码') as HTMLInputElement).value
  expect(password).toHaveLength(20)
  expect(screen.getByRole('button', { name: /超级管理员/ })).toHaveTextContent(password)
  expect(localStorage.getItem('test_account_passwords')).toBeNull()
  expect(localStorage.getItem('test_account_password_hashes')).not.toContain(password)

  await submitWithCaptcha()
  await waitFor(() => expect(setTestAccountAuthenticated).toHaveBeenCalledWith('admin@test.com'))
  expect(redirectTo).toHaveBeenCalledWith('/')
})

test('rejects an incorrect password before creating a demo session', async () => {
  renderSignIn()
  await fillAccount()
  fireEvent.focus(screen.getByPlaceholderText('密码'))
  fireEvent.change(screen.getByPlaceholderText('密码'), { target: { value: 'incorrect-password' } })

  await submitWithCaptcha()
  await screen.findByText('密码错误')
  expect(setTestAccountAuthenticated).not.toHaveBeenCalled()
  expect(localStorage.getItem('token')).toBeNull()
  expect(redirectTo).not.toHaveBeenCalled()
})

test('shows an actionable error and disables password login when Web Crypto is unavailable', async () => {
  Object.defineProperty(globalThis, 'crypto', { configurable: true, value: undefined })
  renderSignIn()

  expect(await screen.findByRole('alert')).toHaveTextContent(/HTTPS|localhost/)
  expect(screen.getByRole('button', { name: /超级管理员/ })).toBeDisabled()
  expect(screen.getByRole('button', { name: /^登\s*录$/ })).toBeDisabled()
  expect(setTestAccountAuthenticated).not.toHaveBeenCalled()
})

test('a crypto verification failure keeps the visitor on the sign-in page', async () => {
  renderSignIn()
  await fillAccount()
  Object.defineProperty(globalThis, 'crypto', { configurable: true, value: undefined })

  await submitWithCaptcha()
  await screen.findByText(/登录失败.*HTTPS|登录失败.*localhost/)
  expect(setTestAccountAuthenticated).not.toHaveBeenCalled()
  expect(redirectTo).not.toHaveBeenCalled()
})
