import { test } from 'node:test'
import assert from 'node:assert/strict'
import express from 'express'
import { createEnterpriseRouter } from './router.cjs'

const { AbortController, DOMException, Response, fetch } = globalThis

class BusinessError extends Error {
  constructor(code, status) {
    super(code)
    this.code = code
    this.status = status
  }
}

function completion(content) {
  return Response.json({ choices: [{ message: { role: 'assistant', content } }] })
}

async function startRouter(
  t,
  {
    permissions = ['assistant:read', 'audit:read'],
    apiKey = 'server-only-assistant-key',
    fetchImpl = async () => completion('分别启动 admin-api 与 admin。'),
    beginFails = false,
    ...routerOptions
  } = {}
) {
  const audits = []
  const authentications = []
  const app = express()
  app.use(express.json())
  app.use(
    '/api',
    createEnterpriseRouter(
      {
        async authenticate(token, tenantId) {
          authentications.push({ token, tenantId })
          if (token !== 'test-session' || (tenantId !== 'alpha' && tenantId !== 'beta'))
            throw new BusinessError('unauthorized', 401)
          return {
            tenantId,
            principalId: `${tenantId}-member`,
            user: { email: `${tenantId}@example.test` },
          }
        },
        async permissions() {
          return { permissions }
        },
        async beginAssistantAudit(principal, entry) {
          if (beginFails) throw new Error('audit unavailable')
          audits.push({ ...entry, tenantId: principal.tenantId, status: 'accepted' })
        },
        async finishAssistantAudit(principal, entry) {
          const row = audits.find((item) => item.id === entry.id && item.tenantId === principal.tenantId)
          if (!row) throw new BusinessError('assistant_audit_failed', 500)
          row.status = entry.status
          row.errorCode = entry.errorCode ?? null
        },
        async listAssistantAudit(principal) {
          if (!permissions.some((permission) => ['audit:read', 'audit:*', '*:*'].includes(permission)))
            throw new BusinessError('forbidden', 403)
          return {
            items: audits.filter((item) => item.tenantId === principal.tenantId),
            total: audits.filter((item) => item.tenantId === principal.tenantId).length,
            page: 1,
            pageSize: 20,
          }
        },
      },
      {
        businessErrorClass: BusinessError,
        assistantFetch: fetchImpl,
        assistantEnv: apiKey
          ? { ASSISTANT_API_KEY: apiKey, ASSISTANT_BASE_URL: 'https://api.x.ai/v1' }
          : { ASSISTANT_BASE_URL: 'https://api.x.ai/v1' },
        requestLogger: { info() {}, error() {} },
        ...routerOptions,
      }
    )
  )
  const server = app.listen(0, '127.0.0.1')
  await new Promise((resolve) => server.once('listening', resolve))
  t.after(async () => {
    server.closeAllConnections()
    await new Promise((resolve) => server.close(resolve))
  })
  const origin = `http://127.0.0.1:${server.address().port}`
  const request = (body, headers = {}, signal, tenant = 'alpha') =>
    fetch(`${origin}/api/ai/assistant/chat`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer test-session',
        'X-Tenant-ID': tenant,
        Accept: 'application/json',
        ...headers,
      },
      body: JSON.stringify(
        body ?? {
          question: '怎么启动企业后台？',
          projectId: 'admin',
          route: '/administration/users',
          authMode: 'enterprise',
          locale: 'zh',
        }
      ),
      signal,
    })
  const audit = (tenant = 'alpha', headers = {}) =>
    fetch(`${origin}/api/admin/assistant-audit?page=1&pageSize=20`, {
      headers: {
        Authorization: 'Bearer test-session',
        'X-Tenant-ID': tenant,
        ...headers,
      },
    })
  return { request, audit, audits, authentications }
}

test('JSON assistant answers cite foundation sections and keep the model key on the server', async (t) => {
  const { request, authentications } = await startRouter(t, {
    fetchImpl: async (url, init) => {
      assert.equal(url, 'https://api.x.ai/v1/chat/completions')
      assert.equal(init.headers.Authorization, 'Bearer server-only-assistant-key')
      const body = JSON.parse(init.body)
      assert.equal(body.model, 'grok-4.7')
      assert.equal(body.stream, false)
      assert.equal(body.temperature, 0.2)
      assert.equal(body.reasoning_effort, 'low')
      assert.equal(body.messages.at(-1).content, '怎么启动企业后台？')
      return completion('分别启动 admin-api 与 admin。[quick-start]')
    },
  })
  const response = await request()
  assert.equal(response.status, 200)
  const payload = await response.json()
  assert.match(payload.answer, /admin-api/)
  assert.ok(payload.citations.some((item) => item.sectionId === 'quick-start' || item.sectionId === 'start-projects'))
  assert.ok(payload.commands.some((command) => command.includes('@pro-react-admin/admin')))
  assert.deepEqual(authentications, [{ token: 'test-session', tenantId: 'alpha' }])
})

test('OIDC questions cite the boundaries section', async (t) => {
  const { request } = await startRouter(t, {
    fetchImpl: async () => completion('当前尚未实现 OIDC。[boundaries]'),
  })
  const response = await request({
    question: '现在能不能接 OIDC？',
    projectId: 'admin',
    route: '/',
    authMode: 'enterprise',
    locale: 'zh',
  })
  const payload = await response.json()
  assert.ok(payload.citations.some((item) => item.sectionId === 'boundaries'))
  assert.match(payload.answer, /尚未实现|OIDC/)
})

test('missing sessions cannot reach the model', async (t) => {
  const { request } = await startRouter(t, { fetchImpl: () => assert.fail('upstream was called') })
  const response = await request(undefined, { Authorization: '' })
  assert.equal(response.status, 401)
  assert.equal((await response.json()).error, 'unauthorized')
})

test('assistant permission and a configured model key are required', async (t) => {
  const denied = await startRouter(t, {
    permissions: ['home:read'],
    fetchImpl: () => assert.fail('upstream was called'),
  })
  const forbidden = await denied.request()
  assert.equal(forbidden.status, 403)
  assert.equal((await forbidden.json()).error, 'forbidden')

  const absent = await startRouter(t, { apiKey: null, fetchImpl: () => assert.fail('upstream was called') })
  const unconfigured = await absent.request()
  assert.equal(unconfigured.status, 503)
  assert.equal((await unconfigured.json()).error, 'assistant_not_configured')
})

test('client model names and oversized history are rejected before the model call', async (t) => {
  let upstreamCalls = 0
  const { request } = await startRouter(t, {
    fetchImpl: async () => {
      upstreamCalls += 1
      return completion('ok')
    },
  })
  const named = await request({
    question: '怎么启动企业后台？',
    projectId: 'admin',
    route: '/',
    authMode: 'enterprise',
    locale: 'zh',
    model: 'client-model',
  })
  assert.equal(named.status, 400)
  assert.equal((await named.json()).error, 'invalid_assistant_request')
  const history = await request({
    question: '继续',
    history: Array.from({ length: 17 }, () => ({ role: 'user', content: '上一问' })),
    projectId: 'admin',
    route: '/',
    authMode: 'enterprise',
    locale: 'zh',
  })
  assert.equal(history.status, 400)
  assert.equal((await history.json()).error, 'invalid_history')
  assert.equal(upstreamCalls, 0)
})

test('assistant rate limits stay separate from search limits', async (t) => {
  const { request } = await startRouter(t, { assistantLimit: 1 })
  assert.equal((await request()).status, 200)
  const limited = await request()
  assert.equal(limited.status, 429)
  assert.equal((await limited.json()).error, 'assistant_rate_limited')
  assert.ok(Number(limited.headers.get('Retry-After')) > 0)
})

test('start audit failure blocks the model call', async (t) => {
  const { request } = await startRouter(t, {
    beginFails: true,
    fetchImpl: () => assert.fail('upstream was called'),
  })
  const response = await request()
  assert.equal(response.status, 500)
  assert.equal((await response.json()).error, 'assistant_audit_failed')
})

test('completed questions can be listed by tenant and stay isolated', async (t) => {
  const started = await startRouter(t)
  assert.equal((await started.request()).status, 200)
  const alpha = await started.audit('alpha')
  assert.equal(alpha.status, 200)
  const alphaBody = await alpha.json()
  assert.equal(alphaBody.items.length, 1)
  assert.equal(alphaBody.items[0].status, 'completed')
  assert.ok(alphaBody.items[0].citations.length > 0)
  const beta = await started.audit('beta')
  assert.equal((await beta.json()).items.length, 0)
})

test('audit listing requires audit permission', async (t) => {
  const started = await startRouter(t, { permissions: ['assistant:read'] })
  assert.equal((await started.request()).status, 200)
  const denied = await started.audit()
  assert.equal(denied.status, 403)
})

test('SSE responses emit citations, tokens, commands and completion', async (t) => {
  const { request } = await startRouter(t, {
    fetchImpl: async (_url, init) => {
      const body = JSON.parse(init.body)
      assert.equal(body.stream, true)
      return new Response(
        [
          'data: {"choices":[{"delta":{"content":"分别启动"}}]}',
          'data: {"choices":[{"delta":{"content":" admin-api 与 admin。"}}]}',
          'data: [DONE]',
          '',
        ].join('\n\n'),
        { headers: { 'Content-Type': 'text/event-stream' } }
      )
    },
  })
  const response = await request(undefined, { Accept: 'text/event-stream' })
  assert.equal(response.status, 200)
  assert.match(response.headers.get('Content-Type'), /text\/event-stream/)
  const body = await response.text()
  assert.match(body, /event: citation/)
  assert.match(body, /event: token/)
  assert.match(body, /分别启动/)
  assert.match(body, /event: command/)
  assert.match(body, /event: done/)
})

test('disconnecting a browser request aborts the injected model fetch', { timeout: 5000 }, async (t) => {
  let started
  let stopped
  const providerStarted = new Promise((resolve) => {
    started = resolve
  })
  const providerStopped = new Promise((resolve) => {
    stopped = resolve
  })
  const { request } = await startRouter(t, {
    fetchImpl: async (_url, init) => {
      started()
      return new Promise((_resolve, reject) =>
        init.signal.addEventListener(
          'abort',
          () => {
            stopped()
            reject(new DOMException('Cancelled', 'AbortError'))
          },
          { once: true }
        )
      )
    },
  })
  const controller = new AbortController()
  const pending = request(undefined, { Accept: 'application/json' }, controller.signal)
  await providerStarted
  controller.abort()
  await assert.rejects(pending, (error) => error.name === 'AbortError')
  await providerStopped
})
