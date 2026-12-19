import assert from 'node:assert/strict'
import test from 'node:test'
import {
  evaluateAccessRequirements,
  filterAuthorizedItems,
  hasEffectivePermission,
  permits,
  scopedDecision,
} from './index.ts'

test('permits isolates tenant:* from wildcard *:* and evaluates resource scopes', () => {
  assert.equal(permits(['*:*'], 'users:read'), true)
  assert.equal(permits(['*:*'], 'tenant:update'), false)
  assert.equal(permits(['tenant:*'], 'tenant:update'), true)

  assert.deepEqual(scopedDecision(['user:read'], { user: { mode: 'restricted', ids: ['u1'] } }, 'user:read', 'u2'), {
    allowed: false,
    reason: 'outside_scope',
  })
  assert.deepEqual(scopedDecision(['user:read'], { user: { mode: 'restricted', ids: ['u1'] } }, 'user:read', 'u1'), {
    allowed: true,
    reason: 'allowed',
  })
})

test('hasEffectivePermission never combines grant from one role with scope from another', () => {
  const snapshot = {
    roles: [
      { code: 'reader', permissions: ['user:read'], scopes: { user: { mode: 'deny', ids: [] } } },
      { code: 'editor', permissions: ['audit:read'], scopes: { user: { mode: 'global', ids: [] } } },
    ],
    permissions: ['user:read', 'audit:read'],
  }
  assert.equal(hasEffectivePermission(snapshot, 'user:read'), false)
  assert.equal(hasEffectivePermission(snapshot, 'audit:read'), true)
})

test('evaluateAccessRequirements and filterAuthorizedItems evaluate combined role and permission rules', () => {
  const snapshot = {
    roles: [{ code: 'editor', permissions: ['users:read', 'users:update'] }],
    permissions: ['users:read', 'users:update'],
  }

  assert.equal(evaluateAccessRequirements(snapshot, {}), null)
  assert.equal(
    evaluateAccessRequirements(snapshot, { permission: ['users:read', 'users:delete'], requireAll: true }),
    false
  )
  assert.equal(
    evaluateAccessRequirements(snapshot, { permission: ['users:read', 'users:delete'], requireAll: false }),
    true
  )

  const items = [
    { key: 'users', permission: 'users:read' },
    { key: 'audit', permission: 'audit:read' },
  ]
  const visible = filterAuthorizedItems(snapshot, items, (item) => ({ permission: item.permission }))
  assert.deepEqual(
    visible.map((item) => item.key),
    ['users']
  )
})
