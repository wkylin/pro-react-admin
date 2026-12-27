import { useCallback, useEffect, useState } from 'react'
import type { DataRecord } from '@pro-react-admin/contracts'
import type { DataProvider } from '../types.ts'

export function useResourceDetail<Schema extends { [K in keyof Schema]: DataRecord }, K extends keyof Schema & string>(
  provider: DataProvider<Schema>,
  resource: K,
  id: string
) {
  const [revision, setRevision] = useState(0)
  const [state, setState] = useState<{ data?: Schema[K]; loading: boolean; error?: string }>({ loading: true })
  useEffect(() => provider.subscribe?.(resource, () => setRevision((value) => value + 1)), [provider, resource])
  useEffect(() => {
    const controller = new AbortController()
    setState((current) => ({ ...current, loading: true, error: undefined }))
    void provider.getOne(resource, id, { signal: controller.signal, showError: false }).then(
      (data) => {
        if (!controller.signal.aborted) setState({ data, loading: false })
      },
      (error) => {
        if (!controller.signal.aborted)
          setState({
            loading: false,
            error: error instanceof Error ? error.message : '加载失败',
          })
      }
    )
    return () => controller.abort()
  }, [provider, resource, id, revision])
  const reload = useCallback(() => {
    provider.invalidate?.(resource)
    if (!provider.subscribe) setRevision((value) => value + 1)
  }, [provider, resource])
  return { ...state, reload }
}
