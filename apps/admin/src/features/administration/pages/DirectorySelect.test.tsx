import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { createDemoAdministrationProvider } from '../api/demoProvider'
import { selectedOptions } from '../model/directory'

const provider = createDemoAdministrationProvider()
jest.doMock('react-i18next', () => ({ useTranslation: () => ({ t: (key: string) => key }) }))
jest.doMock('../model/AdministrationProvider', () => ({ useAdministration: () => ({ provider }) }))
const DirectorySelect = require('./DirectorySelect').default as typeof import('./DirectorySelect').default

beforeAll(async () => {
  globalThis.ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  }
  // rc-select defers open changes through MessageChannel, which jsdom lacks.
  Object.defineProperty(globalThis, 'MessageChannel', {
    configurable: true,
    value: class {
      port1 = { onmessage: () => {} }
      port2 = { postMessage: () => setTimeout(() => this.port1.onmessage(), 0) }
    },
  })
  for (let index = 1; index <= 201; index++)
    await provider.create('roles', {
      name: `Operator ${index}`,
      code: `operator-${index}`,
      permissions: ['home:read'],
    })
})

afterEach(() => {
  jest.restoreAllMocks()
})

test('loads more options, cancels stale lookups and selects a role beyond the first 200', async () => {
  const list = jest.spyOn(provider, 'list')
  const selected = jest.fn()
  render(<DirectorySelect directory="roleCode" onRoleSelected={selected} />)
  const field = screen.getByRole('combobox')
  fireEvent.mouseDown(field)
  fireEvent.click(await screen.findByText('admin.loadMoreOptions'))
  await waitFor(() => expect(list.mock.calls[1][1].page).toBe(2))
  const pageSignal = list.mock.calls[1][2]?.signal
  fireEvent.change(field, { target: { value: 'Operator 20' } })
  fireEvent.change(field, { target: { value: 'Operator 201' } })
  expect(pageSignal?.aborted).toBe(true)
  fireEvent.click(await screen.findByText('Operator 201'))
  expect(list.mock.calls.map(([, query]) => query.search)).toEqual(['', '', 'Operator 201'])
  expect(selected).toHaveBeenCalledWith(expect.objectContaining({ code: 'operator-201' }))
})

test('resolves a role code and IDs independently of the current page, retaining unreadable IDs', async () => {
  const { signal } = new AbortController()
  const options = await selectedOptions(provider, 'users', ['u-1', 'missing'], signal)
  expect(options.get('u-1')).toContain('admin@example.com')
  expect(options.has('missing')).toBe(false)
  render(<DirectorySelect directory="roleCode" value="operator-201" />)
  expect(await screen.findByText('Operator 201')).toBeInTheDocument()
})
