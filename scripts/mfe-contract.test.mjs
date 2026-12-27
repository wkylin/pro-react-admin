import assert from 'node:assert/strict'
import { test } from 'node:test'
import { readFileSync } from 'node:fs'
import { getMfeSharedDependencies, hasCompleteMfeSharedDependencies } from '../config/mfe-contract.mjs'

const packageJson = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'))
const shared = getMfeSharedDependencies(packageJson.dependencies)

test('federation contract shares language context and rejects outdated or incompatible manifests', () => {
  assert.ok(shared.i18next)
  assert.ok(shared['react-i18next'])
  assert.equal(hasCompleteMfeSharedDependencies({ ...shared }, shared), true)
  const previous = { ...shared }
  delete previous.i18next
  delete previous['react-i18next']
  assert.equal(hasCompleteMfeSharedDependencies(previous, shared), false)
  assert.equal(hasCompleteMfeSharedDependencies(shared, previous), false)
  assert.equal(hasCompleteMfeSharedDependencies({ ...shared, 'react-i18next': '^1.0.0' }, shared), false)
})
