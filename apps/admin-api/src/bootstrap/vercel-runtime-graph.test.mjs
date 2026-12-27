import assert from 'node:assert/strict'
import { mkdtempSync, mkdirSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { spawnSync } from 'node:child_process'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'
import { prepareRuntimeGraph } from '../../../admin-api-vercel/scripts/runtime-graph.mjs'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../../../..')

test('Vercel runtime dependency graph loads from a clean generated directory', (t) => {
  const outputRoot = mkdtempSync(join(tmpdir(), 'enterprise-vercel-runtime-'))
  t.after(() => rmSync(outputRoot, { recursive: true, force: true }))
  const result = prepareRuntimeGraph({ root, outputRoot })
  for (const file of [
    'server/src/enterprise/operations2027.mjs',
    'server/src/enterprise/department-hierarchy.mjs',
    'server/src/enterprise/mfe-workflow-schema.mjs',
    'server/src/enterprise/mfe-workflow.mjs',
    'server/src/enterprise/control-ops.mjs',
    'server/src/enterprise/directory-ops.mjs',
  ])
    assert.ok(result.generated.includes(file), `${file} must be generated`)
  assert.ok(result.sources.includes('server/src/enterprise/router.cjs'))
  assert.ok(result.sources.includes('server/src/enterprise/http-session.cjs'))

  writeFileSync(join(outputRoot, 'package.json'), '{"type":"module"}')
  for (const workspace of ['server', 'apps/admin-api']) {
    const dir = join(outputRoot, workspace)
    mkdirSync(dir, { recursive: true })
    symlinkSync(join(root, workspace, 'node_modules'), join(dir, 'node_modules'), 'dir')
  }
  const entry = join(outputRoot, 'apps/admin-api/src/bootstrap/vercel.mjs')
  const stream = join(outputRoot, 'apps/admin-api/src/transport/vercel/resource-stream.mjs')
  const check = spawnSync(
    process.execPath,
    ['--input-type=module', '-e', 'await import(process.argv[1]); await import(process.argv[2])', entry, stream],
    {
      encoding: 'utf8',
      timeout: 15_000,
    }
  )
  assert.equal(check.status, 0, check.stderr || check.error?.message)
})

test('Vercel runtime preparation rejects a missing source even if a stale generated module exists', (t) => {
  const root = mkdtempSync(join(tmpdir(), 'enterprise-vercel-source-'))
  const outputRoot = mkdtempSync(join(tmpdir(), 'enterprise-vercel-output-'))
  t.after(() => {
    rmSync(root, { recursive: true, force: true })
    rmSync(outputRoot, { recursive: true, force: true })
  })
  writeFileSync(join(root, 'entry.mts'), "import './missing.mts'\n")
  writeFileSync(join(root, 'missing.mjs'), 'export {}\n')
  assert.throws(() => prepareRuntimeGraph({ root, outputRoot, entries: ['entry.mts'] }), /Missing runtime source/)
})
