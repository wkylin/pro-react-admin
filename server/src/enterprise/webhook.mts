import { lookup } from 'node:dns/promises'
import { isIP } from 'node:net'
import { fail } from './domain.mts'

function ipv4Parts(address: string) {
  return address.split('.').map((part) => Number(part))
}

export function isBlockedAddress(address: string) {
  const version = isIP(address)
  if (version === 4) {
    const [a, b] = ipv4Parts(address)
    return (
      a === 0 ||
      a === 10 ||
      a === 127 ||
      (a === 169 && b === 254) ||
      (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && b === 168) ||
      (a === 100 && b >= 64 && b <= 127) ||
      a >= 224
    )
  }
  if (version === 6) {
    const normalized = address.toLowerCase()
    return (
      normalized === '::1' ||
      normalized === '::' ||
      normalized.startsWith('fc') ||
      normalized.startsWith('fd') ||
      normalized.startsWith('fe80') ||
      normalized.startsWith('::ffff:')
    )
  }
  return true
}

export async function assertPublicHttpsUrl(value: string) {
  let url: URL
  try {
    url = new URL(value)
  } catch {
    return fail(400, 'invalid_webhook_url')
  }
  if (url.protocol !== 'https:' || url.username || url.password) return fail(400, 'invalid_webhook_url')
  const host = url.hostname.replace(/^\[|\]$/g, '').toLowerCase()
  if (!host || host === 'localhost' || host.endsWith('.localhost') || host.endsWith('.local') || host === 'metadata.google.internal')
    return fail(400, 'invalid_webhook_url')
  if (isIP(host)) {
    if (isBlockedAddress(host)) return fail(400, 'invalid_webhook_url')
    return url
  }
  const records = await lookup(host, { all: true })
  if (!records.length || records.some((record) => isBlockedAddress(record.address))) return fail(400, 'invalid_webhook_url')
  return url
}

export async function deliverAuditWebhook(
  url: string,
  payload: unknown,
  fetchImpl: typeof fetch = fetch,
  secret?: string | null
) {
  await assertPublicHttpsUrl(url)
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), 3000)
  try {
    const response = await fetchImpl(url, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        ...(secret ? { 'x-audit-webhook-secret': secret } : {}),
      },
      body: JSON.stringify(payload),
      redirect: 'error',
      signal: controller.signal,
    })
    if (!response.ok) throw new Error(`webhook_status_${response.status}`)
  } finally {
    clearTimeout(timer)
  }
}
