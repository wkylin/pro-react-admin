import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { generateKeyPairSync, createSign } from 'node:crypto'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { createRequire } from 'node:module'
import { EnterpriseStore } from './store.mts'
import { EnterpriseService } from './service.mts'
import { createEnterpriseRouter } from './router.cjs'

const require = createRequire(import.meta.url)
const express = require('express')
const adminPassword = 'Integration-password-42'

async function startIdp() {
  const { publicKey, privateKey } = generateKeyPairSync('rsa', { modulusLength: 2048 })
  const jwk = { ...publicKey.export({ format: 'jwk' }), kid: 'test', use: 'sig', alg: 'RS256' }
  let issuer = ''
  let nonce = ''
  let subject = 'idp-subject-1'
  let email = 'admin@example.com'
  const server = createServer(async (req, res) => {
    const url = new URL(req.url || '/', issuer)
    if (url.pathname === '/.well-known/openid-configuration') {
      res.setHeader('content-type', 'application/json')
      res.end(
        JSON.stringify({
          issuer,
          authorization_endpoint: `${issuer}/authorize`,
          token_endpoint: `${issuer}/token`,
          jwks_uri: `${issuer}/jwks`,
        })
      )
      return
    }
    if (url.pathname === '/jwks') {
      res.setHeader('content-type', 'application/json')
      res.end(JSON.stringify({ keys: [jwk] }))
      return
    }
    if (url.pathname === '/token' && req.method === 'POST') {
      const chunks = []
      for await (const chunk of req) chunks.push(chunk)
      const header = Buffer.from(JSON.stringify({ alg: 'RS256', kid: 'test' })).toString('base64url')
      const payload = Buffer.from(
        JSON.stringify({
          iss: issuer,
          aud: 'admin-client',
          sub: subject,
          email,
          nonce,
          exp: Math.floor(Date.now() / 1000) + 300,
        })
      ).toString('base64url')
      const signer = createSign('RSA-SHA256')
      signer.update(`${header}.${payload}`)
      res.setHeader('content-type', 'application/json')
      res.end(
        JSON.stringify({
          id_token: `${header}.${payload}.${signer.sign(privateKey).toString('base64url')}`,
          token_type: 'Bearer',
        })
      )
      return
    }
    res.statusCode = 404
    res.end()
  })
  await new Promise((resolve, reject) => {
    server.listen(0, '127.0.0.1', (error) => (error ? reject(error) : resolve()))
  })
  issuer = `http://127.0.0.1:${server.address().port}`
  return {
    issuer,
    setNonce(value) {
      nonce = value
    },
    setSubject(value) {
      subject = value
    },
    setEmail(value) {
      email = value
    },
    close: () => new Promise((resolve, reject) => server.close((error) => (error ? reject(error) : resolve()))),
  }
}

async function fixture(t, oidcEnv) {
  const directory = await mkdtemp(path.join(tmpdir(), 'pro-admin-oidc-'))
  const store = new EnterpriseStore(path.join(directory, 'business.sqlite'))
  let server
  t.after(async () => {
    if (server) await new Promise((resolve, reject) => server.close((error) => (error ? reject(error) : resolve())))
    store.close()
    await rm(directory, { recursive: true, force: true })
  })
  const service = new EnterpriseService(store, { oidcEnv })
  await service.bootstrap({
    tenantId: 'alpha',
    tenantName: 'Alpha',
    name: 'Admin A',
    email: 'admin@example.com',
    password: adminPassword,
  })
  const app = express()
  app.use(express.json())
  app.use('/api', createEnterpriseRouter(service))
  app.use((error, _req, res, _next) => {
    void _next
    res.status(error.status || 500).json({ error: error.code || 'internal_error', message: error.message })
  })
  server = await new Promise((resolve, reject) => {
    const listening = app.listen(0, '127.0.0.1', (error) => (error ? reject(error) : resolve(listening)))
    listening.once('error', reject)
  })
  const base = `http://127.0.0.1:${server.address().port}/api`
  async function request(method, endpoint, token, body) {
    const response = await fetch(base + endpoint, {
      method,
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        'X-Session-Transport': 'bearer',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    })
    return {
      status: response.status,
      body: response.status === 204 ? undefined : await response.json(),
    }
  }
  return { request, service, store }
}

test('OIDC stays disabled without configuration and does not start a login', async (t) => {
  const f = await fixture(t, {})
  const status = await f.request('GET', '/auth/oidc')
  assert.equal(status.status, 200)
  assert.equal(status.body.enabled, false)
  const start = await f.request('POST', '/auth/oidc/start', undefined, { tenantId: 'alpha' })
  assert.equal(start.status, 404)
  assert.equal(start.body.error, 'oidc_disabled')
})

test('OIDC login requires an existing issuer/subject binding and never merges by email', async (t) => {
  const idp = await startIdp()
  t.after(() => idp.close())
  const f = await fixture(t, {
    OIDC_ISSUER: idp.issuer,
    OIDC_CLIENT_ID: 'admin-client',
    OIDC_REDIRECT_URI: 'http://127.0.0.1:5200/api/auth/oidc/callback',
    OIDC_APP_URL: 'http://127.0.0.1:8080',
  })
  const status = await f.request('GET', '/auth/oidc')
  assert.equal(status.body.enabled, true)

  const unboundStart = await f.request('POST', '/auth/oidc/start', undefined, { tenantId: 'alpha' })
  assert.equal(unboundStart.status, 200)
  const unboundUrl = new URL(unboundStart.body.authorizationUrl)
  idp.setNonce(unboundUrl.searchParams.get('nonce'))
  idp.setEmail('admin@example.com')
  idp.setSubject('unbound-subject')
  const unbound = await f.request('POST', '/auth/oidc/callback', undefined, {
    code: 'code-1',
    state: unboundUrl.searchParams.get('state'),
  })
  assert.equal(unbound.status, 401)
  assert.equal(unbound.body.error, 'oidc_unbound')
  assert.equal(f.store.one('SELECT COUNT(*) AS total FROM users WHERE tenant_id=?', 'alpha').total, 1)

  const login = await f.request('POST', '/auth/login', undefined, {
    tenantId: 'alpha',
    email: 'admin@example.com',
    password: adminPassword,
  })
  assert.equal(login.status, 200)
  const bind = await f.request('POST', '/auth/oidc/bind', login.body.token, { password: adminPassword })
  assert.equal(bind.status, 200)
  const bindUrl = new URL(bind.body.authorizationUrl)
  idp.setNonce(bindUrl.searchParams.get('nonce'))
  idp.setSubject('bound-subject')
  const bound = await f.request('POST', '/auth/oidc/callback', login.body.token, {
    code: 'code-2',
    state: bindUrl.searchParams.get('state'),
  })
  assert.equal(bound.status, 200)
  assert.equal(bound.body.bound, true)

  const start = await f.request('POST', '/auth/oidc/start', undefined, { tenantId: 'alpha' })
  const authUrl = new URL(start.body.authorizationUrl)
  idp.setNonce(authUrl.searchParams.get('nonce'))
  const session = await f.request('POST', '/auth/oidc/callback', undefined, {
    code: 'code-3',
    state: authUrl.searchParams.get('state'),
  })
  assert.equal(session.status, 200)
  assert.equal(typeof session.body.token, 'string')
  assert.equal(session.body.user.email, 'admin@example.com')
  const current = await f.request('GET', '/auth/session', session.body.token)
  assert.equal(current.status, 200)
  assert.equal(typeof current.body.expiresAt, 'number')
  assert.equal(current.body.token, undefined)

  idp.setSubject('collision-subject')
  idp.setEmail('admin@example.com')
  const collisionStart = await f.request('POST', '/auth/oidc/start', undefined, { tenantId: 'alpha' })
  const collisionUrl = new URL(collisionStart.body.authorizationUrl)
  idp.setNonce(collisionUrl.searchParams.get('nonce'))
  const collision = await f.request('POST', '/auth/oidc/callback', undefined, {
    code: 'code-4',
    state: collisionUrl.searchParams.get('state'),
  })
  assert.equal(collision.status, 401)
  assert.equal(collision.body.error, 'oidc_unbound')
  assert.equal(f.store.one('SELECT COUNT(*) AS total FROM identity_bindings').total, 1)
})
