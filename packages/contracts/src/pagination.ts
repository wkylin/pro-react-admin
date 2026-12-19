export interface DataRecord {
  id: string
}

export type SortOrder = 'asc' | 'desc'

export interface ListQuery {
  page: number
  pageSize: number
  search?: string
  sort?: string
  order?: SortOrder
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
}

export function isListResult<T>(value: unknown, itemGuard?: (item: unknown) => item is T): value is ListResult<T> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false
  const record = value as Record<string, unknown>
  if (!Array.isArray(record.items)) return false
  if (typeof record.total !== 'number' || !Number.isInteger(record.total) || record.total < 0) return false
  return itemGuard ? record.items.every(itemGuard) : true
}
