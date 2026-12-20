import net from 'node:net'

/** @param {Record<string, string | undefined>} env */
export function resolveDevApiTarget(env) {
  return `http://127.0.0.1:${env.TRACKING_API_PORT || 5200}`
}

/** @param {Record<string, string | undefined>} env */
export function resolveTrackingApiTarget(env) {
  return env.TRACKING_API_TARGET || resolveDevApiTarget(env)
}

/**
 * @param {string} target
 * @param {number} [timeout]
 * @returns {Promise<boolean>}
 */
export function probeApiTarget(target, timeout = 400) {
  return new Promise((resolve) => {
    let url
    try {
      url = new URL(target)
    } catch {
      resolve(false)
      return
    }
    const port = Number(url.port || (url.protocol === 'https:' ? 443 : 80))
    if (!url.hostname || !Number.isInteger(port) || port < 1 || port > 65535) {
      resolve(false)
      return
    }
    const socket = net.createConnection({ host: url.hostname.replace(/^\[|\]$/g, ''), port })
    let settled = false
    const finish = (available) => {
      if (settled) return
      settled = true
      socket.destroy()
      resolve(available)
    }
    socket.setTimeout(timeout)
    socket.once('connect', () => finish(true))
    socket.once('timeout', () => finish(false))
    socket.once('error', () => finish(false))
  })
}

/**
 * Same-origin probe so the showcase dev tracker can skip sending when the local
 * API is not running, without triggering repeated Vite/Webpack proxy errors.
 * @param {Record<string, string | undefined>} env
 */
export function createTrackingStatusMiddleware(env) {
  const target = resolveTrackingApiTarget(env)
  return async function devTrackingStatusMiddleware(request, response, next) {
    const pathname = (request.url || '').split('?')[0]
    if (pathname !== '/__pra/tracking-status') {
      next()
      return
    }
    const available = await probeApiTarget(target)
    response.statusCode = 200
    response.setHeader('Cache-Control', 'no-store')
    response.setHeader('Content-Type', 'application/json; charset=utf-8')
    response.end(JSON.stringify({ available }))
  }
}
