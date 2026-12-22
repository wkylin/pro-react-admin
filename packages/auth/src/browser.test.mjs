import assert from 'node:assert/strict'
import fs from 'node:fs'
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

async function loadModule(entryPoint, outfileName) {
  const outfile = path.join(packageRoot, 'node_modules/.cache/auth-browser-test', outfileName)
  fs.mkdirSync(path.dirname(outfile), { recursive: true })
  await build({
    absWorkingDir: packageRoot,
    entryPoints: [entryPoint],
    outfile,
    bundle: true,
    format: 'cjs',
    platform: 'node',
    jsx: 'automatic',
    alias: {
      '@pro-react-admin/data/browser': path.resolve(packageRoot, '../data/src/browser.ts'),
      '@pro-react-admin/data': path.resolve(packageRoot, '../data/src/index.ts'),
    },
    loader: { '.json': 'json' },
    define: {
      __APP_ENV__: '{}',
      __APP_ENTERPRISE__: 'false',
    },
    external: ['react', 'react-dom', 'react/jsx-runtime', 'react-router-dom', 'axios', 'qs', 'crypto-js', 'jsencrypt'],
  })
  return createRequire(outfile)(outfile)
}

test('auth default export stays isomorphic and browser export adds session helpers', async () => {
  const indexPath = path.join(sourceRoot, 'index.ts')
  const browserPath = path.join(sourceRoot, 'browser.ts')
  assert.equal(fs.existsSync(indexPath), true, 'packages/auth/src/index.ts must exist')
  assert.equal(fs.existsSync(browserPath), true, 'packages/auth/src/browser.ts must exist')

  const indexSource = fs.readFileSync(indexPath, 'utf8')
  assert.equal(indexSource.includes('readStoredToken'), false)
  assert.match(indexSource, /\bpermits\b/)

  const auth = await loadModule('src/index.ts', 'index.cjs')
  assert.equal(typeof auth.permits, 'function')
  assert.equal(auth.readStoredToken, undefined)

  // Only the browser entry needs browser storage; keep the default-entry check above isomorphic.
  const previousStorage = Object.getOwnPropertyDescriptor(globalThis, 'localStorage')
  const data = new Map([['test_account_passwords', 'obsolete']])
  const storage = {
    get length() {
      return data.size
    },
    key: (index) => [...data.keys()][index] ?? null,
    getItem: (key) => data.get(String(key)) ?? null,
    setItem: (key, value) => {
      data.set(String(key), String(value))
    },
    removeItem: (key) => {
      data.delete(String(key))
    },
    clear: () => data.clear(),
  }
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: storage })
  try {
    const browser = await loadModule('src/browser.ts', 'browser.cjs')
    assert.equal(typeof browser.readStoredToken, 'function')
    assert.equal(typeof browser.usePermission, 'function')
    assert.equal(browser.authService.getState().isAuthenticated, false)
    assert.equal(browser.permissionService.getSnapshot().permissions, null)
    assert.equal(storage.getItem('test_account_passwords'), null)
  } finally {
    if (previousStorage) Object.defineProperty(globalThis, 'localStorage', previousStorage)
    else delete globalThis.localStorage
  }
})

test('packages/auth default export does not import React pages', () => {
  const indexSource = fs.readFileSync(path.join(sourceRoot, 'index.ts'), 'utf8')
  assert.equal(/from ['"]react['"]|from ['"].*browser/.test(indexSource), false)
})

test('packages/auth/src does not import app-shell', () => {
  const forbidden = walk(sourceRoot).filter((filePath) => {
    if (
      !/\.(?:[cm]?[jt]sx?)$/.test(filePath) ||
      filePath.endsWith('.test.mjs') ||
      filePath.endsWith('.test.ts') ||
      filePath.endsWith('.test.tsx')
    ) {
      return false
    }
    const source = fs.readFileSync(filePath, 'utf8')
    return /@pro-react-admin\/app-shell/.test(source)
  })
  assert.deepEqual(forbidden, [])
})
