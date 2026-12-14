import test from 'node:test'
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { databaseLockPath } from './database-lock.mts'
import { EnterpriseStore } from './store.mts'

function processIsAlive(pid) {
  try {
    process.kill(pid, 0)
    return true
  } catch (error) {
    return error?.code !== 'ESRCH'
  }
}

test('a lock left by a stopped process is replaced on the next open', async (t) => {
  const directory = mkdtempSync(path.join(tmpdir(), 'pro-admin-db-stale-lock-'))
  t.after(() => rmSync(directory, { recursive: true, force: true }))
  const database = path.join(directory, 'business.sqlite')
  const starter = new EnterpriseStore(database)
  starter.close()

  const holder = spawn(process.execPath, ['-e', 'process.exit(0)'], { stdio: 'ignore' })
  const deadPid = await new Promise((resolve, reject) => {
    holder.once('exit', () => resolve(holder.pid))
    holder.once('error', reject)
  })
  assert.equal(processIsAlive(deadPid), false)
  const lockPath = databaseLockPath(database)
  writeFileSync(
    lockPath,
    JSON.stringify({ pid: deadPid, token: 'stale-token', startedAt: new Date().toISOString() }),
    { mode: 0o600 }
  )

  const reopened = new EnterpriseStore(database)
  try {
    const current = JSON.parse(readFileSync(lockPath, 'utf8'))
    assert.equal(current.pid, process.pid)
    assert.notEqual(current.token, 'stale-token')
  } finally {
    reopened.close()
  }
  assert.equal(existsSync(lockPath), false)
})
