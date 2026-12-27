const express = require('express')
const { randomUUID } = require('node:crypto')
const process = require('node:process')
const { AbortController } = globalThis
const { normalizeSearchOptions, searchTavily, TavilySearchError } = require('./tavily-search.cjs')
const { AssistantError, completeChat, normalizeChatRequest, resolveAssistantConfig } = require('../assistant/chat.cjs')
const { loadAssistantKnowledge } = require('../assistant/knowledge.cjs')
const { retrieveFoundation } = require('../assistant/retrieve.cjs')
const { enterpriseRequestContext } = require('./request-context.cjs')
const {
  setSessionCookies,
  clearSessionCookies,
  setOidcPendingCookie,
  clearOidcPendingCookie,
  readOidcPendingToken,
  readSessionToken,
  mutatingMethod,
  readCsrfHeader,
  wantsBearerTransport,
  clientAddress,
  clientUserAgent,
} = require('./http-session.cjs')

/**
 * HTTP owns transport/rate limits. Domain code owns authorization and transactions.
 * @param {any} service
 * @param {{ loginLimit?: number, loginLimiter?: (clientKey: string, limit: number) => Promise<void>, searchLimit?: number, searchLimiter?: (clientKey: string, limit: number) => Promise<void>, assistantLimit?: number, assistantLimiter?: (clientKey: string, limit: number) => Promise<void>, tavilyFetch?: typeof globalThis.fetch, assistantFetch?: typeof globalThis.fetch, assistantEnv?: NodeJS.ProcessEnv, events?: any, businessErrorClass?: typeof import('./domain.mts').BusinessError, requestLogger?: { info: (entry: string) => void, error: (entry: string) => void } }} [options]
 */
function createEnterpriseRouter(
  service,
  {
    loginLimit = 20,
    loginLimiter,
    searchLimit = 20,
    searchLimiter,
    assistantLimit = 20,
    assistantLimiter,
    tavilyFetch = globalThis.fetch,
    assistantFetch = globalThis.fetch,
    assistantEnv = process.env,
    events,
    businessErrorClass,
    requestLogger = globalThis.console,
  } = {}
) {
  const BusinessError = businessErrorClass ?? require('./domain.mts').BusinessError
  if (
    !Number.isInteger(loginLimit) ||
    loginLimit < 1 ||
    !Number.isInteger(searchLimit) ||
    searchLimit < 1 ||
    !Number.isInteger(assistantLimit) ||
    assistantLimit < 1
  )
    throw new Error('Invalid request limit')
  const router = express.Router()
  const buckets = new Map()
  const searchBuckets = new Map()
  const assistantBuckets = new Map()
  const chargeSearchLimit = async (principal) => {
    const clientKey = `tavily:${principal.tenantId}:${principal.principalId}`
    if (searchLimiter) {
      try {
        await searchLimiter(clientKey, searchLimit)
        return 0
      } catch (error) {
        if (error?.code === 'login_rate_limited') return 600
        throw error
      }
    }

    const now = Date.now()
    for (const [key, bucket] of searchBuckets) if (bucket.until <= now) searchBuckets.delete(key)
    let bucket = searchBuckets.get(clientKey)
    if (!bucket && searchBuckets.size >= 10_000) {
      const oldestKey = searchBuckets.keys().next().value
      if (oldestKey !== undefined) searchBuckets.delete(oldestKey)
    }
    if (!bucket || bucket.until <= now) {
      bucket = { until: now + 600_000, count: 0 }
      searchBuckets.set(clientKey, bucket)
    }
    bucket.count += 1
    return bucket.count > searchLimit ? Math.max(1, Math.ceil((bucket.until - now) / 1000)) : 0
  }
  const chargeAssistantLimit = async (principal) => {
    const clientKey = `assistant:${principal.tenantId}:${principal.principalId}`
    if (assistantLimiter) {
      try {
        await assistantLimiter(clientKey, assistantLimit)
        return 0
      } catch (error) {
        if (error?.code === 'login_rate_limited') return 60
        throw error
      }
    }

    const now = Date.now()
    for (const [key, bucket] of assistantBuckets) if (bucket.until <= now) assistantBuckets.delete(key)
    let bucket = assistantBuckets.get(clientKey)
    if (!bucket && assistantBuckets.size >= 10_000) {
      const oldestKey = assistantBuckets.keys().next().value
      if (oldestKey !== undefined) assistantBuckets.delete(oldestKey)
    }
    if (!bucket || bucket.until <= now) {
      bucket = { until: now + 60_000, count: 0 }
      assistantBuckets.set(clientKey, bucket)
    }
    bucket.count += 1
    return bucket.count > assistantLimit ? Math.max(1, Math.ceil((bucket.until - now) / 1000)) : 0
  }
  const hasAnyPermission = (permissions, codes) =>
    permissions.some((permission) => codes.includes(permission) || permission === '*:*')
  const writeSse = (res, event, data) => {
    res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`)
  }
  router.use((req, res, next) => {
    res.setHeader('Cache-Control', 'no-store')
    const suppliedId = req.headers['x-request-id']
    const validId =
      typeof suppliedId === 'string' &&
      suppliedId.length >= 8 &&
      suppliedId.length <= 128 &&
      !/[^A-Za-z0-9._-]/.test(suppliedId)
    const requestId = validId ? suppliedId : randomUUID()
    req.requestId = requestId
    res.setHeader('X-Request-ID', requestId)
    const startedAt = Date.now()
    const baseUrl = req.baseUrl
    res.once('finish', () => {
      requestLogger.info(
        JSON.stringify({
          event: 'enterprise_http',
          requestId,
          method: req.method,
          route: typeof req.route?.path === 'string' ? `${baseUrl}${req.route.path}` : `${baseUrl}/unmatched`,
          status: res.statusCode,
          durationMs: Date.now() - startedAt,
        })
      )
    })
    next()
  })
  router.use((req, _res, next) => {
    enterpriseRequestContext.run(
      {
        requestId: req.requestId,
        ipAddress: clientAddress(req),
        userAgent: clientUserAgent(req),
      },
      next
    )
  })
  const presentLogin = (req, res, result) => {
    if (!result || result.totpRequired || typeof result.token !== 'string') return res.json(result)
    if (wantsBearerTransport(req)) return res.json(result)
    setSessionCookies(req, res, { token: result.token, expiresAt: result.expiresAt, appUrl: result.appUrl })
    const { token: _token, appUrl: _appUrl, pendingToken: _pending, ...publicResult } = result
    return res.json(publicResult)
  }
  const oidcAppUrl = (result) => (typeof result?.appUrl === 'string' ? result.appUrl : service.oidcStatus?.().appUrl)
  const finishOidcCallback = async (req, res, payload) => {
    const session = readSessionToken(req)
    const result = await service.completeOidc(payload, session.token)
    const appUrl = oidcAppUrl(result)
    const wantsJson = wantsBearerTransport(req) || String(req.headers.accept || '').includes('application/json')
    if (result?.totpRequired) {
      if (wantsJson) return res.json({ totpRequired: true, pendingToken: result.pendingToken })
      setOidcPendingCookie(req, res, {
        token: result.pendingToken,
        expiresAt: result.expiresAt,
        appUrl,
      })
      return res.redirect(`${appUrl}/#/signin?oidcTotp=1`)
    }
    if (result?.bound) {
      if (wantsJson) return res.json({ bound: true })
      return res.redirect(`${appUrl}/#/account/security?oidc=bound`)
    }
    if (wantsJson) return presentLogin(req, res, result)
    setSessionCookies(req, res, { token: result.token, expiresAt: result.expiresAt, appUrl })
    return res.redirect(`${appUrl}/#/`)
  }
  const presentSession = (req, res, result) => {
    if (wantsBearerTransport(req) || readSessionToken(req).via === 'bearer') return res.json(result)
    if (result?.token) setSessionCookies(req, res, { token: result.token, expiresAt: result.expiresAt })
    const { token: _token, ...publicResult } = result
    return res.json(publicResult)
  }
  router.post('/auth/login', async (req, res) => {
    if (loginLimiter) {
      await loginLimiter(req.ip || 'unknown', loginLimit)
      return presentLogin(req, res, await service.login(req.body))
    }
    const now = Date.now()
    for (const [key, bucket] of buckets) if (bucket.until <= now) buckets.delete(key)
    const key = req.ip
    if (!buckets.has(key) && buckets.size >= 10_000) return res.status(429).json({ message: 'login_rate_limited' })
    const bucket = buckets.get(key) || { until: now + 600_000, count: 0 }
    buckets.set(key, bucket)
    if (++bucket.count > loginLimit) {
      res.setHeader('Retry-After', Math.ceil((bucket.until - now) / 1000))
      return res.status(429).json({ message: 'login_rate_limited' })
    }
    presentLogin(req, res, await service.login(req.body))
  })
  router.post('/auth/password-resets', async (req, res) => {
    const clientKey = `password-reset:${req.ip || 'unknown'}`
    if (loginLimiter) {
      await loginLimiter(clientKey, loginLimit)
      return res.json(await service.requestPasswordReset(req.body))
    }
    const now = Date.now()
    for (const [key, bucket] of buckets) if (bucket.until <= now) buckets.delete(key)
    if (!buckets.has(clientKey) && buckets.size >= 10_000)
      return res.status(429).json({ message: 'login_rate_limited' })
    const bucket = buckets.get(clientKey) || { until: now + 600_000, count: 0 }
    buckets.set(clientKey, bucket)
    if (++bucket.count > loginLimit) {
      res.setHeader('Retry-After', Math.ceil((bucket.until - now) / 1000))
      return res.status(429).json({ message: 'login_rate_limited' })
    }
    res.json(await service.requestPasswordReset(req.body))
  })
  router.get('/auth/oidc', (_req, res) => {
    res.json(service.oidcStatus ? service.oidcStatus() : { enabled: false, appUrl: null })
  })
  router.post('/auth/oidc/start', async (req, res) => {
    res.json(await service.beginOidcLogin(req.body))
  })
  router.get('/auth/oidc/callback', async (req, res) => {
    try {
      await finishOidcCallback(req, res, { code: req.query.code, state: req.query.state })
    } catch (error) {
      const appUrl = service.oidcStatus?.().appUrl
      if (appUrl && !(wantsBearerTransport(req) || String(req.headers.accept || '').includes('application/json'))) {
        const code = error && typeof error === 'object' && 'code' in error ? String(error.code) : 'oidc_failed'
        return res.redirect(`${appUrl}/#/signin?oidc=error&code=${encodeURIComponent(code)}`)
      }
      throw error
    }
  })
  router.post('/auth/oidc/callback', async (req, res) => {
    await finishOidcCallback(req, res, req.body)
  })
  router.post('/auth/oidc/totp', async (req, res) => {
    const result = await service.completeOidcTotp(req.body, readOidcPendingToken(req))
    clearOidcPendingCookie(req, res, result.appUrl)
    presentLogin(req, res, result)
  })
  router.get('/auth/invitations/preview', async (req, res) => {
    res.json(await service.previewInvitation(String(req.query.tenantId || ''), String(req.query.token || '')))
  })
  router.post('/auth/invitations/accept', async (req, res) => {
    if (loginLimiter) await loginLimiter(`invite:${req.ip || 'unknown'}`, loginLimit)
    res.status(201).json(await service.acceptInvitation(req.body))
  })
  const scimTenant = async (req) => service.authenticateScim(req.headers.authorization)
  router.get('/scim/v2/Users', async (req, res) => {
    const scim = await scimTenant(req)
    res.json(await service.listScimUsers(scim.tenantId))
  })
  router.get('/scim/v2/Users/:id', async (req, res) => {
    const scim = await scimTenant(req)
    res.json(await service.getScimUser(scim.tenantId, req.params.id))
  })
  router.post('/scim/v2/Users', async (req, res) => {
    const scim = await scimTenant(req)
    res.status(201).json(await service.createScimUser(scim.tenantId, req.body))
  })
  router.patch('/scim/v2/Users/:id', async (req, res) => {
    const scim = await scimTenant(req)
    res.json(await service.patchScimUser(scim.tenantId, req.params.id, req.body))
  })
  router.get('/scim/v2/Groups', async (req, res) => {
    const scim = await scimTenant(req)
    res.json(await service.listScimGroups(scim.tenantId))
  })
  router.post('/scim/v2/Groups', async (req, res) => {
    const scim = await scimTenant(req)
    res.status(201).json(await service.createScimGroup(scim.tenantId, req.body))
  })
  router.patch('/scim/v2/Groups/:id', async (req, res) => {
    const scim = await scimTenant(req)
    res.json(await service.patchScimGroup(scim.tenantId, req.params.id, req.body))
  })
  router.use(
    [
      '/auth/session',
      '/auth/sessions',
      '/auth/password',
      '/auth/totp',
      '/auth/oidc',
      '/permissions/current',
      '/roles',
      '/admin',
      '/events/ticket',
      '/events/poll',
      '/ai',
    ],
    async (req, _res, next) => {
      const session = readSessionToken(req)
      req.sessionTransport = session.via
      req.principal = await service.authenticate(session.token, req.headers['x-tenant-id'])
      if (session.via === 'cookie' && mutatingMethod(req.method))
        await service.assertCsrf(req.principal, readCsrfHeader(req))
      next()
    }
  )
  router.use((req, res, next) => {
    res.on('finish', () => {
      if (mutatingMethod(req.method) && typeof service.flushAuditWebhooks === 'function')
        void Promise.resolve(service.flushAuditWebhooks()).catch(() => undefined)
    })
    next()
  })
  router.post('/auth/password', async (req, res) => {
    res.json(await service.changeOwnPassword(req.principal, req.body))
  })
  router.post('/auth/session/unlock', async (req, res) => {
    res.json(await service.unlockSession(req.principal, req.body))
  })
  router.get('/auth/session', async (req, res) => {
    const presented = readCsrfHeader(req)
    const csrfToken =
      typeof service.csrfMatches === 'function' && service.csrfMatches(req.principal, presented)
        ? presented
        : await service.rotateCsrf(req.principal)
    const expiresAt = await service.sessionExpiresAt(req.principal)
    res.json({
      tenantId: req.principal.tenantId,
      user: req.principal.user,
      sessionId: req.principal.sessionId,
      csrfToken,
      expiresAt,
    })
  })
  router.get('/auth/sessions', async (req, res) => res.json(await service.listSessions(req.principal)))
  router.delete('/auth/sessions/:id', async (req, res) => {
    await service.revokeSession(req.principal, req.params.id)
    if (req.params.id === req.principal.sessionId) clearSessionCookies(req, res)
    res.status(204).end()
  })
  router.post('/auth/session/refresh', async (req, res) => {
    presentSession(req, res, await service.refreshSession(req.principal))
  })
  router.get('/auth/session/tenants', async (req, res) => res.json(await service.listTenants(req.principal)))
  router.post('/auth/session/tenant', async (req, res) => res.json(await service.switchTenant(req.principal, req.body)))
  router.delete('/auth/session', async (req, res) => {
    await service.logout(req.principal)
    clearSessionCookies(req, res)
    res.status(204).end()
  })
  router.get('/auth/totp', async (req, res) => res.json(await service.totpStatus(req.principal)))
  router.post('/auth/totp/setup', async (req, res) => res.json(await service.beginTotp(req.principal, req.body)))
  router.post('/auth/totp/confirm', async (req, res) => res.json(await service.confirmTotp(req.principal, req.body)))
  router.post('/auth/totp/disable', async (req, res) => res.json(await service.disableTotp(req.principal, req.body)))
  router.post('/auth/totp/recovery', async (req, res) =>
    res.json(await service.rotateTotpRecoveryCodes(req.principal, req.body))
  )
  router.get('/auth/oidc/bindings', async (req, res) => res.json(await service.listOidcBindings(req.principal)))
  router.post('/auth/oidc/bind', async (req, res) => res.json(await service.beginOidcBind(req.principal, req.body)))
  router.post('/auth/oidc/unbind', async (req, res) => res.json(await service.unbindOidc(req.principal, req.body)))
  router.get('/permissions/current', async (req, res) => res.json(await service.permissions(req.principal)))
  router.post('/ai/tavily-search', async (req, res) => {
    let options
    try {
      options = normalizeSearchOptions(req.body)
    } catch (error) {
      if (error instanceof TavilySearchError) return res.status(error.status).json({ error: error.code })
      throw error
    }

    const permissionState = await service.permissions(req.principal)
    const permissions = Array.isArray(permissionState?.permissions) ? permissionState.permissions : []
    if (!permissions.some((permission) => ['ai-workbench:read', 'ai-workbench:*', '*:*'].includes(permission)))
      return res.status(403).json({ error: 'forbidden' })
    const apiKey = process.env.TAVILY_API_KEY
    if (!apiKey?.trim()) return res.status(503).json({ error: 'tavily_not_configured' })

    let retryAfter
    try {
      retryAfter = await chargeSearchLimit(req.principal)
    } catch (error) {
      if (error?.code !== 'login_rate_limited') throw error
      retryAfter = 600
    }
    if (retryAfter) {
      res.setHeader('Retry-After', retryAfter)
      return res.status(429).json({ error: 'search_rate_limited' })
    }

    const upstreamController = new AbortController()
    const abortUpstream = () => {
      if (!res.writableEnded) upstreamController.abort()
    }
    req.once('aborted', abortUpstream)
    res.once('close', abortUpstream)
    try {
      const result = await searchTavily({
        ...options,
        apiKey,
        signal: upstreamController.signal,
        fetchImpl: tavilyFetch,
      })
      res.vary('Accept')
      if (req.accepts(['text/event-stream', 'application/json']) === 'application/json') return res.json(result)
      const answer = result.answer || result.results.find((item) => item.content)?.content || '没有找到相关网页。'
      const escapeLabel = (value) =>
        String(value)
          .replace(/[\r\n]+/g, ' ')
          .replace(/[\\[\]]/g, (character) => `\\${character}`)
      const sources = result.results
        .map(
          (item, index) =>
            `${index + 1}. [${escapeLabel(item.title)}](<${item.url}>)${item.publishedDate ? ` · ${item.publishedDate}` : ''}`
        )
        .join('\n')
      const content = sources ? `${answer}\n\n来源\n${sources}` : `${answer}\n\n没有找到可引用的相关网页。`

      res.status(200)
      res.setHeader('Content-Type', 'text/event-stream; charset=utf-8')
      res.setHeader('Cache-Control', 'no-store')
      res.end(`data: ${JSON.stringify({ content, done: true })}\n\n`)
    } catch (error) {
      if (req.aborted || res.destroyed || error?.code === 'search_cancelled') return
      if (error instanceof TavilySearchError) return res.status(error.status).json({ error: error.code })
      throw error
    } finally {
      req.off('aborted', abortUpstream)
      res.off('close', abortUpstream)
    }
  })
  router.post('/ai/assistant/chat', async (req, res) => {
    let request
    try {
      request = normalizeChatRequest(req.body)
    } catch (error) {
      if (error instanceof AssistantError) return res.status(error.status).json({ error: error.code })
      throw error
    }

    const permissionState = await service.permissions(req.principal)
    const permissions = Array.isArray(permissionState?.permissions) ? permissionState.permissions : []
    if (!hasAnyPermission(permissions, ['assistant:read', 'assistant:*']))
      return res.status(403).json({ error: 'forbidden' })
    if (!resolveAssistantConfig(assistantEnv).configured)
      return res.status(503).json({ error: 'assistant_not_configured' })

    let retryAfter
    try {
      retryAfter = await chargeAssistantLimit(req.principal)
    } catch (error) {
      if (error?.code !== 'login_rate_limited') throw error
      retryAfter = 60
    }
    if (retryAfter) {
      res.setHeader('Retry-After', retryAfter)
      return res.status(429).json({ error: 'assistant_rate_limited' })
    }

    const knowledge = loadAssistantKnowledge()
    const retrieval = retrieveFoundation(request.question, knowledge, request)
    const citations = retrieval.sections.map((section) => section.id)
    try {
      await service.beginAssistantAudit(req.principal, {
        id: req.requestId,
        questionSummary: Array.from(request.question).slice(0, 120).join(''),
        citations,
      })
    } catch (error) {
      requestLogger.error(
        JSON.stringify({
          event: 'assistant_audit_start_failed',
          requestId: req.requestId,
          errorName: typeof error?.name === 'string' ? error.name : 'Error',
        })
      )
      return res.status(500).json({ error: 'assistant_audit_failed' })
    }

    const wantsJson = req.accepts(['text/event-stream', 'application/json']) === 'application/json'
    const upstreamController = new AbortController()
    const abortUpstream = () => {
      if (!res.writableEnded) upstreamController.abort()
    }
    req.once('aborted', abortUpstream)
    res.once('close', abortUpstream)
    let sseStarted = false
    const finishAudit = async (status, errorCode) => {
      try {
        await service.finishAssistantAudit(req.principal, { id: req.requestId, status, errorCode })
      } catch (error) {
        requestLogger.error(
          JSON.stringify({
            event: 'assistant_audit_finish_failed',
            requestId: req.requestId,
            errorName: typeof error?.name === 'string' ? error.name : 'Error',
          })
        )
        throw error
      }
    }
    try {
      if (!wantsJson) {
        res.status(200)
        res.setHeader('Content-Type', 'text/event-stream; charset=utf-8')
        res.setHeader('Cache-Control', 'no-store')
        sseStarted = true
      }
      const result = await completeChat({
        request,
        env: assistantEnv,
        fetchImpl: assistantFetch,
        signal: upstreamController.signal,
        stream: !wantsJson,
        onEvent: wantsJson ? undefined : (event, data) => writeSse(res, event, data),
        knowledge,
      })
      try {
        await finishAudit('completed')
      } catch {
        if (sseStarted) {
          writeSse(res, 'error', { error: 'assistant_audit_failed' })
          return res.end()
        }
        return res.status(500).json({ error: 'assistant_audit_failed' })
      }
      if (wantsJson)
        return res.json({
          answer: result.answer,
          citations: result.citations,
          commands: result.commands,
          reading: result.reading,
        })
      return res.end()
    } catch (error) {
      const cancelled = req.aborted || res.destroyed || error?.code === 'assistant_cancelled'
      try {
        await finishAudit(cancelled ? 'cancelled' : 'failed', cancelled ? 'assistant_cancelled' : error?.code)
      } catch {
        if (sseStarted) {
          writeSse(res, 'error', { error: 'assistant_audit_failed' })
          return res.end()
        }
      }
      if (cancelled) return
      if (sseStarted) {
        writeSse(res, 'error', { error: error instanceof AssistantError ? error.code : 'assistant_unavailable' })
        return res.end()
      }
      if (error instanceof AssistantError) return res.status(error.status).json({ error: error.code })
      throw error
    } finally {
      req.off('aborted', abortUpstream)
      res.off('close', abortUpstream)
    }
  })
  router.get('/admin/assistant-audit', async (req, res) =>
    res.json(await service.listAssistantAudit(req.principal, req.query))
  )
  router.get('/roles', async (req, res) =>
    res.json((await service.list(req.principal, 'roles', { page: 1, pageSize: 200 })).items)
  )
  router.post('/events/ticket', async (req, res) => {
    if (!events && !service.issueEventTicket) return res.status(503).json({ error: 'events_not_configured' })
    // Older browser bundles still connect to /api/events; keep them on polling during rollout.
    if (!events && req.headers['x-event-transport'] !== 'resource-stream-v1')
      return res.status(503).json({ error: 'events_not_configured' })
    res.setHeader('Pragma', 'no-cache')
    res.setHeader('Expires', '0')
    res.status(201).json(events ? events.issueTicket(req.principal) : await service.issueEventTicket(req.principal))
  })
  router.get('/events/poll', async (req, res) => {
    if (!service.pollEvents) return res.status(503).json({ error: 'events_not_configured' })
    res.json(await service.pollEvents(req.principal, req.query.cursor))
  })
  const publishMutation = (principal, resource) => {
    if (!events) return
    events.publish(principal.tenantId, resource)
    events.publish(principal.tenantId, 'audit')
  }
  router.get('/admin/tenants', async (req, res) => res.json(await service.listManagedTenants(req.principal, req.query)))
  router.get('/admin/tenants/:id', async (req, res) =>
    res.json(await service.getManagedTenant(req.principal, req.params.id))
  )
  router.post('/admin/tenants', async (req, res) => {
    const result = await service.createManagedTenant(req.principal, req.body)
    if (events) events.publish(req.principal.tenantId, 'audit')
    res.status(201).json(result)
  })
  router.patch('/admin/tenants/:id', async (req, res) => {
    const result = await service.updateManagedTenant(req.principal, req.params.id, req.body)
    if (events) events.publish(req.principal.tenantId, 'audit')
    res.json(result)
  })
  router.delete('/admin/tenants/:id', async (req, res) => {
    await service.removeManagedTenant(req.principal, req.params.id)
    if (events) events.publish(req.principal.tenantId, 'audit')
    res.status(204).end()
  })
  router.get('/admin/access-governance', async (req, res) => res.json(await service.governance(req.principal)))
  router.post('/admin/access-requests/preview', async (req, res) =>
    res.json(await service.previewAccess(req.principal, req.body))
  )
  router.get('/admin/access-requests', async (req, res) =>
    res.json(await service.listAccessRequests(req.principal, req.query))
  )
  router.get('/admin/access-requests/:id', async (req, res) =>
    res.json(await service.getAccessRequest(req.principal, req.params.id))
  )
  router.post('/admin/access-requests', async (req, res) => {
    const result = await service.proposeAccess(req.principal, req.body)
    if (events) {
      events.publish(req.principal.tenantId, 'access_requests')
      events.publish(req.principal.tenantId, 'audit')
    }
    res.status(201).json(result)
  })
  router.post('/admin/access-requests/:id/decision', async (req, res) => {
    const result = await service.decideAccess(req.principal, req.params.id, req.body)
    if (result.status === 'approved')
      publishMutation(
        req.principal,
        result.kind === 'role' ? 'roles' : result.kind === 'opportunity' ? 'audit' : 'users'
      )
    else if (events) events.publish(req.principal.tenantId, 'audit')
    if (events) events.publish(req.principal.tenantId, 'access_requests')
    res.json(result)
  })
  router.post('/admin/access-requests/:id/cancel', async (req, res) => {
    const result = await service.cancelAccess(req.principal, req.params.id)
    if (events) {
      events.publish(req.principal.tenantId, 'access_requests')
      events.publish(req.principal.tenantId, 'audit')
    }
    res.json(result)
  })
  router.post('/admin/access-requests/:id/comments', async (req, res) => {
    const result = await service.commentAccess(req.principal, req.params.id, req.body)
    if (events) events.publish(req.principal.tenantId, 'access_requests')
    res.status(201).json(result)
  })
  router.get('/admin/invitations', async (req, res) => res.json(await service.listInvitations(req.principal)))
  router.post('/admin/invitations', async (req, res) => {
    const result = await service.createInvitation(req.principal, req.body)
    if (events) events.publish(req.principal.tenantId, 'audit')
    res.status(201).json(result)
  })
  router.post('/admin/invitations/:id/revoke', async (req, res) => {
    const result = await service.revokeInvitation(req.principal, req.params.id)
    if (events) events.publish(req.principal.tenantId, 'audit')
    res.json(result)
  })
  router.get('/admin/departments', async (req, res) => res.json(await service.listDepartments(req.principal)))
  router.post('/admin/departments', async (req, res) => {
    const result = await service.createDepartment(req.principal, req.body)
    if (events) events.publish(req.principal.tenantId, 'audit')
    res.status(201).json(result)
  })
  router.get('/admin/departments/:id/members', async (req, res) =>
    res.json(await service.listDepartmentMembers(req.principal, req.params.id))
  )
  router.patch('/admin/departments/:id', async (req, res) => {
    const result = await service.updateDepartment(req.principal, req.params.id, req.body)
    if (events) events.publish(req.principal.tenantId, 'audit')
    res.json(result)
  })
  router.delete('/admin/departments/:id', async (req, res) => {
    const result = await service.deleteDepartment(req.principal, req.params.id)
    if (events) events.publish(req.principal.tenantId, 'audit')
    res.json(result)
  })
  router.patch('/admin/users/:id/department', async (req, res) => {
    const result = await service.assignDepartment(req.principal, req.params.id, req.body)
    if (events) events.publish(req.principal.tenantId, 'users')
    res.json(result)
  })
  router.post('/admin/users/:id/offboard', async (req, res) => {
    const result = await service.offboardUser(req.principal, req.params.id, req.body)
    if (events) events.publish(req.principal.tenantId, 'users')
    res.json(result)
  })
  router.post('/admin/users/:id/totp-reset', async (req, res) => {
    const result = await service.resetMemberTotp(req.principal, req.params.id)
    if (events) events.publish(req.principal.tenantId, 'users')
    res.json(result)
  })
  router.get('/admin/audit/integrity', async (req, res) => res.json(await service.verifyAuditChain(req.principal)))
  router.post('/admin/audit/archive', async (req, res) => {
    const result = await service.archiveAudit(req.principal, req.body)
    if (events) events.publish(req.principal.tenantId, 'audit')
    res.json(result)
  })
  router.get('/admin/audit/archives', async (req, res) => res.json(await service.listAuditArchives(req.principal)))
  router.get('/admin/audit/webhook', async (req, res) => res.json(await service.getAuditWebhook(req.principal)))
  router.put('/admin/audit/webhook', async (req, res) => {
    const result = await service.saveAuditWebhook(req.principal, req.body)
    if (events) events.publish(req.principal.tenantId, 'audit')
    res.json(result)
  })
  router.get('/admin/access-requests/:id/attachments/:attachmentId', async (req, res) => {
    res.json(await service.downloadAccessAttachment(req.principal, req.params.id, req.params.attachmentId))
  })
  router.post('/admin/access-requests/:id/attachments', async (req, res) => {
    const result = await service.attachAccess(req.principal, req.params.id, req.body)
    if (events) events.publish(req.principal.tenantId, 'access_requests')
    res.status(201).json(result)
  })
  router.post('/admin/access-requests/:id/transfer', async (req, res) => {
    const result = await service.transferAccess(req.principal, req.params.id, req.body)
    if (events) {
      events.publish(req.principal.tenantId, 'access_requests')
      events.publish(req.principal.tenantId, 'audit')
    }
    res.json(result)
  })
  router.get('/admin/notifications', async (req, res) =>
    res.json(await service.listNotifications(req.principal, req.query))
  )
  router.post('/admin/notifications/read-all', async (req, res) => {
    res.json(await service.markAllNotificationsRead(req.principal))
  })
  router.post('/admin/notifications/:id/read', async (req, res) => {
    res.json(await service.markNotificationRead(req.principal, req.params.id))
  })
  router.delete('/admin/notifications/:id', async (req, res) => {
    await service.removeNotification(req.principal, req.params.id)
    res.status(204).end()
  })
  router.get('/admin/password-resets', async (req, res) =>
    res.json(await service.listPasswordResets(req.principal, req.query))
  )
  router.post('/admin/password-resets/:id/decision', async (req, res) => {
    const result = await service.decidePasswordReset(req.principal, req.params.id, req.body)
    if (result.status === 'approved') publishMutation(req.principal, 'users')
    else if (events) events.publish(req.principal.tenantId, 'audit')
    if (events) events.publish(req.principal.tenantId, 'access_requests')
    res.json(result)
  })
  router.get('/admin/crm/customers/export', async (req, res) => {
    const requestId = req.query.requestId === undefined ? undefined : String(req.query.requestId)
    res.json(await service.exportCustomers(req.principal, requestId))
  })
  router.post('/admin/crm/customers/import', async (req, res) => {
    const result = await service.importCustomers(req.principal, req.body)
    if (events) events.publish(req.principal.tenantId, 'audit')
    res.status(result && result.pending ? 202 : 201).json(result)
  })
  router.get('/admin/crm/transfers', async (req, res) => res.json(await service.listTransferRequests(req.principal)))
  router.post('/admin/crm/transfers/:id/decision', async (req, res) => {
    const result = await service.decideTransferRequest(req.principal, req.params.id, req.body)
    if (events) events.publish(req.principal.tenantId, 'audit')
    res.json(result)
  })
  router.get('/admin/scim', async (req, res) => res.json(await service.getScimStatus(req.principal)))
  router.post('/admin/scim', async (req, res) => {
    const result = await service.issueScimToken(req.principal)
    if (events) events.publish(req.principal.tenantId, 'audit')
    res.status(201).json(result)
  })
  router.delete('/admin/scim', async (req, res) => {
    const result = await service.revokeScimToken(req.principal)
    if (events) events.publish(req.principal.tenantId, 'audit')
    res.json(result)
  })
  router.post('/admin/crm/customers/merge', async (req, res) => {
    const result = await service.mergeCustomers(req.principal, req.body)
    if (events) events.publish(req.principal.tenantId, 'audit')
    res.json(result)
  })
  router.get('/admin/crm/customers/:id/contacts', async (req, res) =>
    res.json(await service.listContacts(req.principal, req.params.id))
  )
  router.post('/admin/crm/customers/:id/contacts', async (req, res) => {
    const result = await service.createContact(req.principal, req.params.id, req.body)
    if (events) events.publish(req.principal.tenantId, 'audit')
    res.status(201).json(result)
  })
  router.get('/admin/crm/customers/:id/tasks', async (req, res) =>
    res.json(await service.listTasks(req.principal, req.params.id))
  )
  router.post('/admin/crm/customers/:id/tasks', async (req, res) => {
    const result = await service.createTask(req.principal, req.params.id, req.body)
    if (events) events.publish(req.principal.tenantId, 'audit')
    res.status(201).json(result)
  })
  router.post('/admin/crm/tasks/:id/complete', async (req, res) => {
    const result = await service.completeTask(req.principal, req.params.id)
    if (events) events.publish(req.principal.tenantId, 'audit')
    res.json(result)
  })
  router.get('/admin/crm/customers/:id/relations', async (req, res) =>
    res.json(await service.listRelations(req.principal, req.params.id))
  )
  router.post('/admin/crm/customers/:id/relations', async (req, res) => {
    const result = await service.createRelation(req.principal, req.params.id, req.body)
    if (events) events.publish(req.principal.tenantId, 'audit')
    res.status(201).json(result)
  })
  for (const resource of ['requirements', 'test-tasks']) {
    const path = `/admin/mfe-workflow/${resource}`
    router.get(path, async (req, res) => res.json(await service.listMfeWorkflow(req.principal, resource)))
    router.get(`${path}/:id`, async (req, res) =>
      res.json(await service.getMfeWorkflow(req.principal, resource, req.params.id))
    )
    router.post(path, async (req, res) => {
      const result =
        resource === 'requirements'
          ? await service.createMfeRequirement(req.principal, req.body)
          : await service.createMfeTestTask(req.principal, req.body)
      if (events) events.publish(req.principal.tenantId, 'audit')
      res.status(201).json(result)
    })
    router.patch(`${path}/:id`, async (req, res) => {
      const result =
        resource === 'requirements'
          ? await service.updateMfeRequirement(req.principal, req.params.id, req.body)
          : await service.completeMfeTestTask(req.principal, req.params.id, req.body)
      if (events) events.publish(req.principal.tenantId, 'audit')
      res.json(result)
    })
  }
  for (const resource of ['customers', 'follow-ups', 'opportunities']) {
    const path = `/admin/crm/${resource}`
    router.get(path, async (req, res) => res.json(await service.listCrm(req.principal, resource, req.query)))
    router.post(path, async (req, res) => {
      const result = await service.writeCrm(req.principal, resource, undefined, req.body)
      if (events) events.publish(req.principal.tenantId, 'audit')
      res.status(201).json(result)
    })
    if (resource === 'follow-ups') continue
    router.get(`${path}/:id`, async (req, res) =>
      res.json(await service.getCrm(req.principal, resource, req.params.id))
    )
    router.patch(`${path}/:id`, async (req, res) => {
      const result = await service.writeCrm(req.principal, resource, req.params.id, req.body)
      if (events) events.publish(req.principal.tenantId, 'audit')
      res.json(result)
    })
  }
  for (const resource of ['users', 'roles', 'audit']) {
    const path = `/admin/${resource}`
    router.get(path, async (req, res) => res.json(await service.list(req.principal, resource, req.query)))
    if (resource === 'audit') {
      router.get(`${path}/export`, async (req, res) => {
        const format = req.query.format === undefined ? 'json' : String(req.query.format)
        if (format !== 'json' && format !== 'csv') {
          return res.status(400).json({ error: 'invalid_format' })
        }
        const exported = await service.exportAudit(req.principal, req.query)
        if (format === 'csv') {
          const columns = [
            'id',
            'at',
            'actor',
            'action',
            'resource',
            'recordId',
            'requestId',
            'principalId',
            'ipAddress',
            'userAgent',
            'outcome',
            'before',
            'after',
          ]
          const cell = (value) => {
            const text = value == null ? '' : typeof value === 'string' ? value : JSON.stringify(value)
            return `"${text.replace(/"/g, '""')}"`
          }
          const csv = [
            columns.join(','),
            ...exported.items.map((row) => columns.map((column) => cell(row[column])).join(',')),
          ].join('\n')
          res.setHeader('Content-Type', 'text/csv; charset=utf-8')
          res.setHeader('Content-Disposition', 'attachment; filename="audit.csv"')
          res.send(csv)
          return
        }
        res.setHeader('Content-Disposition', 'attachment; filename="audit.json"')
        res.json(exported)
      })
    }
    router.get(`${path}/:id`, async (req, res) =>
      res.json(await service.getOne(req.principal, resource, req.params.id))
    )
    if (resource === 'audit') continue
    router.post(path, async (req, res) => {
      const result = await service.write(req.principal, resource, 'create', undefined, req.body)
      publishMutation(req.principal, resource)
      res.status(201).json(result)
    })
    router.patch(`${path}/:id`, async (req, res) => {
      const result = await service.write(req.principal, resource, 'update', req.params.id, req.body)
      publishMutation(req.principal, resource)
      res.json(result)
    })
    router.delete(`${path}/:id`, async (req, res) => {
      await service.write(req.principal, resource, 'delete', req.params.id, undefined)
      publishMutation(req.principal, resource)
      res.status(204).end()
    })
  }
  router.use((error, req, res, _next) => {
    void _next
    if (error instanceof BusinessError) {
      if (error.status === 403 && req.principal && typeof service.auditDenied === 'function') {
        void Promise.resolve(
          service.auditDenied(
            req.principal,
            String(req.method || 'REQUEST').toLowerCase(),
            req.path,
            String(req.params?.id || req.principal.sessionId || req.path || 'unknown')
          )
        ).catch(() => undefined)
      }
      if (error.code === 'totp_rate_limited') res.setHeader('Retry-After', '600')
      return res.status(error.status).json({ error: error.code, message: error.message })
    }
    if (Number.isInteger(error?.status) && error?.code === 'event_ticket_rate_limited') {
      res.setHeader('Retry-After', '60')
      return res.status(error.status).json({ error: error.code })
    }
    requestLogger.error(
      JSON.stringify({
        event: 'enterprise_http_error',
        requestId: req.requestId,
        errorName: typeof error?.name === 'string' ? error.name : 'Error',
      })
    )
    res.status(500).json({ error: 'internal_error', message: '服务端处理失败' })
  })
  return router
}
module.exports = { createEnterpriseRouter }
