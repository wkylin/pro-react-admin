import assert from 'node:assert/strict'
import test from 'node:test'
import {
  createMfeBridge,
  createModuleRegistry,
  normalizeRouteTree,
  parseMfeSharedMessage,
  satisfiesVersionRange,
} from './index.ts'

const manifest = (id, path, permission) => ({
  id,
  contractVersion: 2,
  version: '1.0.0',
  compatibility: { application: '>=1.0.0 <2.0.0' },
  capabilities: ['routes'],
  routes: [{ path, element: { page: id } }],
  data: { minimumSupportedVersion: 0, currentVersion: 0, migrations: [] },
  uninstall: { dataPolicy: 'ephemeral', cleanup: 'none' },
})

test('normalizeRouteTree keeps index routes and absolute children', () => {
  const routes = normalizeRouteTree([
    {
      path: '/',
      name: 'Home',
      children: [
        { index: true, name: 'Index' },
        { path: 'teams', name: 'Teams' },
        { path: '/about', name: 'About' },
      ],
    },
  ])
  assert.deepEqual(
    routes.flatMap((route) => [route.key, ...(route.children ?? []).map((child) => child.key)]),
    ['/', '/', '/teams', '/about']
  )
  assert.equal(routes[0].children[1].handle.routePath, '/teams')
  assert.equal(routes[0].children[2].key, '/about')
  assert.equal(routes[0].handle.tab, false)
})

test('createModuleRegistry orders dependencies and stamps permission policies', () => {
  const policies = {
    '/users': { permission: 'users:read', title: 'Users' },
    '/audit': { permission: 'audit:read', title: 'Audit' },
  }
  const registry = createModuleRegistry(
    [{ ...manifest('consumer', '/audit'), dependencies: ['base'] }, manifest('base', '/users')],
    { hostVersion: '1.0.0', resolvePolicy: (path) => policies[path] }
  )
  assert.deepEqual(
    registry.modules.map((module) => module.id),
    ['base', 'consumer']
  )
  assert.equal(registry.routes[0].meta.permission, 'users:read')
  assert.equal(registry.routes[0].meta.access, 'permissioned')
  assert.equal(registry.routes[0].handle.title, 'Users')
  assert.equal(registry.routes[1].handle.routePath, '/audit')
})

test('createModuleRegistry fails closed on duplicate routes, missing policy, cycles, and root paths', () => {
  const policies = { '/users': { permission: 'users:read' }, '/roles': { permission: 'roles:read' } }
  const options = { hostVersion: '1.0.0', resolvePolicy: (path) => policies[path] }
  assert.throws(
    () => createModuleRegistry([manifest('first', '/users'), manifest('second', '/Users')], options),
    /Duplicate module route/
  )
  assert.throws(() => createModuleRegistry([manifest('orphan', '/missing')], options), /explicit permission policy/)
  assert.throws(() => createModuleRegistry([manifest('home', '/')], options), /Invalid module route/)
  assert.throws(
    () =>
      createModuleRegistry(
        [
          { ...manifest('first', '/users'), dependencies: ['second'] },
          { ...manifest('second', '/roles'), dependencies: ['first'] },
        ],
        options
      ),
    /Module dependency cycle/
  )
  assert.throws(
    () => createModuleRegistry([manifest('current', '/users')], { ...options, hostVersion: '2.0.0' }),
    /incompatible with application/
  )
})

test('satisfiesVersionRange accepts bounded ranges and rejects prerelease text', () => {
  assert.equal(satisfiesVersionRange('5.1.0', '>=5.1.0 <6.0.0'), true)
  assert.equal(satisfiesVersionRange('6.0.0', '^5.1.0'), false)
  assert.equal(satisfiesVersionRange('5.1.0-beta.1', '>=5.1.0 <6.0.0'), false)
})

test('parseMfeSharedMessage keeps the documented contract and drops unexpected fields', () => {
  const value = { from: 'projectA', text: 'hello', at: 1, to: 'projectB' }
  assert.deepEqual(parseMfeSharedMessage(value), value)
  assert.equal(parseMfeSharedMessage({ from: 'projectA', text: 'hello', at: 1, extra: true }), undefined)
  assert.equal(parseMfeSharedMessage({ from: '', text: 'hello', at: 1 }), undefined)
})

test('createMfeBridge rejects unsafe navigation and accepts an in-app path', () => {
  const bridge = createMfeBridge(1)
  assert.equal(bridge.emitMfeEvent('mfe:navigate', { to: '//evil.example' }), false)
  assert.equal(bridge.emitMfeEvent('mfe:navigate', { to: '/projectB', from: 'projectA' }), true)
  assert.equal(bridge.emitMfeEvent('mfe:toast', { type: 'nope', content: 'hi' }), false)
  assert.equal(typeof bridge.attachMfePostMessageBridge(), 'function')
  assert.throws(() => createMfeBridge(0), /Invalid MFE protocol version/)
})
