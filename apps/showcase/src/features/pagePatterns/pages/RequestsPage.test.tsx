import { StrictMode } from 'react'
import { act, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'

const list = jest.fn()
const subscribe = jest.fn(() => () => undefined)
const provider = { list, subscribe, listRequests: list }
const t = (key: string) => key
const navigate = jest.fn()

jest.doMock('react-i18next', () => ({ useTranslation: () => ({ t, i18n: { resolvedLanguage: 'en' } }) }))
jest.doMock('react-router-dom', () => ({
  ...jest.requireActual('react-router-dom'),
  useNavigate: () => navigate,
}))
jest.doMock('../model/ExampleRequestsProvider', () => ({ useExampleRequests: () => provider }))
jest.doMock('@ant-design/icons', () => ({ PlusOutlined: () => null }))
jest.doMock('@pro-react-admin/business-ui', () => ({
  ResourceListPage: ({ dataSource }: { dataSource: { title: string }[] }) => (
    <div>
      {dataSource.map((row) => (
        <span key={row.title}>{row.title}</span>
      ))}
    </div>
  ),
}))

const RequestsPage = require('./RequestsPage').default as typeof import('./RequestsPage').default

beforeEach(() => list.mockReset())

test('StrictMode remount loads requests and displays the latest result', async () => {
  list.mockImplementation((_resource, _query, options) => {
    if (options?.signal?.aborted) return Promise.reject(new DOMException('Aborted', 'AbortError'))
    return Promise.resolve({ items: [{ id: 'REQ-1001', title: 'Loaded example request' }], total: 1 })
  })
  render(
    <StrictMode>
      <MemoryRouter>
        <RequestsPage />
      </MemoryRouter>
    </StrictMode>
  )
  expect(await screen.findByText('Loaded example request')).toBeVisible()
  expect(list.mock.calls.length).toBeGreaterThanOrEqual(1)
})

test('a real unmount aborts the request and ignores its eventual result', async () => {
  let resolve!: (value: { items: { id: string; title: string }[]; total: number }) => void
  let signal!: AbortSignal
  list.mockImplementation((_resource, _query, options) => {
    signal = options.signal
    return new Promise((done) => {
      resolve = done
    })
  })
  const view = render(
    <MemoryRouter>
      <RequestsPage />
    </MemoryRouter>
  )
  view.unmount()
  expect(signal.aborted).toBe(true)
  await act(async () => resolve({ items: [{ id: 'REQ-1001', title: 'Stale example request' }], total: 1 }))
  expect(screen.queryByText('Stale example request')).not.toBeInTheDocument()
})
