import { create } from 'zustand'
import { assertListQuery, type ListQuery, type ListResult } from '@pro-react-admin/contracts'
import type { StarterRole } from '../auth/permissions'
import {
  initialStarterAudits,
  initialStarterUsers,
  type StarterAuditEntry,
  type StarterUser,
} from '../data/starterProvider'

export type { StarterAuditEntry, StarterUser }

interface StarterState {
  role: StarterRole
  themeMode: 'light' | 'dark'
  collapsed: boolean
  users: StarterUser[]
  audits: StarterAuditEntry[]
  setRole: (role: StarterRole) => void
  toggleTheme: () => void
  setCollapsed: (collapsed: boolean) => void
  addUser: (input: { name: string; email: string; role: StarterRole }) => void
  toggleUserStatus: (id: string) => void
  removeUser: (id: string) => void
}

const initialUsers: StarterUser[] = [...initialStarterUsers]
const initialAudits: StarterAuditEntry[] = [...initialStarterAudits]

const nowStamp = () => new Date().toISOString().replace('T', ' ').slice(0, 19)

export function queryStarterUsers(
  users: readonly StarterUser[],
  query: ListQuery & { status?: 'all' | 'active' | 'disabled' }
): ListResult<StarterUser> {
  assertListQuery(query)
  const keyword = (query.search || '').trim().toLowerCase()
  const filtered = users.filter((item) => {
    const matchesKeyword =
      !keyword || item.name.toLowerCase().includes(keyword) || item.email.toLowerCase().includes(keyword)
    const matchesStatus = !query.status || query.status === 'all' || item.status === query.status
    return matchesKeyword && matchesStatus
  })
  const start = (query.page - 1) * query.pageSize
  return {
    items: filtered.slice(start, start + query.pageSize),
    total: filtered.length,
  }
}

export const useStarterStore = create<StarterState>((set) => ({
  role: 'admin',
  themeMode: 'light',
  collapsed: false,
  users: initialUsers,
  audits: initialAudits,
  setRole: (role) =>
    set((state) => ({
      role,
      audits: [
        {
          id: `aud-${Date.now()}`,
          actorRole: state.role,
          action: 'sandbox.role_switch',
          target: role,
          timestamp: nowStamp(),
        },
        ...state.audits,
      ],
    })),
  toggleTheme: () => set((state) => ({ themeMode: state.themeMode === 'light' ? 'dark' : 'light' })),
  setCollapsed: (collapsed) => set({ collapsed }),
  addUser: (input) =>
    set((state) => {
      const created: StarterUser = {
        id: `usr-${Date.now()}`,
        name: input.name.trim(),
        email: input.email.trim(),
        role: input.role,
        status: 'active',
        updatedAt: nowStamp().slice(0, 16),
      }
      return {
        users: [created, ...state.users],
        audits: [
          {
            id: `aud-${Date.now()}`,
            actorRole: state.role,
            action: 'user.create',
            target: created.email,
            timestamp: nowStamp(),
          },
          ...state.audits,
        ],
      }
    }),
  toggleUserStatus: (id) =>
    set((state) => {
      const targetUser = state.users.find((item) => item.id === id)
      if (!targetUser) return state
      const nextStatus = targetUser.status === 'active' ? 'disabled' : 'active'
      return {
        users: state.users.map((item) =>
          item.id === id ? { ...item, status: nextStatus, updatedAt: nowStamp().slice(0, 16) } : item
        ),
        audits: [
          {
            id: `aud-${Date.now()}`,
            actorRole: state.role,
            action: `user.status_${nextStatus}`,
            target: targetUser.email,
            timestamp: nowStamp(),
          },
          ...state.audits,
        ],
      }
    }),
  removeUser: (id) =>
    set((state) => {
      const targetUser = state.users.find((item) => item.id === id)
      if (!targetUser) return state
      return {
        users: state.users.filter((item) => item.id !== id),
        audits: [
          {
            id: `aud-${Date.now()}`,
            actorRole: state.role,
            action: 'user.delete',
            target: targetUser.email,
            timestamp: nowStamp(),
          },
          ...state.audits,
        ],
      }
    }),
}))
