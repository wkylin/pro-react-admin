import { useCallback, useEffect, useState } from 'react'
import type { DataRecord, ListQuery, ListResult } from '@pro-react-admin/contracts'
import type { DataProvider } from '../types.ts'

export function useResourceList<Schema extends { [K in keyof Schema]: DataRecord }, K extends keyof Schema & string>(
  provider: DataProvider<Schema>,
  resource: K,
  query: ListQuery,
  onPageOverflow?: (page: number) => void
) {
  const [revision, setRevision] = useState(0)
  const [state, setState] = useState<{ data: ListResult<Schema[K]>; loading: boolean; error?: string }>({
    data: { items: [], total: 0 },
    loading: true,
  })
  useEffect(() => provider.subscribe?.(resource, () => setRevision((value) => value + 1)), [provider, resource])
  useEffect(() => {
    const controller = new AbortController()
    setState((current) => ({ ...current, loading: true, error: undefined }))
    void provider.list(resource, query, { signal: controller.signal, showError: false }).then(
      (data) => {
        if (controller.signal.aborted) return
        if (data.total > 0 && query.page > Math.ceil(data.total / query.pageSize)) {
          onPageOverflow?.(Math.ceil(data.total / query.pageSize))
        } else setState({ data, loading: false })
      },
      (error) => {
        if (!controller.signal.aborted)
          setState((current) => ({
            ...current,
            loading: false,
            error: error instanceof Error ? error.message : '加载失败',
          }))
      }
    )
    return () => controller.abort()
  }, [provider, resource, query, revision, onPageOverflow])
  const reload = useCallback(() => {
    provider.invalidate?.(resource)
    if (!provider.subscribe) setRevision((value) => value + 1)
  }, [provider, resource])
  return { ...state, reload }
}
