import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { useStore } from 'zustand'
import { createStore } from 'zustand/vanilla'
import { message } from '@platform/feedback/message'
import { emitMfeEvent, onMfeEvent } from '@platform/mfe/bridge'
import { parseWorkflowEvent, type WorkflowEvent } from '@platform/mfe/workflow-demo'

type RemoteName = 'projectA' | 'projectB'
type ProbeStatus = 'untested' | 'checking' | 'available' | 'unavailable'
type Probe = { status: ProbeStatus; checkedAt?: number }
type ShellState = {
  pathname: string
  events: WorkflowEvent[]
  probes: Record<RemoteName, Probe>
  mounted: Record<RemoteName, boolean>
  setPathname: (pathname: string) => void
  addEvent: (event: WorkflowEvent) => void
  clearEvents: () => void
  setProbe: (name: RemoteName, probe: Probe) => void
  setMounted: (name: RemoteName, value: boolean) => void
}

function createShellStore() {
  return createStore<ShellState>()((set) => ({
    pathname: '/',
    events: [],
    probes: { projectA: { status: 'untested' }, projectB: { status: 'untested' } },
    mounted: { projectA: false, projectB: false },
    setPathname: (pathname) => set({ pathname }),
    addEvent: (event) =>
      set((state) => ({ events: [event, ...state.events.filter((item) => item.id !== event.id)].slice(0, 50) })),
    clearEvents: () => set({ events: [] }),
    setProbe: (name, probe) => set((state) => ({ probes: { ...state.probes, [name]: probe } })),
    setMounted: (name, value) => set((state) => ({ mounted: { ...state.mounted, [name]: value } })),
  }))
}

type ShellStore = ReturnType<typeof createShellStore>
const Context = createContext<ShellStore | null>(null)

export function ShellStateProvider({ children }: { children: ReactNode }) {
  const [store] = useState(createShellStore)
  const navigate = useNavigate()
  const { pathname } = useLocation()
  useEffect(() => {
    store.getState().setPathname(pathname)
  }, [pathname, store])
  useEffect(() => {
    const offState = onMfeEvent('mfe:state', ({ state }) => {
      const event = parseWorkflowEvent(state.workflowEvent)
      if (event) store.getState().addEvent(event)
    })
    const offNavigate = onMfeEvent('mfe:navigate', ({ to }) => {
      if (/^\/(?:projectA|projectB)(?:[/?#]|$)/.test(to)) navigate(to)
    })
    const offToast = onMfeEvent('mfe:toast', ({ type, content }) => {
      switch (type) {
        case 'success':
          message.success(content)
          break
        case 'warning':
          message.warning(content)
          break
        case 'error':
          message.error(content)
          break
        default:
          message.info(content)
      }
    })
    const offPing = onMfeEvent('mfe:ping', ({ from }) =>
      emitMfeEvent('mfe:pong', { from: 'shell', to: from, at: Date.now() })
    )
    return () => {
      offState()
      offNavigate()
      offToast()
      offPing()
    }
  }, [navigate, store])
  return <Context.Provider value={store}>{children}</Context.Provider>
}

export function useShellStore<T>(selector: (state: ShellState) => T): T {
  const store = useContext(Context)
  if (!store) throw new Error('ShellStateProvider is required')
  return useStore(store, selector)
}
