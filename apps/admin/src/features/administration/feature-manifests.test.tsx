import type { ReactNode } from 'react'
import { administrationManifest } from './manifest'
import { createModuleRegistry } from '@platform/modules'

const shippedModules = () => {
  const Provider = ({ children }: { children: ReactNode }) => <>{children}</>
  return [
    {
      ...administrationManifest,
      routes: [{ path: 'administration/users', element: <div /> }],
      resources: { users: { path: '/api/admin/users', parse: (value: unknown) => value as { id: string } } },
      Provider,
    },
  ]
}

test.each(['5.1.0', '6.0.0', '7.0.0'])('shipped feature manifests compile on application %s', (hostVersion) => {
  const registry = createModuleRegistry(shippedModules(), { hostVersion })

  expect(registry.modules.map(({ id }) => id)).toEqual(['administration'])
  expect(registry.modules.map(({ contractVersion }) => contractVersion)).toEqual([2])
})

test('shipped feature manifests reject an unreviewed next major version', () => {
  expect(() => createModuleRegistry(shippedModules(), { hostVersion: '8.0.0' })).toThrow(
    'incompatible with application'
  )
})
