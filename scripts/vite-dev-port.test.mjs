import assert from 'node:assert/strict'
import net from 'node:net'
import test from 'node:test'
import { findAvailablePort, resolveDevPort } from '../build/vite/dev-port.mjs'

function listen(port) {
  return new Promise((resolve, reject) => {
    const server = net.createServer()
    server.once('error', reject)
    server.listen(port, '0.0.0.0', () => resolve(server))
  })
}

function close(server) {
  return new Promise((resolve, reject) => {
    server.close((error) => (error ? reject(error) : resolve()))
  })
}

test('findAvailablePort upgrades past an occupied start port', async () => {
  const start = await findAvailablePort(18080)
  const server = await listen(start)
  try {
    const next = await findAvailablePort(start)
    assert.equal(next > start, true)
    assert.equal(next <= 65535, true)
  } finally {
    await close(server)
  }
})

test('findAvailablePort skips reserved ports', async () => {
  const start = await findAvailablePort(18180)
  const reserved = start + 1
  const next = await findAvailablePort(start, { reserved: [start, reserved] })
  assert.equal(next >= reserved + 1, true)
})

test('resolveDevPort keeps the port already held by the current process', async () => {
  const start = await findAvailablePort(18280)
  const server = await listen(start)
  try {
    const resolved = await resolveDevPort(start)
    assert.equal(resolved, start)
    const restarted = await resolveDevPort(start - 1)
    assert.equal(restarted, start)
  } finally {
    await close(server)
  }
})

test('resolveDevPort reuses a cached port across config reloads', async () => {
  const start = await findAvailablePort(18380)
  const cached = start + 3
  const resolved = await resolveDevPort(start, { cached })
  assert.equal(resolved, cached)
})
