import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

let identity = 'tenant:alpha|token:one'

jest.mock('@pro-react-admin/auth/browser', () => ({
  useSessionIdentity: () => identity,
}))

jest.mock('../api/assistant', () => ({
  AssistantClientError: class AssistantClientError extends Error {
    code = 'assistant_unavailable'
  },
  chatAssistant: jest.fn(async (_request, handlers) => {
    handlers.onToken?.('ok')
    return { answer: 'ok', citations: [], commands: [] }
  }),
}))

const { chatAssistant } = require('../api/assistant') as typeof import('../api/assistant')
const { AssistantProvider, useAssistantSession } = require('./session') as typeof import('./session')

beforeEach(() => {
  identity = 'tenant:alpha|token:one'
})

function Probe() {
  const session = useAssistantSession()
  return (
    <div>
      <button
        type="button"
        onClick={() =>
          session.ask('如何启动企业后台', { projectId: 'admin', route: '/', authMode: 'enterprise', locale: 'zh' })
        }
      >
        ask
      </button>
      <button type="button" onClick={() => session.stop()}>
        stop
      </button>
      <output>{session.turns.map((turn) => turn.content).join('|')}</output>
    </div>
  )
}

test('clears the in-memory conversation after the session identity changes', async () => {
  const user = userEvent.setup()
  const view = render(
    <AssistantProvider>
      <Probe />
    </AssistantProvider>
  )
  await user.click(screen.getByText('ask'))
  expect(screen.getByRole('status')).toHaveTextContent('如何启动企业后台|ok')
  identity = 'tenant:beta|token:two'
  view.rerender(
    <AssistantProvider>
      <Probe />
    </AssistantProvider>
  )
  expect(screen.getByRole('status')).toHaveTextContent('')
})

test('stops an in-flight answer without keeping an empty assistant turn', async () => {
  const mocked = chatAssistant as jest.Mock
  mocked.mockImplementationOnce(
    (_request, _handlers, signal: AbortSignal) =>
      new Promise((_resolve, reject) => {
        signal.addEventListener('abort', () => {
          const error = new Error('aborted')
          error.name = 'AbortError'
          reject(error)
        })
      })
  )
  const user = userEvent.setup()
  render(
    <AssistantProvider>
      <Probe />
    </AssistantProvider>
  )
  await user.click(screen.getByText('ask'))
  expect(screen.getByRole('status')).toHaveTextContent('如何启动企业后台|')
  await user.click(screen.getByText('stop'))
  expect(screen.getByRole('status')).toHaveTextContent('如何启动企业后台')
  expect(screen.getByRole('status')).not.toHaveTextContent('|')
})
