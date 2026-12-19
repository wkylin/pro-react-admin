import type { DataRecord, ListQuery, ListResult } from '@pro-react-admin/contracts'

export interface RequestOptions {
  requestId?: string
  signal?: AbortSignal
  timeout?: number
  headers?: Record<string, string>
  showError?: boolean
  isShowError?: boolean
  needToken?: boolean
  addTimestamp?: boolean
  cancelDuplicate?: boolean
  encrypt?: boolean
  decrypt?: boolean
  encryptFields?: string[]
}

export interface JsonClient {
  get<T = unknown>(url: string, params?: Record<string, unknown>, options?: RequestOptions): Promise<T>
  post<T = unknown>(url: string, body?: unknown, options?: RequestOptions): Promise<T>
  put<T = unknown>(url: string, body?: unknown, options?: RequestOptions): Promise<T>
  patch<T = unknown>(url: string, body?: unknown, options?: RequestOptions): Promise<T>
  delete<T = unknown>(url: string, params?: Record<string, unknown>, options?: RequestOptions): Promise<T>
}

export interface DataProvider<Schema extends { [K in keyof Schema]: DataRecord }> {
  subscribe?(resource: keyof Schema & string, listener: () => void): () => void
  invalidate?(resource?: keyof Schema & string): void
  list<K extends keyof Schema & string>(
    resource: K,
    query: ListQuery,
    options?: RequestOptions
  ): Promise<ListResult<Schema[K]>>
  getOne<K extends keyof Schema & string>(resource: K, id: string, options?: RequestOptions): Promise<Schema[K]>
  create<K extends keyof Schema & string>(
    resource: K,
    input: Omit<Schema[K], 'id'>,
    options?: RequestOptions
  ): Promise<Schema[K]>
  update<K extends keyof Schema & string>(
    resource: K,
    id: string,
    input: Partial<Omit<Schema[K], 'id'>>,
    options?: RequestOptions
  ): Promise<Schema[K]>
  remove<K extends keyof Schema & string>(resource: K, id: string, options?: RequestOptions): Promise<void>
}

export type ResourceDefinitions<Schema extends { [K in keyof Schema]: DataRecord }> = {
  [K in keyof Schema]: { path: string; parse: (value: unknown) => Schema[K]; readOnly?: boolean }
}
