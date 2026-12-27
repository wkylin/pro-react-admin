import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import type { ModalProps } from 'antd'
import { createDemoAccessClient } from '../api/accessRequests'
import { createDemoAdministrationProvider } from '../api/demoProvider'
import { mockUserPermissions } from '@platform/auth/mocks/permission'

const provider = createDemoAdministrationProvider()
const access = createDemoAccessClient(provider, () => mockUserPermissions.super_admin)
const t = (key: string) => key
jest.doMock('react-i18next', () => ({ useTranslation: () => ({ t }) }))
jest.doMock('../model/AdministrationProvider', () => ({ useAdministration: () => ({ access }) }))
jest.doMock('antd', () => ({
  ...jest.requireActual('antd'),
  App: { useApp: () => ({ message: { success: jest.fn() } }) },
  Modal: ({ children, onOk, onCancel, okButtonProps, cancelButtonProps }: ModalProps) => (
    <div>
      {children}
      <button disabled={okButtonProps?.disabled} onClick={onOk}>
        Submit
      </button>
      <button disabled={cancelButtonProps?.disabled} onClick={onCancel}>
        Cancel
      </button>
    </div>
  ),
}))
const AccessProposalModal = require('./AccessProposalModal').default as typeof import('./AccessProposalModal').default

test('retries a failed preview against the saved target and blocks cancellation while submitting', async () => {
  globalThis.ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  }
  window.matchMedia = jest
    .fn()
    .mockReturnValue({ matches: false, addEventListener: jest.fn(), removeEventListener: jest.fn() })
  Object.defineProperty(globalThis, 'MessageChannel', {
    configurable: true,
    value: class {
      port1 = { onmessage: () => {} }
      port2 = { postMessage: () => setTimeout(() => this.port1.onmessage(), 0) }
    },
  })
  const create = jest.spyOn(provider, 'create')
  const target = await provider.create('roles', { name: 'Operator', code: 'ops', permissions: [] })
  const change = { kind: 'role' as const, targetId: target.id, change: { permissions: ['home:read'] } }
  const preview = jest.spyOn(access, 'preview').mockRejectedValueOnce(new Error('Network interrupted'))
  const close = jest.fn()
  render(<AccessProposalModal pending={{ target: target.name, change, created: true }} onClose={close} />)
  expect(await screen.findByText('Network interrupted')).toBeInTheDocument()
  expect(screen.getByText('admin.roleCreated')).toBeInTheDocument()
  expect(screen.getByText('Submit')).toBeDisabled()
  fireEvent.click(screen.getByText('admin.retryPreview'))
  const reason = await screen.findByRole('textbox', { name: 'admin.accessReason' })
  expect(create).toHaveBeenCalledTimes(1)
  expect(preview.mock.calls).toEqual([[change], [change]])
  fireEvent.change(reason, { target: { value: 'Operator access' } })
  fireEvent.click(screen.getByText('Submit'))
  expect(screen.getByText('Cancel')).toBeDisabled()
  await waitFor(() => expect(close).toHaveBeenCalledTimes(1))
  const pending = await access.list({ page: 1, pageSize: 5 })
  expect(pending.items.map((item) => item.targetId)).toEqual([target.id])
})
