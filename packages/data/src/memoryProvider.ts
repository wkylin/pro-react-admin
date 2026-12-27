import {
  assertListQuery,
  recordMatchesFilters,
  type DataRecord,
  type ListQuery,
  type ListResult,
} from '@pro-react-admin/contracts'
import type { DataProvider } from './types.ts'

export interface MemoryResourceConfig<T extends DataRecord> {
  initial: readonly T[]
  searchFields?: readonly (keyof T & string)[]
  readOnly?: boolean
  createId?: () => string
}

/** Lightweight, clone-isolated DataProvider for browser sandboxes and tests. */
export function createMemoryDataProvider<Schema extends { [K in keyof Schema]: DataRecord }>(definitions: {
  [K in keyof Schema]: MemoryResourceConfig<Schema[K]>
}): DataProvider<Schema> {
  const tables = new Map<string, DataRecord[]>()
  for (const [resource, config] of Object.entries(definitions) as [string, MemoryResourceConfig<DataRecord>][]) {
    tables.set(resource, structuredClone([...config.initial]))
  }

  const getTable = <K extends keyof Schema & string>(resource: K): Schema[K][] => {
    const table = tables.get(resource)
    if (!table) throw new Error(`Unknown resource: ${resource}`)
    return table as Schema[K][]
  }

  return {
    async list<K extends keyof Schema & string>(resource: K, query: ListQuery): Promise<ListResult<Schema[K]>> {
      assertListQuery(query)
      const table = getTable(resource)
      const config = definitions[resource]
      const keyword = (query.search || '').trim().toLowerCase()
      const fields = config.searchFields ?? []
      const searched = !keyword
        ? table
        : table.filter((record) =>
            fields.some((field) => {
              const value = record[field]
              return typeof value === 'string' && value.toLowerCase().includes(keyword)
            })
          )
      const filtered = searched.filter((record) =>
        recordMatchesFilters(record as unknown as Record<string, unknown>, query.filters)
      )
      const sorted = query.sort
        ? [...filtered].sort((left, right) => {
            const a = String(left[query.sort as keyof Schema[K]] ?? '')
            const b = String(right[query.sort as keyof Schema[K]] ?? '')
            return query.order === 'desc' ? b.localeCompare(a) : a.localeCompare(b)
          })
        : filtered
      const start = (query.page - 1) * query.pageSize
      return {
        items: structuredClone(sorted.slice(start, start + query.pageSize)),
        total: sorted.length,
      }
    },
    async getOne<K extends keyof Schema & string>(resource: K, id: string): Promise<Schema[K]> {
      const found = getTable(resource).find((record) => record.id === id)
      if (!found) throw new Error(`Record not found: ${resource}/${id}`)
      return structuredClone(found)
    },
    async create<K extends keyof Schema & string>(resource: K, input: Omit<Schema[K], 'id'>): Promise<Schema[K]> {
      const config = definitions[resource]
      if (config.readOnly) throw new Error('Resource is read-only')
      const created = {
        ...structuredClone(input),
        id: config.createId ? config.createId() : `${resource}-${Date.now()}`,
      } as Schema[K]
      getTable(resource).unshift(created)
      return structuredClone(created)
    },
    async update<K extends keyof Schema & string>(
      resource: K,
      id: string,
      input: Partial<Omit<Schema[K], 'id'>>
    ): Promise<Schema[K]> {
      const config = definitions[resource]
      if (config.readOnly) throw new Error('Resource is read-only')
      const table = getTable(resource)
      const index = table.findIndex((record) => record.id === id)
      if (index === -1) throw new Error(`Record not found: ${resource}/${id}`)
      const next = { ...table[index], ...structuredClone(input), id } as Schema[K]
      table[index] = next
      return structuredClone(next)
    },
    async remove<K extends keyof Schema & string>(resource: K, id: string): Promise<void> {
      const config = definitions[resource]
      if (config.readOnly) throw new Error('Resource is read-only')
      const table = getTable(resource)
      const index = table.findIndex((record) => record.id === id)
      if (index === -1) throw new Error(`Record not found: ${resource}/${id}`)
      table.splice(index, 1)
    },
  }
}
