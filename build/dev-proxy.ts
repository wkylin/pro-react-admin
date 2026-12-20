import type { Plugin, ProxyOptions } from 'vite'
import { createTrackingStatusMiddleware, resolveDevApiTarget, resolveTrackingApiTarget } from './dev-tracking-status.js'

export function createDevTrackingStatusPlugin(env: Record<string, string | undefined>): Plugin {
  const middleware = createTrackingStatusMiddleware(env)
  return {
    name: 'pra-dev-tracking-status',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use(middleware)
    },
  }
}

export function createDevProxy(env: Record<string, string | undefined>): Record<string, ProxyOptions> {
  const localApi = resolveDevApiTarget(env)
  const api: ProxyOptions = {
    target: env.ENTERPRISE_API_TARGET || localApi,
    changeOrigin: true,
    ws: true,
    configure(proxy) {
      proxy.on('error', (_error, _request, response) => {
        if (!('writeHead' in response)) return response.destroy()
        if (response.headersSent) return response.end()
        response.writeHead(502, { 'Cache-Control': 'no-store', 'Content-Type': 'application/json; charset=utf-8' })
        response.end(
          JSON.stringify({
            error: 'enterprise_api_unavailable',
            message:
              '企业 API 未响应。请运行 pnpm --filter @pro-react-admin/admin-api dev 与 pnpm --filter @pro-react-admin/admin dev，并打开终端输出的地址。',
          })
        )
      })
    },
  }
  return {
    ...Object.fromEntries(
      ['/api/auth', '/api/admin', '/api/permissions', '/api/roles', '/api/events', '/api/ai'].map((route) => [
        route,
        api,
      ])
    ),
    '/api/tracking': {
      target: resolveTrackingApiTarget(env),
      changeOrigin: true,
      configure(proxy) {
        proxy.on('proxyReq', (request) => {
          if (env.TRACKING_ADMIN_TOKEN) request.setHeader('X-API-Key', env.TRACKING_ADMIN_TOKEN)
        })
        proxy.on('error', (_error, _request, response) => {
          if (!('writeHead' in response)) return response.destroy()
          if (response.headersSent) return response.end()
          response.writeHead(502, { 'Cache-Control': 'no-store', 'Content-Type': 'application/json; charset=utf-8' })
          response.end(
            JSON.stringify({
              error: 'tracking_api_unavailable',
              message: '请分别启动前端应用和 pnpm --filter @pro-react-admin/admin-api dev。',
            })
          )
        })
      },
    },
    '/api/demo/github': { target: localApi, changeOrigin: true },
  }
}
