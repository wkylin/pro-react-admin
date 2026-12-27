import { useCallback, useMemo, type SetStateAction } from 'react'
import { useActiveSearchParams } from '@platform/keep-alive'
import { readListQuery, writeListQuery, type ListQuery } from '@pro-react-admin/data'
import { useResourceList as useSharedResourceList } from '@pro-react-admin/data/browser'
import type { AdministrationSchema } from './resources'
import { useAdministration } from './AdministrationProvider'

export { readListQuery, writeListQuery }

export function useResourceList<K extends keyof AdministrationSchema>(resource: K) {
  const { provider } = useAdministration()
  const [params, setSearchParams] = useActiveSearchParams()
  const query = useMemo(() => readListQuery(params), [params])
  const setQuery = useCallback(
    (update: SetStateAction<ListQuery>) =>
      setSearchParams(
        (previous) => {
          const current = readListQuery(previous)
          const next = typeof update === 'function' ? update(current) : update
          return writeListQuery(previous, next)
        },
        { replace: true }
      ),
    [setSearchParams]
  )
  const onPageOverflow = useCallback((page: number) => setQuery((current) => ({ ...current, page })), [setQuery])
  const list = useSharedResourceList(provider, resource, query, onPageOverflow)
  const search = useCallback(
    (value: string) => setQuery((current) => ({ ...current, page: 1, search: value })),
    [setQuery]
  )
  const setFilters = useCallback(
    (filters: ListQuery['filters']) => setQuery((current) => ({ ...current, page: 1, filters })),
    [setQuery]
  )
  return { ...list, query, setQuery, search, setFilters }
}
