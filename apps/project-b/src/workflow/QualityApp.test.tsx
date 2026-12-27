import { fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'

Object.defineProperty(window, 'matchMedia', {
  writable: true,
  value: (query: string) => ({
    matches: false,
    media: query,
    onchange: null,
    addListener: () => undefined,
    removeListener: () => undefined,
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
    dispatchEvent: () => false,
  }),
})
Object.defineProperty(globalThis, 'MessageChannel', {
  configurable: true,
  value: class {
    port1: { onmessage: (() => void) | null } = { onmessage: null }
    port2 = { postMessage: () => setTimeout(() => this.port1.onmessage?.(), 0) }
  },
})
Object.defineProperty(globalThis, 'ResizeObserver', {
  configurable: true,
  value: class {
    observe() {}
    unobserve() {}
    disconnect() {}
  },
})

jest.doMock('react-i18next', () => ({ useTranslation: () => ({ t: (key: string) => key }) }))
jest.doMock('@ant-design/icons', () => ({ PlusOutlined: () => null }))
jest.doMock('@pro-react-admin/auth/browser', () => ({
  useSessionIdentity: () => 'demo',
  readEnterpriseSession: () => null,
}))
const recentRequirement = {
  id: 'req-1',
  title: 'Login',
  description: '',
  priority: 'high',
  status: 'ready',
  updatedAt: '',
}
const olderRequirement = {
  id: 'req-old',
  title: 'Archived requirement',
  description: '',
  priority: 'low',
  status: 'ready',
  updatedAt: '',
}
const recentTask = {
  id: 'task-1',
  requirementId: 'req-1',
  title: 'Verify login',
  status: 'pending',
  notes: '',
  updatedAt: '',
}
const olderTask = {
  id: 'task-old',
  requirementId: 'req-old',
  title: 'Archived task',
  status: 'pending',
  notes: '',
  updatedAt: '',
}
const getRequirement = jest.fn(async (id: string) =>
  [recentRequirement, olderRequirement].find((item) => item.id === id)
)
const getTestTask = jest.fn(async (id: string) => [recentTask, olderTask].find((item) => item.id === id))
jest.doMock('@platform/mfe/workflow-client', () => ({
  workflow: {
    mode: 'demo',
    subscribe: () => () => undefined,
    listRequirements: async () => [recentRequirement],
    listTestTasks: async () => [recentTask],
    getRequirement,
    getTestTask,
  },
}))

const QualityApp = require('./QualityApp').default

test('embedded project B keeps its own navigation without duplicating the host portal link', async () => {
  render(
    <MemoryRouter initialEntries={['/projectB/tasks']}>
      <Routes>
        <Route path="/projectB/*" element={<QualityApp remote />} />
      </Routes>
    </MemoryRouter>
  )
  expect(await screen.findByRole('link', { name: 'mfeB.tasks' })).toHaveAttribute('href', '/projectB/tasks')
  expect(screen.getByRole('link', { name: 'mfeB.about' })).toHaveAttribute('href', '/projectB/about')
  expect(screen.getByRole('link', { name: 'mfeB.reuse' })).toHaveAttribute('href', '/projectB/reuse')
  expect(screen.queryByRole('link', { name: 'mfeB.portal' })).not.toBeInTheDocument()
})

test('project B matches its nested task route and opens a task detail', async () => {
  render(
    <MemoryRouter initialEntries={['/projectB/tasks']}>
      <Routes>
        <Route path="/projectB/*" element={<QualityApp />} />
      </Routes>
    </MemoryRouter>
  )
  fireEvent.click(await screen.findByRole('link', { name: 'Verify login' }))
  expect(await screen.findByText('mfeB.requirement: Login')).toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'mfeB.saveResult' })).toBeInTheDocument()
})

test('task detail loads its record and requirement even when neither is in the recent lists', async () => {
  render(
    <MemoryRouter initialEntries={['/projectB/tasks/task-old']}>
      <Routes>
        <Route path="/projectB/*" element={<QualityApp />} />
      </Routes>
    </MemoryRouter>
  )
  expect(await screen.findByText('Archived task')).toBeInTheDocument()
  expect(screen.getByText('mfeB.requirement: Archived requirement')).toBeInTheDocument()
  expect(getTestTask).toHaveBeenCalledWith('task-old')
  expect(getRequirement).toHaveBeenCalledWith('req-old')
})

test('a handoff can select a requirement outside the recent list', async () => {
  render(
    <MemoryRouter initialEntries={['/projectB/tasks/new?requirementId=req-old']}>
      <Routes>
        <Route path="/projectB/*" element={<QualityApp />} />
      </Routes>
    </MemoryRouter>
  )
  expect(await screen.findByText('Archived requirement')).toBeInTheDocument()
  expect(getRequirement).toHaveBeenCalledWith('req-old')
})

test('a denied task detail reports a load error rather than claiming it is missing', async () => {
  getTestTask.mockRejectedValueOnce({ status: 403 })
  render(
    <MemoryRouter initialEntries={['/projectB/tasks/task-denied']}>
      <Routes>
        <Route path="/projectB/*" element={<QualityApp />} />
      </Routes>
    </MemoryRouter>
  )
  expect(await screen.findByText('mfeB.loadFailed')).toBeInTheDocument()
})

test('a missing task detail reports that the task is unavailable', async () => {
  getTestTask.mockRejectedValueOnce({ status: 404 })
  render(
    <MemoryRouter initialEntries={['/projectB/tasks/task-missing']}>
      <Routes>
        <Route path="/projectB/*" element={<QualityApp />} />
      </Routes>
    </MemoryRouter>
  )
  expect(await screen.findByText('mfeB.taskMissing')).toBeInTheDocument()
})

test('an unavailable handoff requirement does not become a selected option', async () => {
  getRequirement.mockRejectedValueOnce({ status: 404 })
  render(
    <MemoryRouter initialEntries={['/projectB/tasks/new?requirementId=req-missing']}>
      <Routes>
        <Route path="/projectB/*" element={<QualityApp />} />
      </Routes>
    </MemoryRouter>
  )
  expect(await screen.findByText('mfeB.unknownRequirement')).toBeInTheDocument()
  expect(screen.queryByText('req-missing')).not.toBeInTheDocument()
})
