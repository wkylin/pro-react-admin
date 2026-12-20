export interface SSEOptions {
  headers?: Record<string, string>
  payload?: string
  method?: string
  start?: boolean
  withCredentials?: boolean
  debug?: boolean
  autoReconnect?: boolean
  reconnectDelay?: number
  maxRetries?: number | null
  useLastEventId?: boolean
}

export class SSE {
  constructor(url: string, options?: SSEOptions)
  addEventListener(type: string, listener: (event: MessageEvent<string>) => void): void
  removeEventListener(type: string, listener: (event: MessageEvent<string>) => void): void
  close(): void
  stream(): void
}
