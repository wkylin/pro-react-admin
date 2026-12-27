import assert from 'node:assert/strict'
import test from 'node:test'
import {
  createCachedDataProvider,
  createMemoryDataProvider,
  createRestDataProvider,
  encodeListQueryParams,
} from './index.ts'

test('createMemoryDataProvider supports search, pagination, create, update, and remove', async () => {
  const provider = createMemoryDataProvider({
    users: {
      initial: [
        { id: 'u1', name: 'Alice', email: 'alice@acme.dev' },
        { id: 'u2', name: 'Bob', email: 'bob@acme.dev' },
      ],
      searchFields: ['name', 'email'],
      createId: () => 'u3',
    },
  })

  const filtered = await provider.list('users', { page: 1, pageSize: 10, search: 'alice' })
  assert.equal(filtered.total, 1)
  assert.equal(filtered.items[0].id, 'u1')

  const byName = await provider.list('users', { page: 1, pageSize: 10, filters: { name: 'Bob' } })
  assert.equal(byName.total, 1)
  assert.equal(byName.items[0].id, 'u2')

  const created = await provider.create('users', { name: 'Claire', email: 'claire@acme.dev' })
  assert.equal(created.id, 'u3')

  const updated = await provider.update('users', 'u3', { name: 'Claire Updated' })
  assert.equal(updated.name, 'Claire Updated')

  await provider.remove('users', 'u3')
  const afterDelete = await provider.list('users', { page: 1, pageSize: 10 })
  assert.equal(afterDelete.total, 2)
})

test('createCachedDataProvider deduplicates reads and invalidates related resources on write', async () => {
  let listCalls = 0
  const base = createMemoryDataProvider({
    users: { initial: [{ id: '1', name: 'Alice' }], createId: () => '2' },
    audit: { initial: [{ id: 'a1', action: 'init' }], readOnly: true },
  })
  const wrapped = {
    ...base,
    list: async (resource, query, options) => {
      if (resource === 'users') listCalls += 1
      return base.list(resource, query, options)
    },
  }
  const cache = createCachedDataProvider(wrapped, {
    scope: 's1',
    getScope: () => 's1',
    related: (resource) => (resource === 'users' ? ['audit'] : []),
  })

  let auditInvalidated = 0
  cache.subscribe?.('audit', () => {
    auditInvalidated += 1
  })

  await Promise.all([cache.list('users', { page: 1, pageSize: 10 }), cache.list('users', { page: 1, pageSize: 10 })])
  assert.equal(listCalls, 1)

  const filtered = await cache.list('users', { page: 1, pageSize: 10, filters: { name: 'Alice' } })
  assert.equal(listCalls, 2)
  assert.equal(filtered.total, 1)
  await cache.list('users', { page: 1, pageSize: 10, filters: { name: 'Alice' } })
  assert.equal(listCalls, 2)

  await cache.create('users', { name: 'Bob' })
  assert.equal(auditInvalidated, 1)
  cache.dispose()
})

test('createRestDataProvider validates list response shape and unwraps envelopes', async () => {
  const client = {
    async get() {
      return { code: 0, data: { items: [{ id: '1', name: 'Test' }], total: 1 } }
    },
    async post(_url, body) {
      return { code: 0, data: { id: '2', ...body } }
    },
    async put() {
      return {}
    },
    async patch() {
      return {}
    },
    async delete() {
      return {}
    },
  }
  const provider = createRestDataProvider(client, {
    items: { path: '/api/items', parse: (v) => v },
  })
  const res = await provider.list('items', { page: 1, pageSize: 10 })
  assert.equal(res.total, 1)
  assert.deepEqual(encodeListQueryParams({ page: 2, pageSize: 25, filters: { action: 'update', resource: '' } }), {
    page: 2,
    pageSize: 25,
    filters: { action: 'update' },
  })
  const created = await provider.create('items', { name: 'Created' })
  assert.equal(created.id, '2')
})
