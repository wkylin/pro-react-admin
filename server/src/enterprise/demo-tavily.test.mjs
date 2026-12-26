import assert from 'node:assert/strict'
import { test } from 'node:test'
import express from 'express'
import { createDemoTavilyRouter } from './demo-tavily.cjs'

test('public search validates inputs and fails closed before calling Tavily', async (t) => {
  const env = { TAVILY_DEMO_ENABLED: 'true', TAVILY_API_KEY: 'private-test-key' }
  let calls = 0
  let charge = async () => {}
  const app = express()
  app.use(
    '/api/demo',
    createDemoTavilyRouter({
      env,
      charge: (ip) => charge(ip),
      search: async () => {
        calls++
        return { answer: 'ok', results: [] }
      },
    })
  )
  const server = app.listen(0)
  await new Promise((resolve) => server.once('listening', resolve))
  t.after(() => new Promise((resolve) => server.close(resolve)))
  const url = `http://127.0.0.1:${server.address().port}/api/demo/tavily-search`
  const send = (body, headers = {}) =>
    fetch(url, {
      method: 'POST',
      headers: {
        origin: 'https://pro-react-admin.vercel.app',
        'x-vercel-forwarded-for': '198.51.100.1',
        'content-type': 'application/json',
        ...headers,
      },
      body: JSON.stringify(body),
    })
  assert.equal((await send({ query: 'hello' })).status, 200)
  assert.equal(calls, 1)
  assert.equal((await send({ query: 'hello', search_depth: 'advanced' })).status, 400)
  assert.equal((await send({ query: 'hello', include_images: true })).status, 400)
  assert.equal((await send({ query: 'hello', unexpected: true })).status, 400)
  assert.equal((await send({ query: 'hello' }, { origin: 'https://other.example' })).status, 403)
  assert.equal((await send({ query: 'hello' }, { 'x-vercel-forwarded-for': 'not-an-ip' })).status, 503)
  assert.equal((await send({ query: 'hello' }, { 'content-type': 'text/plain' })).status, 415)
  assert.equal((await send({ query: 'x'.repeat(9000) })).status, 413)
  assert.equal(
    (
      await fetch(url, {
        method: 'POST',
        headers: { origin: 'https://pro-react-admin.vercel.app', 'content-type': 'application/json' },
        body: '{',
      })
    ).status,
    400
  )
  charge = async () => {
    throw new Error('database unavailable')
  }
  assert.equal((await send({ query: 'hello' })).status, 503)
  charge = async () => {
    throw Object.assign(new Error(), { code: 'login_rate_limited' })
  }
  assert.equal((await send({ query: 'hello' })).status, 429)
  charge = async () => {
    throw Object.assign(new Error(), { code: 'tavily_quota_exceeded' })
  }
  const quota = await send({ query: 'hello' })
  assert.equal(quota.status, 429)
  assert.equal((await quota.json()).error, 'tavily_quota_exceeded')
  env.TAVILY_DEMO_ENABLED = 'false'
  assert.equal((await send({ query: 'hello' })).status, 503)
  assert.equal(calls, 1)
})

test('rejects oversized pre-parsed bodies even when the advertised length is small', async (t) => {
  let calls = 0
  const app = express()
  app.use(express.json({ limit: '32kb' }))
  app.use((req, _res, next) => {
    // Simulate an adapter that has already parsed the body and supplies metadata.
    req.headers['content-length'] = '100'
    next()
  })
  app.use(
    '/api/demo',
    createDemoTavilyRouter({
      env: { TAVILY_DEMO_ENABLED: 'true', TAVILY_API_KEY: 'private-test-key' },
      charge: async () => {
        calls++
      },
    })
  )
  const server = app.listen(0)
  await new Promise((resolve) => server.once('listening', resolve))
  t.after(() => new Promise((resolve) => server.close(resolve)))
  const response = await fetch(`http://127.0.0.1:${server.address().port}/api/demo/tavily-search`, {
    method: 'POST',
    headers: {
      origin: 'https://pro-react-admin.vercel.app',
      'x-vercel-forwarded-for': '198.51.100.1',
      'content-type': 'application/json',
    },
    body: JSON.stringify({ query: 'a', include_domains: ['x'.repeat(9000)] }),
  })
  assert.equal(response.status, 413)
  assert.equal(calls, 0)
})
