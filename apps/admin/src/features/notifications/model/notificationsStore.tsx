import { createStore } from 'zustand/vanilla'
import { useStore } from 'zustand'
import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'
import { apiClient, unwrapPayload } from '@pro-react-admin/data/browser'
import type { Notification, NotificationDraft, NotificationId } from './types'

export interface NotificationsState {
  notifications: Notification[]
  replaceAll: (items: Notification[]) => void
  add: (draft: NotificationDraft) => Notification
  update: (id: NotificationId, draft: NotificationDraft) => Notification | null
  markRead: (id: NotificationId) => void
  markAllRead: () => void
  remove: (id: NotificationId) => void
  clear: () => void
}

function validateDraft(draft: NotificationDraft): NotificationDraft {
  const title = draft.title.trim()
  const description = draft.description.trim()
  if (!title || title.length > 100 || !description || description.length > 2000 || typeof draft.read !== 'boolean')
    throw new Error('invalid-notification-draft')
  return { title, description, read: draft.read }
}

const demoMode = () => (typeof __APP_DEMO__ !== 'undefined' ? __APP_DEMO__ : true)

export const createNotificationsStore = (
  now: () => Date = () => new Date(),
  options: { seed?: boolean; remote?: boolean } = {}
) => {
  const seed = options.seed !== false
  const remote = options.remote === true
  const seedTimestamp = now().getTime()
  const initialNotifications: Notification[] = seed
    ? Array.from({ length: 12 }, (_, index) => ({
        id: index + 1,
        title: index < 5 ? '新功能上线' : `消息标题 ${index + 1}`,
        description: `这是第 ${index + 1} 条消息的内容，支持详情查看。`,
        read: index % 3 === 0,
        time: new Date(seedTimestamp - (index + 1) * 60_000).toISOString(),
      }))
    : []
  let nextId = Math.max(0, ...initialNotifications.map((notification) => Number(notification.id) || 0)) + 1
  return createStore<NotificationsState>((set, get) => ({
    notifications: initialNotifications.map((notification) => ({ ...notification })),
    replaceAll: (items) => set({ notifications: items.map((item) => ({ ...item })) }),
    add: (draft) => {
      const fields = validateDraft(draft)
      const notification: Notification = { ...fields, id: nextId++, time: now().toISOString() }
      set((state) => ({ notifications: [notification, ...state.notifications] }))
      return notification
    },
    update: (id, draft) => {
      const existing = get().notifications.find((notification) => notification.id === id)
      if (!existing) return null
      const notification = { ...existing, ...validateDraft(draft) }
      set((state) => ({ notifications: state.notifications.map((item) => (item.id === id ? notification : item)) }))
      return notification
    },
    markRead: (id) => {
      set((state) => ({
        notifications: state.notifications.map((notification) =>
          notification.id === id ? { ...notification, read: true } : notification
        ),
      }))
      if (remote) void apiClient.post(`/api/admin/notifications/${encodeURIComponent(String(id))}/read`, {})
    },
    markAllRead: () => {
      set((state) => ({
        notifications: state.notifications.map((notification) => ({ ...notification, read: true })),
      }))
      if (remote) void apiClient.post('/api/admin/notifications/read-all', {})
    },
    remove: (id) => {
      set((state) => ({ notifications: state.notifications.filter((item) => item.id !== id) }))
      if (remote) void apiClient.delete(`/api/admin/notifications/${encodeURIComponent(String(id))}`)
    },
    clear: () => {
      const ids = get().notifications.map((item) => item.id)
      set({ notifications: [] })
      if (remote) {
        for (const id of ids) void apiClient.delete(`/api/admin/notifications/${encodeURIComponent(String(id))}`)
      }
    },
  }))
}

const Context = createContext<ReturnType<typeof createNotificationsStore> | null>(null)

async function loadRemoteNotifications() {
  const payload = unwrapPayload(
    await apiClient.get('/api/admin/notifications', { page: 1, pageSize: 100 }, { addTimestamp: false })
  ) as { items?: Notification[] }
  return Array.isArray(payload.items) ? payload.items : []
}

export function NotificationsProvider({ children }: { children: ReactNode }) {
  const demo = demoMode()
  const [store] = useState(() => createNotificationsStore(() => new Date(), { seed: demo, remote: !demo }))
  useEffect(() => {
    if (demo) return
    let active = true
    const refresh = () => {
      void loadRemoteNotifications().then(
        (items) => {
          if (active) store.getState().replaceAll(items)
        },
        () => undefined
      )
    }
    refresh()
    const timer = window.setInterval(refresh, 15_000)
    return () => {
      active = false
      window.clearInterval(timer)
    }
  }, [demo, store])
  return <Context.Provider value={store}>{children}</Context.Provider>
}

export function useNotificationsStore<T>(selector: (state: NotificationsState) => T): T {
  const store = useContext(Context)
  if (!store) throw new Error('NotificationsProvider required')
  return useStore(store, selector)
}
