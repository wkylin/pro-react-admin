import { spawnSync } from 'node:child_process'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { test } from 'node:test'
import assert from 'node:assert/strict'

test('Vite budget checks the selected entry and fails closed on missing or oversized statistics', (t) => {
  const dir = mkdtempSync(path.join(tmpdir(), 'vite-budget-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  const file = path.join(dir, 'stats.json')
  const stats = { project: 'admin', assets: [{ name: 'app.js', gzipSize: 100 }], initialAssets: ['app.js'] }
  const write = () => writeFileSync(file, JSON.stringify(stats))
  const run = () =>
    spawnSync(process.execPath, ['scripts/check-vite-bundle-budget.mjs', 'admin', file], { encoding: 'utf8' })
  write()
  assert.equal(run().status, 0)
  stats.assets[0].gzipSize = 10_000_000
  write()
  assert.equal(run().status, 1)
  delete stats.assets[0].gzipSize
  write()
  assert.notEqual(run().status, 0)
  stats.project = 'showcase'
  write()
  assert.notEqual(run().status, 0)
})
