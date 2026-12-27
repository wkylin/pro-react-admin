export const ACCESS_STATUSES = ['pending', 'approved', 'rejected', 'stale', 'cancelled', 'expired'] as const
export type AccessLifecycleStatus = (typeof ACCESS_STATUSES)[number]
export const ACCESS_REQUEST_TTL_MS = 72 * 60 * 60 * 1000

export function accessRequestExpiry(
  createdAt: string,
  expiresAt: string | null | undefined,
  now: number,
  ttlMs = ACCESS_REQUEST_TTL_MS
) {
  if (expiresAt) return Date.parse(expiresAt)
  return Date.parse(createdAt) + ttlMs
}

export function isAccessRequestExpired(
  createdAt: string,
  expiresAt: string | null | undefined,
  now: number,
  ttlMs = ACCESS_REQUEST_TTL_MS
) {
  const expiry = accessRequestExpiry(createdAt, expiresAt, now, ttlMs)
  return Number.isFinite(expiry) && expiry <= now
}

export function nextAccessExpiry(now: number, ttlMs = ACCESS_REQUEST_TTL_MS) {
  return new Date(now + ttlMs).toISOString()
}

export const ACCESS_NOTIFICATION_COPY = {
  access_pending: {
    title: 'Access request pending',
    body: 'An independent reviewer needs to approve or reject this access change.',
  },
  access_approved: {
    title: 'Access request approved',
    body: 'Your access change was approved and applied.',
  },
  access_rejected: {
    title: 'Access request rejected',
    body: 'Your access change was rejected.',
  },
  access_cancelled: {
    title: 'Access request cancelled',
    body: 'The requester cancelled a pending access change.',
  },
  access_expired: {
    title: 'Access request expired',
    body: 'A pending access change expired before it was reviewed.',
  },
  access_stale: {
    title: 'Access request stale',
    body: 'The target, affected users, or requester authority changed before review.',
  },
} as const

export type AccessNotificationKind = keyof typeof ACCESS_NOTIFICATION_COPY
