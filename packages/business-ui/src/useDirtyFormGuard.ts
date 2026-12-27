import { useEffect, useRef } from 'react'
import { useBlocker } from 'react-router-dom'

/** Block in-app navigation and tab close while a form has unsaved edits. */
export function useDirtyFormGuard(dirty: boolean, message: string) {
  const dirtyRef = useRef(dirty)
  const allowLeaveRef = useRef(false)
  dirtyRef.current = dirty && !allowLeaveRef.current

  useEffect(() => {
    if (!dirty) allowLeaveRef.current = false
  }, [dirty])

  useEffect(() => {
    const onBeforeUnload = (event: BeforeUnloadEvent) => {
      if (!dirtyRef.current) return
      event.preventDefault()
      event.returnValue = message
    }
    window.addEventListener('beforeunload', onBeforeUnload)
    return () => window.removeEventListener('beforeunload', onBeforeUnload)
  }, [message])

  useBlocker(({ currentLocation, nextLocation }) => {
    if (!dirtyRef.current) return false
    if (currentLocation.pathname === nextLocation.pathname && currentLocation.search === nextLocation.search)
      return false
    return !window.confirm(message)
  })

  return () => {
    allowLeaveRef.current = true
    dirtyRef.current = false
  }
}
