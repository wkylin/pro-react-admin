const SENSITIVE_KEY = /pass(word)?|secret|token|totp|recovery|csrf|cookie|authorization|hash/i

export function redactAuditValue(value: unknown): unknown {
  if (Array.isArray(value)) return value.map((entry) => redactAuditValue(entry))
  if (!value || typeof value !== 'object') return value
  const output: Record<string, unknown> = {}
  for (const [key, entry] of Object.entries(value as Record<string, unknown>)) {
    output[key] = SENSITIVE_KEY.test(key) ? '[redacted]' : redactAuditValue(entry)
  }
  return output
}

export function redactAuditJson(value: unknown): string | null {
  if (value === undefined) return null
  return JSON.stringify(redactAuditValue(value))
}
