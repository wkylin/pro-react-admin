import test from 'node:test'
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { readdir, readFile } from 'node:fs/promises'
import { createServer } from 'node:net'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { chromium } from '@playwright/test'

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const adminLockDir = path.join(repoRoot, 'node_modules/.vite/admin-standalone-development/lock')

async function readOriginHtml(origin) {
  try {
    const response = await fetch(origin, { redirect: 'manual' })
    return await response.text()
  } catch {
    return ''
  }
}

async function isAdminOrigin(origin) {
  const html = await readOriginHtml(origin)
  return html.includes('apps/admin/src/index.tsx')
}

function isProcessAlive(pid) {
  try {
    process.kill(pid, 0)
    return true
  } catch {
    return false
  }
}

async function readAdminLockOrigin() {
  let files
  try {
    files = await readdir(adminLockDir)
  } catch {
    return null
  }

  for (const file of files) {
    if (!file.endsWith('.json')) continue
    try {
      const record = JSON.parse(await readFile(path.join(adminLockDir, file), 'utf8'))
      const localUrl = record?.urls?.local?.[0]
      if (record?.command !== 'dev' || !Number.isInteger(record?.pid) || !isProcessAlive(record.pid)) continue
      if (typeof localUrl !== 'string' || localUrl.length === 0) continue
      const origin = new URL(localUrl).origin
      if (await isAdminOrigin(origin)) return origin
    } catch {
      // Ignore a stale or partial Vite lock and keep looking.
    }
  }

  return null
}

async function allocatePort() {
  return await new Promise((resolve, reject) => {
    const server = createServer()
    server.listen(0, '127.0.0.1', () => {
      const address = server.address()
      const port = typeof address === 'object' && address ? address.port : 0
      server.close((error) => (error ? reject(error) : resolve(port)))
    })
    server.on('error', reject)
  })
}

async function waitForOrigin(origin, timeoutMs) {
  const started = Date.now()
  while (Date.now() - started < timeoutMs) {
    if (await isAdminOrigin(origin)) return
    await new Promise((resolve) => setTimeout(resolve, 500))
  }
  throw new Error(`Timed out waiting for admin at ${origin}`)
}

function stopProcess(child) {
  if (!child?.pid) return
  try {
    process.kill(-child.pid, 'SIGTERM')
  } catch {
    child.kill('SIGTERM')
  }
}

test('admin independent start renders the tenant sign-in page', async () => {
  let child
  let browser
  let adminUrl = process.env.ADMIN_DEV_URL

  try {
    if (!adminUrl) {
      const existingAdminOrigin = await readAdminLockOrigin()
      const defaultOrigin = 'http://127.0.0.1:8080'
      if (existingAdminOrigin) {
        adminUrl = `${existingAdminOrigin}/#/signin`
      } else if (await isAdminOrigin(defaultOrigin)) {
        adminUrl = `${defaultOrigin}/#/signin`
      } else {
        const port = await allocatePort()
        const origin = `http://127.0.0.1:${port}`
        child = spawn('pnpm', ['--filter', '@pro-react-admin/admin', 'dev'], {
          cwd: repoRoot,
          env: { ...process.env, REACT_APP_USE_MOCK: 'false', PORT: String(port) },
          detached: true,
          stdio: 'ignore',
        })
        await waitForOrigin(origin, 120000)
        adminUrl = `${origin}/#/signin`
      }
    }

    browser = await chromium.launch({ headless: true })
    const page = await browser.newPage({ locale: 'en-US' })
    const pageErrors = []
    page.on('pageerror', (error) => pageErrors.push(error.message))

    await page.goto(adminUrl, { waitUntil: 'domcontentloaded' })
    const signInHeading = page.getByRole('heading', { name: 'Sign in to your workspace' })
    await signInHeading.waitFor({ timeout: 15000 })
    assert.equal(
      pageErrors.some((message) => message.includes("Cannot access 'Layout' before initialization")),
      false
    )
    assert.equal(await signInHeading.isVisible(), true)
  } finally {
    await browser?.close()
    stopProcess(child)
  }
})
