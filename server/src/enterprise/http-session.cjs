const SESSION_COOKIE = 'enterprise_session'
const OIDC_PENDING_COOKIE = 'enterprise_oidc_pending'
const CSRF_HEADER = 'x-csrf-token'
const BEARER_TRANSPORT_HEADER = 'x-session-transport'

function parseCookies(header) {
  const cookies = {}
  if (typeof header !== 'string' || !header) return cookies
  for (const part of header.split(';')) {
    const index = part.indexOf('=')
    if (index < 1) continue
    const name = part.slice(0, index).trim()
    const value = part.slice(index + 1).trim()
    if (!name) continue
    try {
      cookies[name] = decodeURIComponent(value)
    } catch {
      cookies[name] = value
    }
  }
  return cookies
}

function requestIsSecure(req) {
  if (req.secure) return true
  const forwarded = req.headers['x-forwarded-proto']
  return typeof forwarded === 'string' && forwarded.split(',')[0].trim() === 'https'
}

function cookiePolicy(req, appUrl) {
  const origin = typeof req.headers.origin === 'string' ? req.headers.origin : ''
  const host = String(req.headers['x-forwarded-host'] || req.headers.host || '')
  let crossSite = false
  if (origin) {
    try {
      crossSite = new URL(origin).host !== host
    } catch {
      crossSite = true
    }
  } else if (typeof appUrl === 'string' && appUrl) {
    try {
      crossSite = new URL(appUrl).host !== host
    } catch {
      crossSite = true
    }
  }
  const secure = requestIsSecure(req) || process.env.NODE_ENV === 'production' || crossSite
  return {
    sameSite: crossSite && secure ? 'None' : 'Lax',
    secure,
  }
}

function serializeCookie(name, value, { maxAge, httpOnly, sameSite, secure, expires }) {
  const parts = [`${name}=${encodeURIComponent(value)}`, 'Path=/']
  if (httpOnly) parts.push('HttpOnly')
  if (secure) parts.push('Secure')
  parts.push(`SameSite=${sameSite}`)
  if (typeof maxAge === 'number') parts.push(`Max-Age=${Math.max(0, Math.floor(maxAge))}`)
  if (expires) parts.push(`Expires=${expires.toUTCString()}`)
  return parts.join('; ')
}

function appendCookie(res, cookie) {
  const current = res.getHeader('Set-Cookie')
  if (!current) res.setHeader('Set-Cookie', cookie)
  else res.setHeader('Set-Cookie', Array.isArray(current) ? [...current, cookie] : [current, cookie])
}

function setSessionCookies(req, res, { token, expiresAt, appUrl }) {
  const policy = cookiePolicy(req, appUrl)
  const maxAge = Math.max(0, Math.floor((expiresAt - Date.now()) / 1000))
  appendCookie(
    res,
    serializeCookie(SESSION_COOKIE, token, {
      maxAge,
      httpOnly: true,
      ...policy,
    })
  )
}

function clearSessionCookies(req, res, appUrl) {
  const policy = cookiePolicy(req, appUrl)
  appendCookie(
    res,
    serializeCookie(SESSION_COOKIE, '', {
      maxAge: 0,
      httpOnly: true,
      expires: new Date(0),
      ...policy,
    })
  )
}

function setOidcPendingCookie(req, res, { token, expiresAt, appUrl }) {
  const policy = cookiePolicy(req, appUrl)
  const maxAge = Math.max(0, Math.floor((expiresAt - Date.now()) / 1000))
  appendCookie(
    res,
    serializeCookie(OIDC_PENDING_COOKIE, token, {
      maxAge,
      httpOnly: true,
      ...policy,
    })
  )
}

function clearOidcPendingCookie(req, res, appUrl) {
  const policy = cookiePolicy(req, appUrl)
  appendCookie(
    res,
    serializeCookie(OIDC_PENDING_COOKIE, '', {
      maxAge: 0,
      httpOnly: true,
      expires: new Date(0),
      ...policy,
    })
  )
}

function readOidcPendingToken(req) {
  const cookies = parseCookies(req.headers.cookie)
  return cookies[OIDC_PENDING_COOKIE] || ''
}

function readSessionToken(req) {
  const authorization = req.headers.authorization || ''
  if (typeof authorization === 'string' && authorization.startsWith('Bearer '))
    return { token: authorization.slice(7), via: 'bearer' }
  const cookies = parseCookies(req.headers.cookie)
  if (cookies[SESSION_COOKIE]) return { token: cookies[SESSION_COOKIE], via: 'cookie' }
  return { token: undefined, via: null }
}

function mutatingMethod(method) {
  return !['GET', 'HEAD', 'OPTIONS'].includes(String(method || 'GET').toUpperCase())
}

function readCsrfHeader(req) {
  const value = req.headers[CSRF_HEADER]
  return typeof value === 'string' ? value : ''
}

function wantsBearerTransport(req) {
  return String(req.headers[BEARER_TRANSPORT_HEADER] || '').toLowerCase() === 'bearer'
}

function sessionTokenFromSetCookie(header) {
  const cookies = Array.isArray(header) ? header : header ? [header] : []
  for (const cookie of cookies) {
    const match = /(?:^|,\s*)enterprise_session=([^;]+)/.exec(String(cookie))
    if (match) {
      try {
        return decodeURIComponent(match[1])
      } catch {
        return match[1]
      }
    }
  }
  return undefined
}

function clientAddress(req) {
  return typeof req.ip === 'string' && req.ip ? req.ip : req.socket?.remoteAddress || ''
}

function clientUserAgent(req) {
  const value = req.headers['user-agent']
  return typeof value === 'string' ? value.slice(0, 512) : ''
}

module.exports = {
  SESSION_COOKIE,
  OIDC_PENDING_COOKIE,
  CSRF_HEADER,
  parseCookies,
  setSessionCookies,
  clearSessionCookies,
  setOidcPendingCookie,
  clearOidcPendingCookie,
  readOidcPendingToken,
  readSessionToken,
  mutatingMethod,
  readCsrfHeader,
  wantsBearerTransport,
  sessionTokenFromSetCookie,
  clientAddress,
  clientUserAgent,
}
