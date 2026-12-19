import assert from 'node:assert/strict'
import { test } from 'node:test'
import { scanUiCopy } from './check-hardcoded-copy.mjs'

test('scans migrated admin source with repository-relative file keys', () => {
  const report = scanUiCopy()

  assert.ok(report.byFile['apps/admin/src/features/sales/SalesOverview.tsx'])
  assert.ok(Object.keys(report.byFile).some((file) => file.startsWith('packages/app-shell/src/')))
  assert.ok(Object.keys(report.byFile).some((file) => file.startsWith('apps/showcase/src/')))
  assert.ok(!Object.keys(report.byFile).some((file) => file.startsWith('src/')))
})

test('accepts an individual source root while keeping paths repository-relative', () => {
  const report = scanUiCopy('apps/admin/src')

  assert.ok(report.byFile['apps/admin/src/features/sales/SalesOverview.tsx'])
  assert.ok(!Object.keys(report.byFile).some((file) => file.startsWith('src/')))
})
