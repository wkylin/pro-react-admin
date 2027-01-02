import { createContext, useContext, type RefObject } from 'react'
import type { ClosedBookCoverRect, ClosedBookRecord } from './closedBookTypes'

export interface ClosedBookSceneApi {
  register: (book: ClosedBookRecord) => void
  unregister: (id: string) => void
  /** Latest projected cover boxes. Updated without a React render. */
  coverRects: RefObject<Record<string, ClosedBookCoverRect>>
  ready: boolean
  failed: boolean
}

export interface ClosedBookSceneRegistry {
  register: (book: ClosedBookRecord) => void
  unregister: (id: string) => void
}

export const ClosedBookSceneContext = createContext<ClosedBookSceneApi | null>(null)
export const ClosedBookRegistryContext = createContext<ClosedBookSceneRegistry | null>(null)

export function useClosedBookScene() {
  return useContext(ClosedBookSceneContext)
}

export function useClosedBookRegistry() {
  return useContext(ClosedBookRegistryContext)
}
