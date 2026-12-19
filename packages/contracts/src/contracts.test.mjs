import assert from 'node:assert/strict'
import test from 'node:test'
import {
  MODULE_CONTRACT_VERSION,
  assertListQuery,
  isApiEnvelope,
  isListResult,
  isSupportedModuleContract,
  unwrapApiEnvelope,
} from './index.ts'

test('assertListQuery validates page, pageSize, and sort order', () => {
  assert.doesNotThrow(() => assertListQuery({ page: 1, pageSize: 20, order: 'asc' }))
  assert.throws(() => assertListQuery({ page: 0, pageSize: 20 }), /Invalid pagination/)
  assert.throws(() => assertListQuery({ page: 1, pageSize: 201 }), /Invalid pagination/)
  assert.throws(() => assertListQuery({ page: 1, pageSize: 20, order: 'up' }), /Invalid sort order/)
})

test('isListResult verifies structured list payloads', () => {
  assert.equal(isListResult({ items: [{ id: '1' }], total: 1 }), true)
  assert.equal(isListResult({ items: [], total: -1 }), false)
  assert.equal(isListResult({ items: 'bad', total: 0 }), false)
})

test('API envelope helpers detect and unwrap {code, data} payloads', () => {
  const wrapped = { code: 0, data: { id: 'u1' } }
  assert.equal(isApiEnvelope(wrapped), true)
  assert.deepEqual(unwrapApiEnvelope(wrapped), { id: 'u1' })
  assert.deepEqual(unwrapApiEnvelope({ id: 'u2' }), { id: 'u2' })
})

test('module contract check enforces contractVersion 2', () => {
  assert.equal(
    isSupportedModuleContract({
      id: 'administration',
      contractVersion: MODULE_CONTRACT_VERSION,
      version: '1.0.0',
      capabilities: ['routes'],
    }),
    true
  )
  assert.equal(
    isSupportedModuleContract({ id: 'legacy', contractVersion: 1, version: '1.0.0', capabilities: [] }),
    false
  )
})
