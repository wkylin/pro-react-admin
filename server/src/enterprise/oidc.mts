import { createHash, createPublicKey, randomBytes, verify as verifySignature } from 'node:crypto'
import { fail } from './domain.mts'

export interface IdentityProvider {
  id: string
  enabled(): boolean
}

export interface OidcConfig {
  issuer: string
  clientId: string
  clientSecret?: string
  redirectUri: string
  appUrl: string
  scopes: string
}

export interface OidcDiscovery {
  issuer: string
  authorization_endpoint: string
  token_endpoint: string
  jwks_uri: string
}

export interface VerifiedOidcIdentity {
  issuer: string
  subject: string
  email?: string
}

const text = (value: unknown) => (typeof value === 'string' ? value.trim() : '')

export function resolveOidcConfig(env: NodeJS.ProcessEnv = process.env): OidcConfig | null {
  const issuer = text(env.OIDC_ISSUER)
  const clientId = text(env.OIDC_CLIENT_ID)
  const redirectUri = text(env.OIDC_REDIRECT_URI)
  const appUrl = text(env.OIDC_APP_URL)
  if (!issuer || !clientId || !redirectUri || !appUrl) return null
  if (env.NODE_ENV === 'production' && env.OIDC_PRODUCTION_ENABLE !== 'true') return null
  try {
    const issuerUrl = new URL(issuer)
    const redirect = new URL(redirectUri)
    const app = new URL(appUrl)
    if (issuerUrl.protocol !== 'https:' && issuerUrl.hostname !== '127.0.0.1' && issuerUrl.hostname !== 'localhost')
      return null
    if (!['http:', 'https:'].includes(redirect.protocol) || !['http:', 'https:'].includes(app.protocol)) return null
  } catch {
    return null
  }
  return {
    issuer: issuer.replace(/\/$/, ''),
    clientId,
    ...(text(env.OIDC_CLIENT_SECRET) ? { clientSecret: text(env.OIDC_CLIENT_SECRET) } : {}),
    redirectUri,
    appUrl: appUrl.replace(/\/$/, ''),
    scopes: text(env.OIDC_SCOPES) || 'openid profile email',
  }
}

export function createPkce() {
  const verifier = randomBytes(32).toString('base64url')
  const challenge = createHash('sha256').update(verifier).digest('base64url')
  return {
    verifier,
    challenge,
    state: randomBytes(24).toString('base64url'),
    nonce: randomBytes(24).toString('base64url'),
  }
}

function decodePart(value: string) {
  return JSON.parse(Buffer.from(value, 'base64url').toString('utf8')) as Record<string, unknown>
}

function jwkToKey(jwk: Record<string, unknown>) {
  return createPublicKey({ key: jwk, format: 'jwk' })
}

export async function discoverOidc(config: OidcConfig, fetchImpl: typeof fetch = fetch): Promise<OidcDiscovery> {
  const response = await fetchImpl(`${config.issuer}/.well-known/openid-configuration`)
  if (!response.ok) return fail(502, 'oidc_discovery_failed')
  const document = (await response.json()) as Record<string, unknown>
  if (text(document.issuer).replace(/\/$/, '') !== config.issuer) return fail(502, 'oidc_issuer_mismatch')
  const authorization = text(document.authorization_endpoint)
  const token = text(document.token_endpoint)
  const jwks = text(document.jwks_uri)
  if (!authorization || !token || !jwks) return fail(502, 'oidc_discovery_failed')
  return {
    issuer: config.issuer,
    authorization_endpoint: authorization,
    token_endpoint: token,
    jwks_uri: jwks,
  }
}

export function authorizationUrl(
  discovery: OidcDiscovery,
  config: OidcConfig,
  input: { state: string; nonce: string; challenge: string }
) {
  const url = new URL(discovery.authorization_endpoint)
  url.searchParams.set('response_type', 'code')
  url.searchParams.set('client_id', config.clientId)
  url.searchParams.set('redirect_uri', config.redirectUri)
  url.searchParams.set('scope', config.scopes)
  url.searchParams.set('state', input.state)
  url.searchParams.set('nonce', input.nonce)
  url.searchParams.set('code_challenge', input.challenge)
  url.searchParams.set('code_challenge_method', 'S256')
  return url.toString()
}

export async function exchangeOidcCode(
  discovery: OidcDiscovery,
  config: OidcConfig,
  input: { code: string; verifier: string },
  fetchImpl: typeof fetch = fetch
) {
  const body = new URLSearchParams({
    grant_type: 'authorization_code',
    code: input.code,
    redirect_uri: config.redirectUri,
    client_id: config.clientId,
    code_verifier: input.verifier,
  })
  if (config.clientSecret) body.set('client_secret', config.clientSecret)
  const response = await fetchImpl(discovery.token_endpoint, {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded', accept: 'application/json' },
    body,
  })
  if (!response.ok) return fail(401, 'oidc_exchange_failed')
  const payload = (await response.json()) as Record<string, unknown>
  if (typeof payload.id_token !== 'string') return fail(401, 'oidc_exchange_failed')
  return payload.id_token
}

export async function verifyIdToken(
  idToken: string,
  discovery: OidcDiscovery,
  config: OidcConfig,
  nonce: string,
  fetchImpl: typeof fetch = fetch,
  now = Date.now()
): Promise<VerifiedOidcIdentity> {
  const parts = idToken.split('.')
  if (parts.length !== 3) return fail(401, 'oidc_invalid_token')
  const header = decodePart(parts[0]!)
  const payload = decodePart(parts[1]!)
  const alg = text(header.alg)
  if (alg !== 'RS256' && alg !== 'ES256') return fail(401, 'oidc_invalid_token')
  const keysResponse = await fetchImpl(discovery.jwks_uri)
  if (!keysResponse.ok) return fail(502, 'oidc_jwks_failed')
  const jwks = (await keysResponse.json()) as { keys?: Record<string, unknown>[] }
  const kid = text(header.kid)
  const candidates = (jwks.keys ?? []).filter((key) => !kid || text(key.kid) === kid)
  const signingInput = Buffer.from(`${parts[0]}.${parts[1]}`)
  const signature = Buffer.from(parts[2]!, 'base64url')
  const verified = candidates.some((jwk) => {
    try {
      const key = jwkToKey(jwk)
      if (alg === 'RS256') return verifySignature('RSA-SHA256', signingInput, key, signature)
      return verifySignature('sha256', signingInput, { key, dsaEncoding: 'ieee-p1363' }, signature)
    } catch {
      return false
    }
  })
  if (!verified) return fail(401, 'oidc_invalid_token')
  if (text(payload.iss).replace(/\/$/, '') !== config.issuer) return fail(401, 'oidc_invalid_token')
  const audience = payload.aud
  const audiences = Array.isArray(audience) ? audience : [audience]
  if (!audiences.includes(config.clientId)) return fail(401, 'oidc_invalid_token')
  if (typeof payload.exp !== 'number' || payload.exp * 1000 <= now) return fail(401, 'oidc_invalid_token')
  if (typeof payload.nonce !== 'string' || payload.nonce !== nonce) return fail(401, 'oidc_invalid_token')
  const subject = text(payload.sub)
  if (!subject) return fail(401, 'oidc_invalid_token')
  return {
    issuer: config.issuer,
    subject,
    ...(typeof payload.email === 'string' ? { email: payload.email } : {}),
  }
}

export const OIDC_STATE_TTL_MS = 10 * 60_000

export function hashOidcState(state: string) {
  return createHash('sha256').update(state).digest('hex')
}

export class OidcIdentityProvider implements IdentityProvider {
  id = 'oidc'
  config: OidcConfig | null
  private fetchImpl: typeof fetch
  constructor(config: OidcConfig | null, fetchImpl: typeof fetch = fetch) {
    this.config = config
    this.fetchImpl = fetchImpl
  }
  enabled() {
    return Boolean(this.config)
  }
  requireConfig() {
    if (!this.config) return fail(404, 'oidc_disabled')
    return this.config
  }
  discover() {
    return discoverOidc(this.requireConfig(), this.fetchImpl)
  }
  getFetch() {
    return this.fetchImpl
  }
}
