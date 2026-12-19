import { execFileSync } from 'node:child_process'
import portfinder from 'portfinder'

export async function findAvailablePort(start, { reserved = [], host = '0.0.0.0' } = {}) {
  const blocked = new Set(reserved)
  let candidate = start
  while (candidate <= 65535) {
    if (blocked.has(candidate)) {
      candidate += 1
      continue
    }
    const available = await portfinder.getPortPromise({ port: candidate, stopPort: 65535, host })
    if (!blocked.has(available)) return available
    candidate = available + 1
  }
  throw new Error(`No available port from ${start}`)
}

export function currentProcessListenPorts() {
  try {
    const output = execFileSync('lsof', ['-nP', '-a', '-p', String(process.pid), '-iTCP', '-sTCP:LISTEN'], {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
    })
    return [...new Set([...output.matchAll(/:(\d+)\s+\(LISTEN\)/g)].map((match) => Number(match[1])))]
  } catch {
    return []
  }
}

export function currentProcessHoldsPort(port) {
  return currentProcessListenPorts().includes(port)
}

/**
 * @param {number} preferred
 * @param {{ reserved?: number[], host?: string, cached?: string | number }} [options]
 * @returns {Promise<number>}
 */
export async function resolveDevPort(preferred, { reserved = [], host = '0.0.0.0', cached } = {}) {
  const cachedPort = Number(cached)
  if (Number.isInteger(cachedPort) && cachedPort > 0 && cachedPort <= 65535) return cachedPort
  const held = currentProcessListenPorts()
  if (held.includes(preferred)) return preferred
  if (held.length === 1) return held[0]
  return findAvailablePort(preferred, { reserved, host })
}
