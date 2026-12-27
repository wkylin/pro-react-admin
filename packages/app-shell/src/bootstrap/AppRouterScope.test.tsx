import { StrictMode } from 'react'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { createMemoryRouter, Link, RouterProvider, useNavigate } from 'react-router-dom'
import { clearSession, saveEnterpriseSession } from '@pro-react-admin/auth/browser'
import { AppRouterScope, useAppRouter } from './AppRouterScope'
import SessionScope from './SessionScope'

function App() {
  return <RouterProvider router={useAppRouter()} />
}

function SignIn() {
  const navigate = useNavigate()
  return (
    <button
      onClick={async () => {
        saveEnterpriseSession({
          tenantId: 'test',
          expiresAt: Date.now() + 60_000,
          user: { id: '1', name: 'Test', email: 'test@example.com' },
        })
        await Promise.resolve()
        void navigate('/projectA/requirements/1')
      }}
    >
      Sign in
    </button>
  )
}

test('preserves the router across session changes and subsequent remote navigation', async () => {
  // jsdom omits Request; these routes issue only client-side GET navigations.
  const previousRequest = globalThis.Request
  globalThis.Request = class {
    readonly url: string
    readonly method = 'GET'
    readonly signal: AbortSignal | null
    constructor(url: string, init?: RequestInit) {
      this.url = url
      this.signal = init?.signal ?? null
    }
  } as typeof Request
  clearSession()
  const router = createMemoryRouter(
    [
      { path: '/signin', element: <SignIn /> },
      { path: '/projectA/requirements/1', element: <Link to="/projectB/tasks/new">Open tests</Link> },
      { path: '/projectB/tasks/new', element: <div>Test task</div> },
    ],
    { initialEntries: ['/signin'] }
  )
  const view = render(
    <StrictMode>
      <AppRouterScope router={router}>
        <SessionScope>
          <App />
        </SessionScope>
      </AppRouterScope>
    </StrictMode>
  )

  try {
    fireEvent.click(screen.getByRole('button', { name: 'Sign in' }))
    await waitFor(() => expect(screen.getByRole('link', { name: 'Open tests' })).toBeInTheDocument())
    fireEvent.click(screen.getByRole('link', { name: 'Open tests' }))
    await waitFor(() => expect(screen.getByText('Test task')).toBeInTheDocument())
    expect(router.state.location.pathname).toBe('/projectB/tasks/new')
  } finally {
    view.unmount()
    router.dispose()
    clearSession()
    globalThis.Request = previousRequest
  }
})
