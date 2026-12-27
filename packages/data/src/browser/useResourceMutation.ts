import { useCallback, useState } from 'react'
import type { DataRecord } from '@pro-react-admin/contracts'
import type { DataProvider } from '../types.ts'

export function useResourceMutation<
  Schema extends { [K in keyof Schema]: DataRecord },
  K extends keyof Schema & string,
>(provider: DataProvider<Schema>, resource: K) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string>()
  const run = useCallback(
    async <T>(work: () => Promise<T>): Promise<T | undefined> => {
      if (busy) return undefined
      setBusy(true)
      setError(undefined)
      try {
        const result = await work()
        provider.invalidate?.(resource)
        return result
      } catch (reason) {
        setError(reason instanceof Error ? reason.message : '保存失败')
        return undefined
      } finally {
        setBusy(false)
      }
    },
    [busy, provider, resource]
  )
  const create = useCallback(
    (input: Omit<Schema[K], 'id'>) => run(() => provider.create(resource, input)),
    [provider, resource, run]
  )
  const update = useCallback(
    (id: string, input: Partial<Omit<Schema[K], 'id'>>) => run(() => provider.update(resource, id, input)),
    [provider, resource, run]
  )
  const remove = useCallback((id: string) => run(() => provider.remove(resource, id)), [provider, resource, run])
  return { busy, error, setError, create, update, remove, run }
}
