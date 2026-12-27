import { createContext, useContext, useState, type ReactNode } from 'react'
import { useStore } from 'zustand'
import { createStore } from 'zustand/vanilla'

type QualityState = {
  search: string
  status: 'all' | 'pending' | 'passed' | 'failed'
  draft: { title: string; requirementId?: string }
  setSearch: (value: string) => void
  setStatus: (value: QualityState['status']) => void
  setDraft: (value: Partial<QualityState['draft']>) => void
  clearDraft: () => void
}

function createQualityStore() {
  return createStore<QualityState>()((set) => ({
    search: '',
    status: 'all',
    draft: { title: '' },
    setSearch: (search) => set({ search }),
    setStatus: (status) => set({ status }),
    setDraft: (draft) => set((state) => ({ draft: { ...state.draft, ...draft } })),
    clearDraft: () => set({ draft: { title: '' } }),
  }))
}

const QualityContext = createContext<ReturnType<typeof createQualityStore> | null>(null)

export function QualityProvider({ children }: { children: ReactNode }) {
  const [store] = useState(createQualityStore)
  return <QualityContext.Provider value={store}>{children}</QualityContext.Provider>
}

export function useQualityStore<T>(selector: (state: QualityState) => T): T {
  const store = useContext(QualityContext)
  if (!store) throw new Error('QualityProvider is required')
  return useStore(store, selector)
}
