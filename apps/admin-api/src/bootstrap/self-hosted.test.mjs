import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import process from 'node:process'
import { createInterface } from 'node:readline'
import test from 'node:test'
import { fileURLToPath } from 'node:url'
import WebSocket from 'ws'
import { migrateEnterpriseDatabase } from '../../../../server/src/enterprise/database-ops.mts'

const bootstrap = fileURLToPath(new URL('./self-hosted.cjs', import.meta.url))

test(
  'interrupting the API with open event sockets releases the database for the next migration',
  {
    skip: process.platform === 'win32',
    timeout: 15_000,
  },
  async (t) => {
    const root = mkdtempSync(join(tmpdir(), 'enterprise-shutdown-'))
    const databasePath = join(root, 'demo.sqlite')
    t.after(() => rmSync(root, { recursive: true, force: true }))
    await migrateEnterpriseDatabase(databasePath)

    const api = spawn(process.execPath, [bootstrap], {
      cwd: import.meta.dirname,
      env: {
        NODE_ENV: 'development',
        TRACKING_API_PORT: '0',
        TRACKING_STORE: 'memory',
        ENTERPRISE_ENABLED: 'true',
        ENTERPRISE_DB_PATH: databasePath,
      },
      stdio: ['ignore', 'pipe', 'inherit'],
    })
    const exited = once(api, 'exit')
    t.after(async () => {
      if (api.exitCode === null && api.signalCode === null) api.kill('SIGKILL')
      await exited
    })
    const output = createInterface({ input: api.stdout })
    const { value: line } = await output[Symbol.asyncIterator]().next()
    const address = line?.match(/Server started on (127\.0\.0\.1:\d+)/)?.[1]
    assert.ok(address, 'API did not start')

    const connect = () => new WebSocket(`ws://${address}/api/events`, 'pro-admin-events-v1')
    const socket = connect()
    const slow = connect()
    t.after(() => {
      socket.terminate()
      slow.terminate()
    })
    await Promise.all([once(socket, 'open'), once(slow, 'open')])
    // Hold one close handshake open while the dev launcher forwards a second interrupt.
    slow.pause()
    const closed = once(socket, 'close')
    api.kill('SIGINT')
    assert.equal((await closed)[0], 1001)
    api.kill('SIGINT')
    slow.resume()
    assert.deepEqual(await exited, [0, null])
    assert.deepEqual((await migrateEnterpriseDatabase(databasePath)).applied, [])
  }
)
