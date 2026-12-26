const express = require('express')
const { isIP } = require('node:net')
const { normalizeSearchOptions, searchTavily, TavilySearchError } = require('./tavily-search.cjs')

/** Public, quota-limited search; no enterprise principal or credentials are issued. */
function createDemoTavilyRouter({ env = process.env, charge, search = searchTavily }) {
  const router = express.Router()
  router.use((_req, res, next) => {
    res.setHeader('Cache-Control', 'no-store')
    next()
  })
  router.post(
    '/tavily-search',
    (req, res, next) => {
      if (env.TAVILY_DEMO_ENABLED !== 'true' || !env.TAVILY_API_KEY?.trim())
        return res.status(503).json({ error: 'tavily_not_configured' })
      if (req.headers.origin !== 'https://pro-react-admin.vercel.app')
        return res.status(403).json({ error: 'forbidden' })
      if (!req.is('application/json')) return res.status(415).json({ error: 'invalid_search_options' })
      const length = req.headers['content-length']
      if (typeof length !== 'string' || !/^\d+$/.test(length))
        return res.status(411).json({ error: 'invalid_search_options' })
      if (Number(length) > 8192) return res.status(413).json({ error: 'invalid_search_options' })
      return next()
    },
    express.json({ limit: '8kb' }),
    async (req, res) => {
      const address = req.headers['x-vercel-forwarded-for']
      if (typeof address !== 'string' || !isIP(address)) return res.status(503).json({ error: 'tavily_unavailable' })
      let options
      try {
        // Vercel's Node request helper may supply a pre-parsed body, in which
        // case Express's parser does not necessarily enforce its byte limit.
        if (Buffer.byteLength(JSON.stringify(req.body) || '', 'utf8') > 8192)
          return res.status(413).json({ error: 'invalid_search_options' })
        options = normalizeSearchOptions(req.body)
        if (
          options.search_depth !== 'basic' ||
          options.max_results > 5 ||
          options.include_answer === 'advanced' ||
          options.include_raw_content !== false ||
          options.include_images
        )
          return res.status(400).json({ error: 'invalid_search_options' })
      } catch (error) {
        if (error instanceof TavilySearchError) return res.status(error.status).json({ error: error.code })
        return res.status(400).json({ error: 'invalid_search_options' })
      }
      try {
        await charge(address)
      } catch (error) {
        if (error?.code === 'tavily_quota_exceeded') return res.status(429).json({ error: 'tavily_quota_exceeded' })
        if (error?.code === 'login_rate_limited') {
          res.setHeader('Retry-After', '600')
          return res.status(429).json({ error: 'search_rate_limited' })
        }
        return res.status(503).json({ error: 'tavily_unavailable' })
      }
      try {
        return res.json(await search({ ...options, apiKey: env.TAVILY_API_KEY }))
      } catch (error) {
        if (error instanceof TavilySearchError) return res.status(error.status).json({ error: error.code })
        return res.status(502).json({ error: 'tavily_unavailable' })
      }
    }
  )
  router.use((error, _req, res, _next) => {
    if (error?.type === 'entity.too.large') return res.status(413).json({ error: 'invalid_search_options' })
    if (error?.type === 'entity.parse.failed') return res.status(400).json({ error: 'invalid_search_options' })
    return res.status(503).json({ error: 'tavily_unavailable' })
  })
  return router
}

module.exports = { createDemoTavilyRouter }
