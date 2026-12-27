import { createHash } from 'node:crypto'

export interface AuditChainPayload {
  id: string
  tenantId: string
  actor: string
  action: string
  resource: string
  recordId: string
  at: string
  requestId: string | null
  principalId: string | null
  ipAddress: string | null
  userAgent: string | null
  outcome: string | null
  beforeJson: string | null
  afterJson: string | null
}

export function auditEntryHash(previousHash: string, payload: AuditChainPayload) {
  return createHash('sha256')
    .update(
      [
        previousHash,
        payload.id,
        payload.tenantId,
        payload.actor,
        payload.action,
        payload.resource,
        payload.recordId,
        payload.at,
        payload.requestId ?? '',
        payload.principalId ?? '',
        payload.ipAddress ?? '',
        payload.userAgent ?? '',
        payload.outcome ?? '',
        payload.beforeJson ?? '',
        payload.afterJson ?? '',
      ].join('\n')
    )
    .digest('hex')
}

export function verifyAuditChain(
  rows: Array<AuditChainPayload & { prevHash: string | null; entryHash: string | null }>,
  headHash: string | null
) {
  const chained = rows.filter((row) => row.entryHash)
  const unchained = rows.length - chained.length
  const nextByPrev = new Map<string, (typeof chained)[number]>()
  for (const row of chained) {
    const previous = row.prevHash ?? ''
    if (nextByPrev.has(previous)) return { ok: false, unchained, checked: chained.length, brokenAt: row.id }
    nextByPrev.set(previous, row)
  }
  let previous = ''
  let checked = 0
  const seen = new Set<string>()
  while (nextByPrev.has(previous)) {
    const row = nextByPrev.get(previous)!
    if (seen.has(row.id)) return { ok: false, unchained, checked: chained.length, brokenAt: row.id }
    seen.add(row.id)
    if (auditEntryHash(previous, row) !== row.entryHash)
      return { ok: false, unchained, checked: chained.length, brokenAt: row.id }
    previous = row.entryHash ?? ''
    checked += 1
  }
  if (checked !== chained.length) {
    const orphan = chained.find((row) => !seen.has(row.id))
    return { ok: false, unchained, checked: chained.length, brokenAt: orphan?.id ?? 'head' }
  }
  if ((headHash ?? '') !== previous) return { ok: false, unchained, checked: chained.length, brokenAt: 'head' }
  return { ok: true, unchained, checked: chained.length, brokenAt: null }
}
