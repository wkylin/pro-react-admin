import { readFileSync } from 'node:fs'
import path from 'node:path'
import { render, screen } from '@testing-library/react'
import { MemoryRouter, useRoutes } from 'react-router-dom'
import type { RouteObject } from 'react-router-dom'

jest.doMock('@stateless/NoMatch', () => () => <div>not found</div>)
jest.doMock('@ant-design/icons', () => ({}))
jest.doMock('@pro-react-admin/app-shell', () => ({
  RemoteScope: ({ children }: { children: unknown }) => children,
}))

const routes = require('./index').default as RouteObject[]

function StandaloneApp() {
  return useRoutes(routes)
}

test('standalone project-a renders its Remote page instead of showcase routing', async () => {
  const source = readFileSync(path.join(__dirname, 'index.tsx'), 'utf8')
  expect(source).not.toContain('@app/routing')

  render(
    <MemoryRouter initialEntries={['/']}>
      <StandaloneApp />
    </MemoryRouter>
  )

  expect(await screen.findByText('ProjectA (Remote)')).toBeInTheDocument()
  expect(screen.queryByText('从界面到权限，一套工程跑通。')).not.toBeInTheDocument()
})
