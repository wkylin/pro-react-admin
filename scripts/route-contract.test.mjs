import test from 'node:test'
import assert from 'node:assert/strict'
import { collectRouteDeclarations } from './route-contract.mjs'

test('discovers sales routes from the admin app source root', () => {
  const salesRoutes = collectRouteDeclarations().filter((route) => route.path.startsWith('/sales/'))

  assert.deepEqual(salesRoutes.map((route) => route.path).sort(), [
    '/sales/customers',
    '/sales/customers/:id',
    '/sales/opportunities',
  ])
  assert.ok(salesRoutes.every((route) => route.file.startsWith('apps/admin/src/features/sales/')))
})

test('discovers administration routes from the admin app source root', () => {
  const administrationRoutes = collectRouteDeclarations().filter((route) => route.path.startsWith('/administration/'))

  assert.ok(administrationRoutes.length > 0)
  assert.ok(administrationRoutes.every((route) => route.file.startsWith('apps/admin/src/features/administration/')))
})

test('discovers the admin invitation accept route', () => {
  const invite = collectRouteDeclarations().find((route) => route.path === '/invite')
  assert.equal(invite?.file, 'apps/admin/src/routers/index.tsx')
})

test('discovers notifications routes from the admin app source root', () => {
  const adminRoutes = collectRouteDeclarations()
    .filter((route) => route.file.startsWith('apps/admin/src/features/notifications/'))
    .map((route) => route.path)
    .sort()

  assert.deepEqual(adminRoutes, ['/notification/:id', '/notifications'])
})
