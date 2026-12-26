import { act, renderHook, waitFor } from '@testing-library/react'

let identity = 'tenant:alpha|token:one'
let canRead = true
let roles = [{ id: 'reader' }]

jest.doMock('@pro-react-admin/auth/browser', () => ({
  useSessionIdentity: () => identity,
  usePermission: () => ({ current: { roles } }),
  hasEffectivePermission: (_current: unknown, permission: string) => permission === 'crm:read' && canRead,
}))

const { useSales } = require('./useSales') as typeof import('./useSales')

function deferred<T>() {
  let resolve!: (value: T) => void
  const promise = new Promise<T>((done) => {
    resolve = done
  })
  return { promise, resolve }
}

beforeEach(() => {
  identity = 'tenant:alpha|token:one'
  canRead = true
  roles = [{ id: 'reader' }]
})

test('restoring read access waits for a fresh result instead of showing data from before revocation', async () => {
  const next = deferred<string>()
  const load = jest.fn().mockResolvedValueOnce('old customer').mockReturnValueOnce(next.promise)
  const { result, rerender } = renderHook(() => useSales(load, { page: 1 }))
  await waitFor(() => expect(result.current.data).toBe('old customer'))

  canRead = false
  rerender()
  expect(result.current).toMatchObject({ data: undefined, error: 'sales.denied', loading: false })

  canRead = true
  rerender()
  expect(result.current).toMatchObject({ data: undefined, error: undefined, loading: true })
  await waitFor(() => expect(load).toHaveBeenCalledTimes(2))
  await act(async () => next.resolve('fresh customer'))
  await waitFor(() => expect(result.current.data).toBe('fresh customer'))
})

test('changing identity or permission scope hides prior data and ignores late responses', async () => {
  const oldRequest = deferred<string>()
  const scopedRequest = deferred<string>()
  const load = jest.fn().mockReturnValueOnce(oldRequest.promise).mockReturnValueOnce(scopedRequest.promise)
  const { result, rerender } = renderHook(() => useSales(load, { page: 1 }))
  await waitFor(() => expect(load).toHaveBeenCalledTimes(1))

  identity = 'tenant:beta|token:two'
  roles = [{ id: 'manager' }]
  rerender()
  expect(result.current).toMatchObject({ data: undefined, loading: true })
  await waitFor(() => expect(load).toHaveBeenCalledTimes(2))
  await act(async () => scopedRequest.resolve('beta customer'))
  await waitFor(() => expect(result.current.data).toBe('beta customer'))
  await act(async () => oldRequest.resolve('alpha customer'))
  expect(result.current.data).toBe('beta customer')

  roles = [{ id: 'reader' }]
  load.mockReturnValueOnce(new Promise<string>(() => undefined))
  rerender()
  expect(result.current).toMatchObject({ data: undefined, loading: true })
})

test('returning to an earlier session does not revive its previous result', async () => {
  const second = deferred<string>()
  const returned = deferred<string>()
  const load = jest
    .fn()
    .mockResolvedValueOnce('old alpha')
    .mockReturnValueOnce(second.promise)
    .mockReturnValueOnce(returned.promise)
  const { result, rerender } = renderHook(() => useSales(load, { page: 1 }))
  await waitFor(() => expect(result.current.data).toBe('old alpha'))

  identity = 'tenant:beta|token:two'
  rerender()
  await waitFor(() => expect(load).toHaveBeenCalledTimes(2))
  identity = 'tenant:alpha|token:one'
  rerender()
  expect(result.current).toMatchObject({ data: undefined, loading: true })
  await waitFor(() => expect(load).toHaveBeenCalledTimes(3))
  await act(async () => returned.resolve('fresh alpha'))
  await waitFor(() => expect(result.current.data).toBe('fresh alpha'))
})
