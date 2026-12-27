export interface DataRecord {
  id: string
}

export type SortOrder = 'asc' | 'desc'

export type ListFilterValue = string | string[] | number | boolean | undefined

export interface ListQuery {
  page: number
  pageSize: number
  search?: string
  sort?: string
  order?: SortOrder
  filters?: Record<string, ListFilterValue>
}

const FILTER_KEY = /^[A-Za-z][A-Za-z0-9_]*$/

export function compactListFilters(
  filters?: Record<string, ListFilterValue>
): Record<string, Exclude<ListFilterValue, undefined>> | undefined {
  if (!filters) return undefined
  const next: Record<string, Exclude<ListFilterValue, undefined>> = {}
  for (const [key, value] of Object.entries(filters)) {
    if (value === undefined) continue
    if (typeof value === 'string' && !value.trim()) continue
    if (Array.isArray(value) && value.length === 0) continue
    next[key] = typeof value === 'string' ? value.trim() : value
  }
  return Object.keys(next).length ? next : undefined
}

export function recordMatchesFilters(
  record: Record<string, unknown>,
  filters?: Record<string, ListFilterValue>
): boolean {
  const active = compactListFilters(filters)
  if (!active) return true
  for (const [key, expected] of Object.entries(active)) {
    if (key === 'from' || key === 'to') {
      const at = typeof record.at === 'string' ? Date.parse(record.at) : Number.NaN
      const bound = Date.parse(String(expected))
      if (!Number.isFinite(at) || !Number.isFinite(bound)) return false
      if (key === 'from' && at < bound) return false
      if (key === 'to' && at > bound) return false
      continue
    }
    const actual = record[key]
    if (Array.isArray(expected)) {
      if (!expected.map(String).includes(String(actual ?? ''))) return false
      continue
    }
    if (key === 'actor') {
      if (
        !String(actual ?? '')
          .toLowerCase()
          .includes(String(expected).toLowerCase())
      )
        return false
      continue
    }
    if (String(actual ?? '') !== String(expected)) return false
  }
  return true
}

export interface ListResult<T> {
  items: T[]
  total: number
}

export function assertListQuery(query: ListQuery, maxPageSize = 200): void {
  if (
    !Number.isInteger(query.page) ||
    query.page < 1 ||
    !Number.isInteger(query.pageSize) ||
    query.pageSize < 1 ||
    query.pageSize > maxPageSize
  ) {
    throw new Error('Invalid pagination')
  }
  if (query.order !== undefined && query.order !== 'asc' && query.order !== 'desc') {
    throw new Error('Invalid sort order')
  }
  if (query.filters === undefined) return
  if (!query.filters || typeof query.filters !== 'object' || Array.isArray(query.filters)) {
    throw new Error('Invalid filters')
  }
  const entries = Object.entries(query.filters)
  if (entries.length > 20) throw new Error('Invalid filters')
  for (const [key, value] of entries) {
    if (!FILTER_KEY.test(key)) throw new Error('Invalid filters')
    if (value === undefined) continue
    if (typeof value === 'string') {
      if (value.length > 200) throw new Error('Invalid filters')
      continue
    }
    if (typeof value === 'number' && Number.isFinite(value)) continue
    if (typeof value === 'boolean') continue
    if (
      Array.isArray(value) &&
      value.length <= 20 &&
      value.every((entry) => typeof entry === 'string' && entry.length <= 200)
    )
      continue
    throw new Error('Invalid filters')
  }
}

export function isListResult<T>(value: unknown, itemGuard?: (item: unknown) => item is T): value is ListResult<T> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false
  const record = value as Record<string, unknown>
  if (!Array.isArray(record.items)) return false
  if (typeof record.total !== 'number' || !Number.isInteger(record.total) || record.total < 0) return false
  return itemGuard ? record.items.every(itemGuard) : true
}
