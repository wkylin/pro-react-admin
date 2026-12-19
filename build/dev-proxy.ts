import type { ProxyOptions } from 'vite'

export function createDevProxy(env: Record<string, string | undefined>): Record<string, ProxyOptions> {
  const localApi = `http://127.0.0.1:${env.TRACKING_API_PORT || 5200}`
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
            message: '企业 API 未响应。请运行 pnpm --filter @pro-react-admin/admin-api dev 与 pnpm --filter @pro-react-admin/admin dev，并打开终端输出的地址。',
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
      target: env.TRACKING_API_TARGET || localApi,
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
            JSON.stringify({ error: 'tracking_api_unavailable', message: '请分别启动前端应用和 pnpm --filter @pro-react-admin/admin-api dev。' })
          )
        })
      },
    },
    '/api/demo/github': { target: localApi, changeOrigin: true },
  }
}
