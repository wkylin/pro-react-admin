import { createCachedDataProvider, createMemoryDataProvider, type DataProvider } from '@pro-react-admin/data'
import type { DataRecord } from '@pro-react-admin/contracts'
import type { StarterRole } from '../auth/permissions'

export interface StarterUser extends DataRecord {
  name: string
  email: string
  role: StarterRole
  status: 'active' | 'disabled'
  updatedAt: string
}

export interface StarterAuditEntry extends DataRecord {
  actorRole: StarterRole
  action: string
  target: string
  timestamp: string
}

export interface StarterSchema {
  users: StarterUser
  audits: StarterAuditEntry
}

export const initialStarterUsers: readonly StarterUser[] = [
  {
    id: 'usr-1',
    name: 'Alice Chen',
    email: 'alice@acme.dev',
    role: 'admin',
    status: 'active',
    updatedAt: '2026-12-18 09:00',
  },
  {
    id: 'usr-2',
    name: 'Bob Rivera',
    email: 'bob@acme.dev',
    role: 'editor',
    status: 'active',
    updatedAt: '2026-12-17 16:40',
  },
  {
    id: 'usr-3',
    name: 'Claire Sato',
    email: 'claire@acme.dev',
    role: 'viewer',
    status: 'disabled',
    updatedAt: '2026-12-15 11:20',
  },
]

export const initialStarterAudits: readonly StarterAuditEntry[] = [
  {
    id: 'aud-1',
    actorRole: 'admin',
    action: 'user.bootstrap',
    target: 'alice@acme.dev',
    timestamp: '2026-12-18 09:00:00',
  },
  {
    id: 'aud-2',
    actorRole: 'editor',
    action: 'user.invite',
    target: 'bob@acme.dev',
    timestamp: '2026-12-17 16:40:12',
  },
]

export function createStarterDataProvider(
  getScope: () => string
): DataProvider<StarterSchema> & { dispose: () => void } {
  const memory = createMemoryDataProvider<StarterSchema>({
    users: {
      initial: initialStarterUsers,
      searchFields: ['name', 'email'],
      createId: () => `usr-${Date.now()}`,
    },
    audits: {
      initial: initialStarterAudits,
      searchFields: ['action', 'target', 'actorRole'],
      createId: () => `aud-${Date.now()}`,
    },
  })

  return createCachedDataProvider(memory, {
    scope: getScope(),
    getScope,
    related: (resource) => (resource === 'users' ? ['audits'] : []),
  })
}
