import { compactListFilters, type ListQuery } from '@pro-react-admin/contracts'

const FILTER_PREFIX = 'filter.'

const positiveInt = (value: string | null, fallback: number, limit = 1000000) => {
  const parsed = Number(value)
  return Number.isInteger(parsed) && parsed > 0 && parsed <= limit ? parsed : fallback
}

export function readListQuery(params: URLSearchParams): ListQuery {
  const search = params.get('search')?.trim() || undefined
  const sort = params.get('sort') || undefined
  const filters: Record<string, string> = {}
  for (const [key, value] of params.entries()) {
    if (!key.startsWith(FILTER_PREFIX)) continue
    const name = key.slice(FILTER_PREFIX.length)
    if (name && value.trim()) filters[name] = value.trim()
  }
  return {
    page: positiveInt(params.get('page'), 1),
    pageSize: positiveInt(params.get('size'), 10, 200),
    ...(search ? { search } : {}),
    ...(sort ? { sort, order: params.get('order') === 'desc' ? 'desc' : 'asc' } : {}),
    ...(Object.keys(filters).length ? { filters } : {}),
  }
}

export function writeListQuery(params: URLSearchParams, query: ListQuery): URLSearchParams {
  const next = new URLSearchParams(params)
  for (const key of ['page', 'size', 'search', 'sort', 'order']) next.delete(key)
  for (const key of [...next.keys()]) if (key.startsWith(FILTER_PREFIX)) next.delete(key)
  if (query.page > 1) next.set('page', String(query.page))
  if (query.pageSize !== 10) next.set('size', String(query.pageSize))
  if (query.search?.trim()) next.set('search', query.search.trim())
  if (query.sort) {
    next.set('sort', query.sort)
    if (query.order === 'desc') next.set('order', 'desc')
  }
  const filters = compactListFilters(query.filters)
  if (filters) {
    for (const [key, value] of Object.entries(filters)) next.set(`${FILTER_PREFIX}${key}`, String(value))
  }
  return next
}
