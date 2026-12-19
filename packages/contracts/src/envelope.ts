export interface ApiEnvelope<T = unknown> {
  code: number
  data: T
  message?: string
}

export interface ApiErrorPayload {
  code: string
  message: string
  status?: number
  requestId?: string
  details?: Readonly<Record<string, unknown>>
}

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

export function isApiEnvelope(value: unknown): value is ApiEnvelope {
  return isRecord(value) && typeof value.code === 'number' && Object.hasOwn(value, 'data')
}

export function unwrapApiEnvelope<T = unknown>(payload: unknown): T {
  return (isApiEnvelope(payload) ? payload.data : payload) as T
}
