import { fireEvent, render, screen, waitFor } from '@testing-library/react'

jest.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key: string) => key, i18n: { exists: () => true } }),
}))
jest.mock('antd', () => ({
  Alert: () => null,
  App: { useApp: () => ({ message: { success: jest.fn(), error: jest.fn() } }) },
  Button: ({ children, onClick }: any) => <button onClick={onClick}>{children}</button>,
  Tag: ({ children }: any) => <span>{children}</span>,
}))
jest.mock('lucide-react', () => ({ BookOpen: () => null, History: () => null, Search: () => null, Trash2: () => null }))
jest.mock('@pro-react-admin/business-ui', () => ({ BusinessPage: ({ children }: any) => <div>{children}</div> }))
jest.mock('@platform/config/env', () => ({ getEnv: jest.fn() }))
jest.mock('@pro-react-admin/auth/browser', () => ({
  getSessionIdentity: () => 'stable-identity',
  readEnterpriseSession: jest.fn(),
  subscribeSession: () => () => {},
}))
jest.mock('./connection', () => ({
  connectSearchService: jest.fn(),
  disconnectSearchService: jest.fn(async () => {}),
  SearchConnectionError: class SearchConnectionError extends Error {
    code = 'network'
  },
}))
jest.mock('./client', () => ({
  searchTavily: jest.fn(),
  TavilyClientError: class TavilyClientError extends Error {
    code = 'network'
  },
}))
jest.mock('./RequestPanel', () => ({
  __esModule: true,
  default: ({ publicDemo, onChange, onRun }: any) => (
    <div>
      <span>{publicDemo ? 'public-mode' : 'authenticated-mode'}</span>
      <button
        onClick={() => onChange({ query: 'React', search_depth: 'advanced', max_results: 20, include_images: true })}
      >
        prepare
      </button>
      <button onClick={onRun}>run</button>
    </div>
  ),
}))
jest.mock('./ResultsPanel', () => ({ __esModule: true, default: () => null }))

const { getEnv } = require('@platform/config/env') as { getEnv: jest.Mock }
const { readEnterpriseSession } = require('@pro-react-admin/auth/browser') as { readEnterpriseSession: jest.Mock }
const { searchTavily } = require('./client') as { searchTavily: jest.Mock }
const { connectSearchService } = require('./connection') as { connectSearchService: jest.Mock }
const { default: TavilyPlayground } = require('./TavilyPlayground') as typeof import('./TavilyPlayground')

const session = {
  token: 'a'.repeat(43),
  tenantId: 'acme',
  expiresAt: Date.now() + 60000,
  user: { id: 'one', name: 'One', email: 'one@example.test' },
}

beforeEach(() => {
  jest.clearAllMocks()
  readEnterpriseSession.mockReturnValue(null)
  getEnv.mockImplementation((key: string) =>
    key === 'NODE_ENV' ? 'production' : key === 'REACT_APP_PUBLIC_TAVILY_ORIGIN' ? 'https://search.example.test' : ''
  )
  searchTavily.mockResolvedValue({ query: 'React', answer: '', results: [], images: [] })
  connectSearchService.mockResolvedValue(session)
})

test('production guest uses a restricted search request without a demo login', async () => {
  render(<TavilyPlayground />)
  expect(screen.getByText('public-mode')).toBeInTheDocument()
  fireEvent.click(screen.getByText('prepare'))
  fireEvent.click(screen.getByText('run'))
  await waitFor(() => expect(searchTavily).toHaveBeenCalled())
  expect(connectSearchService).not.toHaveBeenCalled()
  expect(searchTavily).toHaveBeenCalledWith(
    expect.objectContaining({
      query: 'React',
      search_depth: 'basic',
      max_results: 5,
      include_images: false,
    }),
    expect.objectContaining({ publicOrigin: 'https://search.example.test' })
  )
})

test('an active enterprise session retains authenticated search parameters', async () => {
  readEnterpriseSession.mockReturnValue(session)
  render(<TavilyPlayground />)
  expect(screen.getByText('authenticated-mode')).toBeInTheDocument()
  fireEvent.click(screen.getByText('prepare'))
  fireEvent.click(screen.getByText('run'))
  await waitFor(() => expect(searchTavily).toHaveBeenCalled())
  expect(connectSearchService).not.toHaveBeenCalled()
  expect(searchTavily).toHaveBeenCalledWith(
    expect.objectContaining({ search_depth: 'advanced', max_results: 20, include_images: true }),
    expect.objectContaining({ session })
  )
})

test.each(['development', 'unconfigured'])('%s keeps the local demo connection workflow', async (mode) => {
  getEnv.mockImplementation((key: string) =>
    key === 'NODE_ENV' ? (mode === 'development' ? 'development' : 'production') : ''
  )
  render(<TavilyPlayground />)
  expect(screen.getByText('authenticated-mode')).toBeInTheDocument()
  fireEvent.click(screen.getByText('prepare'))
  fireEvent.click(screen.getByText('run'))
  await waitFor(() => expect(searchTavily).toHaveBeenCalled())
  expect(connectSearchService).toHaveBeenCalledTimes(1)
  expect(searchTavily).toHaveBeenCalledWith(
    expect.objectContaining({ search_depth: 'advanced' }),
    expect.objectContaining({ session })
  )
})
