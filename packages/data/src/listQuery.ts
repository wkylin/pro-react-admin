import { assertListQuery, compactListFilters, type ListQuery } from '@pro-react-admin/contracts'

/** Flatten a ListQuery into REST/search params, including nested filters. */
export function encodeListQueryParams(query: ListQuery): Record<string, unknown> {
  assertListQuery(query)
  const params: Record<string, unknown> = {
    page: query.page,
    pageSize: query.pageSize,
  }
  if (query.search?.trim()) params.search = query.search.trim()
  if (query.sort) params.sort = query.sort
  if (query.order) params.order = query.order
  const filters = compactListFilters(query.filters)
  if (filters) params.filters = filters
  return params
}
