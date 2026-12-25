import { fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'

jest.mock('@ant-design/icons', () => ({
  CopyOutlined: () => null,
}))
jest.mock('react-markdown', () => ({
  __esModule: true,
  default: ({ children }: { children: string }) => <div>{children}</div>,
}))
jest.mock('remark-gfm', () => ({ __esModule: true, default: () => {} }))
jest.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key: string) => key,
    i18n: { language: 'zh' },
  }),
}))
jest.mock('@platform/config/env', () => ({
  getEnv: (_key: string, fallback?: string) => fallback ?? 'admin',
}))
jest.mock('@pro-react-admin/auth/browser', () => ({
  useSessionIdentity: () => 'tenant:alpha|token:one',
}))
jest.mock('../api/assistant', () => ({
  AssistantClientError: class AssistantClientError extends Error {
    code = 'assistant_unavailable'
  },
  chatAssistant: jest.fn(async (_request, handlers) => {
    handlers.onCitation?.({ sectionId: 'quick-start', title: '十分钟上手' })
    handlers.onCommand?.('pnpm --filter @pro-react-admin/admin dev')
    handlers.onToken?.('**结论：** 先启动企业后台。')
    return {
      answer: '**结论：** 先启动企业后台。',
      citations: [{ sectionId: 'quick-start', title: '十分钟上手' }],
      commands: ['pnpm --filter @pro-react-admin/admin dev'],
    }
  }),
}))

const { chatAssistant } = require('../api/assistant') as typeof import('../api/assistant')
const { AssistantProvider } = require('../model/session') as typeof import('../model/session')
const { AssistantWorkspace } = require('./AssistantWorkspace') as typeof import('./AssistantWorkspace')

beforeEach(() => {
  window.matchMedia = jest.fn().mockReturnValue({
    matches: false,
    addEventListener: jest.fn(),
    removeEventListener: jest.fn(),
  })
  globalThis.ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  }
  Object.defineProperty(navigator, 'clipboard', {
    configurable: true,
    value: { writeText: jest.fn().mockResolvedValue(undefined) },
  })
  ;(chatAssistant as jest.Mock).mockClear()
})

function renderWorkspace() {
  return render(
    <MemoryRouter>
      <AssistantProvider>
        <AssistantWorkspace />
      </AssistantProvider>
    </MemoryRouter>
  )
}

test('example questions fill the composer without sending', async () => {
  const user = userEvent.setup()
  renderWorkspace()
  await user.click(screen.getByRole('button', { name: 'assistant.exampleStart' }))
  expect(screen.getByPlaceholderText('assistant.placeholder')).toHaveValue('assistant.exampleStart')
  expect(screen.getByRole('button', { name: 'assistant.send' })).toBeEnabled()
  expect(screen.getByLabelText('assistant.length')).toHaveTextContent(`${'assistant.exampleStart'.length}/1000`)
  expect(chatAssistant).not.toHaveBeenCalled()
})

test('sends with the shortcut and keeps citations and commands on the answer', async () => {
  const user = userEvent.setup()
  renderWorkspace()
  const composer = screen.getByPlaceholderText('assistant.placeholder')
  await user.type(composer, '如何启动企业后台')
  fireEvent.keyDown(composer, { key: 'Enter', ctrlKey: true })
  expect(await screen.findByText('如何启动企业后台')).toBeInTheDocument()
  expect(await screen.findByText('**结论：** 先启动企业后台。')).toBeInTheDocument()
  expect(screen.getByText('assistant.citations')).toBeInTheDocument()
  expect(screen.getByText('十分钟上手')).toBeInTheDocument()
  expect(screen.getByText('assistant.commands')).toBeInTheDocument()
  expect(screen.getByText('pnpm --filter @pro-react-admin/admin dev')).toBeInTheDocument()
  expect(screen.getByRole('log', { name: 'assistant.title' })).toBeInTheDocument()
  expect(chatAssistant).toHaveBeenCalledTimes(1)
})
