import assert from 'node:assert/strict'
import fs from 'node:fs'
import http from 'node:http'
import path from 'node:path'
import test from 'node:test'
import { createRequire } from 'node:module'
import { fileURLToPath } from 'node:url'
import { build } from 'esbuild'

const packageRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const sourceRoot = path.join(packageRoot, 'src')

function walk(directory) {
  return fs.readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const absolute = path.join(directory, entry.name)
    if (entry.isDirectory()) return walk(absolute)
    return [absolute]
  })
}

async function loadBrowser() {
  const outfile = path.join(packageRoot, 'node_modules/.cache/data-browser-test/browser.cjs')
  fs.mkdirSync(path.dirname(outfile), { recursive: true })
  await build({
    absWorkingDir: packageRoot,
    entryPoints: ['src/browser.ts'],
    outfile,
    bundle: true,
    format: 'cjs',
    platform: 'node',
    jsx: 'automatic',
    external: ['axios', 'qs', 'crypto-js', 'jsencrypt', 'react', 'react-dom', 'react/jsx-runtime'],
  })
  return createRequire(outfile)(outfile)
}

test('data browser runtime injects token and tenant and handles authentication failure', async () => {
  const browser = await loadBrowser()
  assert.equal(typeof browser.configureRequestRuntime, 'function')
  assert.equal(typeof browser.apiClient?.get, 'function')
  assert.equal(typeof browser.fetchClient?.get, 'function')
  assert.equal(typeof browser.useResourceList, 'function')
  assert.equal(typeof browser.useResourceDetail, 'function')
  assert.equal(typeof browser.useResourceMutation, 'function')

  const seen = []
  const failures = []
  const messages = []
  browser.configureRequestRuntime({
    readStoredToken: () => 'session-token',
    readEnterpriseSession: () => ({ token: 'session-token', tenantId: 'demo' }),
    getRequestIdentity: () => ({ token: 'session-token', tenantId: 'demo' }),
    handleAuthenticationFailure: (...args) => {
      failures.push(args)
    },
    showMessage: (type, content) => {
      messages.push({ type, content })
    },
    logger: {
      warn() {},
      info() {},
      error() {},
    },
  })

  const server = http.createServer((request, response) => {
    seen.push({
      authorization: request.headers.authorization,
      tenantId: request.headers['x-tenant-id'],
      url: request.url,
    })
    if (request.url?.startsWith('/api/private')) {
      response.writeHead(401, { 'content-type': 'application/json' })
      response.end(JSON.stringify({ message: 'expired' }))
      return
    }
    response.writeHead(200, { 'content-type': 'application/json' })
    response.end(JSON.stringify({ ok: true }))
  })

  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
  const { port } = server.address()
  const origin = `http://127.0.0.1:${port}`

  try {
    const payload = await browser.apiClient.get(`${origin}/api/public`, {}, { showError: false, addTimestamp: false })
    assert.deepEqual(payload, { ok: true })
    assert.equal(seen[0]?.authorization, undefined)
    assert.equal(seen[0]?.tenantId, 'demo')

    await assert.rejects(() =>
      browser.apiClient.get(`${origin}/api/private`, {}, { showError: true, addTimestamp: false })
    )
    assert.equal(failures.length > 0, true)
    assert.equal(failures[0]?.[0], 401)
    assert.equal(
      messages.some((entry) => entry.type === 'error'),
      true
    )
  } finally {
    await new Promise((resolve, reject) => server.close((error) => (error ? reject(error) : resolve())))
  }
})

test('packages/data/src does not import auth or app-shell', () => {
  const forbidden = walk(sourceRoot).filter((filePath) => {
    if (!/\.(?:[cm]?[jt]sx?)$/.test(filePath) || filePath.endsWith('.test.mjs') || filePath.endsWith('.test.ts')) {
      return false
    }
    const source = fs.readFileSync(filePath, 'utf8')
    return /@pro-react-admin\/auth|@pro-react-admin\/app-shell|@platform\/auth|@auth\b/.test(source)
  })
  assert.deepEqual(forbidden, [])
})
