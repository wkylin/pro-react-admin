import test from 'node:test'
import assert from 'node:assert/strict'
import { collectRouteDeclarations } from './route-contract.mjs'

test('discovers sales routes from the admin app source root', () => {
  const salesRoutes = collectRouteDeclarations().filter((route) => route.path.startsWith('/sales/'))

  assert.deepEqual(
    salesRoutes.map((route) => route.path).sort(),
    ['/sales/customers', '/sales/customers/:id', '/sales/opportunities']
  )
  assert.ok(salesRoutes.every((route) => route.file.startsWith('apps/admin/src/features/sales/')))
})
