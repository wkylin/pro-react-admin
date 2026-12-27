import type { PropsWithChildren, ReactNode } from 'react'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter, Route, Routes, useRoutes } from 'react-router-dom'
import type { RouteObject } from 'react-router-dom'

const mockRequirement = {
  id: 'req-1',
  title: 'Improve sign-in',
  description: 'Test description',
  priority: 'high',
  status: 'draft',
  updatedAt: '2027-01-01T00:00:00.000Z',
}
let mockMode: 'demo' | 'enterprise' = 'demo'
let mockSession: object | null = null
const mockGetRequirement = jest.fn(async () => mockRequirement)
const mockListRequirements = jest.fn(async () => [mockRequirement])
const mockSetRequirementStatus = jest.fn(async () => ({ ...mockRequirement, status: 'ready' }))
const mockEmit = jest.fn()
const mockPatch = jest.fn()

jest.doMock('react-i18next', () => ({
  useTranslation: () => ({ t: (_key: string, options: { defaultValue: string }) => options.defaultValue }),
}))
jest.doMock('@pro-react-admin/app-shell', () => ({ RemoteScope: ({ children }: PropsWithChildren) => <>{children}</> }))
jest.doMock('@pro-react-admin/auth/browser', () => ({
  ...jest.requireActual('@pro-react-admin/auth/browser'),
  readEnterpriseSession: () => mockSession,
  useSessionIdentity: () => 'test-identity',
}))
jest.doMock('@platform/auth/components/EnterpriseSignIn', () => () => <div>Sign in page</div>)
jest.doMock('@pro-react-admin/i18n', () => ({ LanguageSwitcher: () => <button>Language</button> }))
jest.doMock('@stateless/NoMatch', () => () => <div>not found</div>)
jest.doMock('@pro-react-admin/business-ui', () => ({
  BusinessPage: ({
    title,
    eyebrow,
    actions,
    children,
  }: {
    title: string
    eyebrow: ReactNode
    actions: ReactNode
    children: ReactNode
  }) => (
    <section>
      {eyebrow}
      <h1>{title}</h1>
      {actions}
      {children}
    </section>
  ),
}))
jest.doMock('@platform/mfe/bridge', () => ({
  emitMfeEvent: (...args: unknown[]) => mockEmit(...args),
  patchMfeSharedState: (...args: unknown[]) => mockPatch(...args),
}))
jest.doMock('@platform/mfe/workflow-client', () => ({
  workflow: {
    get mode() {
      return mockMode
    },
    listRequirements: (...args: unknown[]) => mockListRequirements(...(args as [])),
    getRequirement: (...args: unknown[]) => mockGetRequirement(...(args as [])),
    setRequirementStatus: (...args: unknown[]) => mockSetRequirementStatus(...(args as [])),
    subscribe: () => () => {},
  },
}))

const routes = require('./index').default as RouteObject[]
const ProjectARemoteApp = require('../mfe/App').default
function StandaloneApp() {
  return useRoutes(routes)
}

beforeAll(() => {
  Object.defineProperty(globalThis, 'ResizeObserver', {
    configurable: true,
    value: class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  })
  Object.defineProperty(window, 'matchMedia', {
    configurable: true,
    value: (media: string) => ({
      media,
      matches: false,
      addListener: () => undefined,
      removeListener: () => undefined,
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
      dispatchEvent: () => false,
    }),
  })
  const originalGetComputedStyle = window.getComputedStyle.bind(window)
  jest.spyOn(window, 'getComputedStyle').mockImplementation((element) => originalGetComputedStyle(element))
})

afterAll(() => jest.restoreAllMocks())

beforeEach(() => {
  jest.clearAllMocks()
  mockMode = 'demo'
  mockSession = null
  mockGetRequirement.mockResolvedValue(mockRequirement)
  mockSetRequirementStatus.mockResolvedValue({ ...mockRequirement, status: 'ready' })
})

test('standalone deep link submits a draft without asking an absent Shell to navigate', async () => {
  render(
    <MemoryRouter initialEntries={['/projectA/requirements/req-1']}>
      <StandaloneApp />
    </MemoryRouter>
  )
  expect(await screen.findByRole('heading', { name: 'Improve sign-in' })).toBeInTheDocument()
  fireEvent.click(screen.getByRole('button', { name: '提交测试' }))
  await waitFor(() => expect(mockSetRequirementStatus).toHaveBeenCalledWith('req-1', 'ready'))
  expect(await screen.findByText(/独立运行时请通过 Shell/)).toBeInTheDocument()
  expect(mockEmit).not.toHaveBeenCalled()
  expect(mockPatch).not.toHaveBeenCalled()
})

test('embedded submit persists draft first and emits a bounded ID and Shell navigation', async () => {
  render(
    <MemoryRouter initialEntries={['/projectA/requirements/req-1']}>
      <Routes>
        <Route path="/projectA/*" element={<ProjectARemoteApp />} />
      </Routes>
    </MemoryRouter>
  )
  expect(await screen.findByRole('heading', { name: 'Improve sign-in' })).toBeInTheDocument()
  expect(screen.queryByRole('link', { name: '返回门户' })).not.toBeInTheDocument()
  expect(screen.queryByRole('button', { name: 'Language' })).not.toBeInTheDocument()
  expect(screen.getByRole('link', { name: '需求列表' })).toHaveAttribute('href', '/projectA/requirements')
  expect(screen.getByRole('link', { name: '新建需求' })).toHaveAttribute('href', '/projectA/requirements/new')
  fireEvent.click(screen.getByRole('button', { name: '提交测试' }))
  await waitFor(() =>
    expect(mockEmit).toHaveBeenCalledWith('mfe:navigate', {
      to: '/projectB/tasks/new?requirementId=req-1',
      from: 'projectA',
    })
  )
  expect(mockSetRequirementStatus).toHaveBeenCalledWith('req-1', 'ready')
  expect(mockPatch).toHaveBeenCalledWith(
    {
      workflowEvent: expect.objectContaining({
        version: 1,
        type: 'requirement.submitted',
        from: 'projectA',
        requirementId: 'req-1',
      }),
    },
    'projectA'
  )
})

test('a rejected draft submission never sends events or navigates', async () => {
  mockSetRequirementStatus.mockRejectedValueOnce(new Error('forbidden'))
  render(
    <MemoryRouter initialEntries={['/projectA/requirements/req-1']}>
      <Routes>
        <Route path="/projectA/*" element={<ProjectARemoteApp />} />
      </Routes>
    </MemoryRouter>
  )
  await screen.findByRole('heading', { name: 'Improve sign-in' })
  fireEvent.click(screen.getByRole('button', { name: '提交测试' }))
  expect(await screen.findByText('提交失败，请检查权限后重试。')).toBeInTheDocument()
  expect(mockEmit).not.toHaveBeenCalled()
  expect(mockPatch).not.toHaveBeenCalled()
})

test('enterprise mode without a session does not query requirements', () => {
  mockMode = 'enterprise'
  render(
    <MemoryRouter initialEntries={['/projectA/requirements/req-1']}>
      <StandaloneApp />
    </MemoryRouter>
  )
  expect(screen.getByRole('link', { name: '前往登录' })).toHaveAttribute('href', '/signin')
  expect(mockGetRequirement).not.toHaveBeenCalled()
  expect(mockListRequirements).not.toHaveBeenCalled()
})

test('standalone root opens the project-owned requirements route', async () => {
  render(
    <MemoryRouter initialEntries={['/']}>
      <StandaloneApp />
    </MemoryRouter>
  )
  expect(await screen.findByRole('heading', { name: '研发需求中心' })).toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'Language' })).toBeInTheDocument()
  expect(screen.queryByRole('link', { name: '返回门户' })).not.toBeInTheDocument()
  expect(screen.getByRole('link', { name: '需求列表' })).toHaveAttribute('href', '/projectA/requirements')
  expect(mockListRequirements).toHaveBeenCalled()
})

test('standalone sign-in exposes the language control', () => {
  render(
    <MemoryRouter initialEntries={['/signin']}>
      <StandaloneApp />
    </MemoryRouter>
  )
  expect(screen.getByText('Sign in page')).toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'Language' })).toBeInTheDocument()
})
