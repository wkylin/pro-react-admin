import test from 'node:test'
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { createServer } from 'node:net'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { chromium } from '@playwright/test'

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')

async function isReachable(origin) {
  try {
    const response = await fetch(origin, { redirect: 'manual' })
    return response.status > 0
  } catch {
    return false
  }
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
    if (await isReachable(origin)) return
    await new Promise((resolve) => setTimeout(resolve, 500))
  }
  throw new Error(`Timed out waiting for ${origin}`)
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
      const defaultOrigin = 'http://127.0.0.1:8080'
      if (await isReachable(defaultOrigin)) {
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
    const page = await browser.newPage()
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
