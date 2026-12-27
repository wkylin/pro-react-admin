import {
  useCallback,
  useEffect,
  useEffectEvent,
  useMemo,
  useState,
  useSyncExternalStore,
  type SetStateAction,
} from 'react'
import { useActiveSearchParams } from '@platform/keep-alive'
import { usePermission } from '@pro-react-admin/auth/browser'
import { hasEffectivePermission } from '@pro-react-admin/auth/browser'
import { useSessionIdentity } from '@pro-react-admin/auth/browser'
import { readListQuery, writeListQuery, type ListQuery } from '@pro-react-admin/data'
import { errorKey } from '../api/sales'

// Keep-alive pages share only a change counter. Customer records stay scoped to the current session.
let revision = 0
const listeners = new Set<() => void>()
const getRevision = () => revision
function subscribe(listener: () => void) {
  if (!listeners.size) window.addEventListener('focus', refreshSales)
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
    if (!listeners.size) window.removeEventListener('focus', refreshSales)
  }
}
export function refreshSales() {
  revision += 1
  listeners.forEach((listener) => listener())
}

export function useSalesAccess() {
  const { current } = usePermission()
  const read = !!current && hasEffectivePermission(current, 'crm:read')
  return {
    read,
    create: read && hasEffectivePermission(current, 'crm:create'),
    update: read && hasEffectivePermission(current, 'crm:update'),
    import: read && hasEffectivePermission(current, 'crm:import'),
    export: read && hasEffectivePermission(current, 'crm:export'),
    scope: JSON.stringify(current?.roles ?? []),
  }
}

export function useSales<Q, T>(load: (query: Q, signal: AbortSignal) => Promise<T>, query: Q, delay = 0) {
  const identity = useSessionIdentity()
  const { read, scope } = useSalesAccess()
  const version = useSyncExternalStore(subscribe, getRevision)
  const key = JSON.stringify([identity, scope, query])
  const request = useEffectEvent((signal: AbortSignal) => load(query, signal))
  const [result, setResult] = useState<{ key: string; version: number; data?: T; error?: string }>()
  useEffect(() => {
    if (!read) {
      setResult(undefined)
      return
    }
    // Do not retain data across scope changes, even if the previous identity returns later.
    setResult((previous) => (previous?.key === key ? previous : undefined))
    const controller = new AbortController()
    const { signal } = controller
    const timer = setTimeout(async () => {
      try {
        const data = await request(signal)
        if (!signal.aborted) setResult({ key, version, data })
      } catch (error) {
        if (!signal.aborted) setResult({ key, version, error: errorKey(error, 'sales.loadFailed') })
      }
    }, delay)
    return () => {
      clearTimeout(timer)
      controller.abort()
    }
  }, [read, key, version, delay])
  const current = read && result?.key === key ? result : undefined
  return {
    data: current?.data,
    error: read ? current?.error : 'sales.denied',
    loading: read && current?.version !== version,
  }
}

export function useSalesListQuery(defaultPageSize = 15) {
  const [params, setSearchParams] = useActiveSearchParams()
  const query = useMemo(() => {
    const next = readListQuery(params)
    if (!params.get('size')) next.pageSize = defaultPageSize
    return next
  }, [defaultPageSize, params])
  const setQuery = useCallback(
    (update: SetStateAction<ListQuery>) =>
      setSearchParams(
        (previous) => {
          const current = readListQuery(previous)
          if (!previous.get('size')) current.pageSize = defaultPageSize
          const next = typeof update === 'function' ? update(current) : update
          return writeListQuery(previous, next)
        },
        { replace: true }
      ),
    [defaultPageSize, setSearchParams]
  )
  const search = useCallback(
    (value: string) => setQuery((current) => ({ ...current, page: 1, search: value.trim() || undefined })),
    [setQuery]
  )
  const setFilter = useCallback(
    (key: string, value?: string) =>
      setQuery((current) => ({
        ...current,
        page: 1,
        filters: { ...current.filters, [key]: value || undefined },
      })),
    [setQuery]
  )
  const reset = useCallback(() => setQuery((current) => ({ page: 1, pageSize: current.pageSize })), [setQuery])
  return { query, setQuery, search, setFilter, reset }
}

export function useListFilters<F extends string>(pageSize = 15) {
  const [page, setPage] = useState(1)
  const [filter, setFilter] = useState<F>()
  const [search, setSearch] = useState('')
  const reset = () => {
    setPage(1)
    setFilter(undefined)
    setSearch('')
  }
  return {
    page,
    pageSize,
    setPage,
    filter,
    search,
    reset,
    onFilter(value?: F) {
      setPage(1)
      setFilter(value)
    },
    onSearch(value: string) {
      setPage(1)
      setSearch(value.trim())
    },
    query: { page, pageSize, search: search || undefined },
  }
}
