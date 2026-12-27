import { render, screen } from '@testing-library/react'
import { MemoryRouter, useRoutes } from 'react-router-dom'
import type { RouteObject } from 'react-router-dom'

jest.doMock('@pro-react-admin/i18n', () => ({ LanguageSwitcher: () => <button>Language</button> }))
jest.doMock('@platform/auth/components/EnterpriseSignIn', () => () => <div>Sign in page</div>)
jest.doMock('../workflow/QualityApp', () => () => <div>Quality page</div>)
jest.doMock('../pages/NotFound', () => () => <div>Not found</div>)

const routes = require('./index').default as RouteObject[]
function StandaloneApp() {
  return useRoutes(routes)
}

test.each([
  ['/signin', 'Sign in page'],
  ['/projectB/tasks', 'Quality page'],
])('standalone route %s exposes the language control', (path, page) => {
  render(
    <MemoryRouter initialEntries={[path]}>
      <StandaloneApp />
    </MemoryRouter>
  )
  expect(screen.getByText(page)).toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'Language' })).toBeInTheDocument()
})
