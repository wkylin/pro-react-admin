import type { PropsWithChildren } from 'react'
import { useLocation } from 'react-router-dom'
import { ShellStateProvider } from '../model/ShellState'
import ShellLayout, { ShellSignInLayout } from '../layout/ShellLayout'

export default function ShellAuthRouter({ children }: PropsWithChildren) {
  const { pathname } = useLocation()
  return (
    <ShellStateProvider>
      {pathname === '/signin' ? (
        <ShellSignInLayout>{children}</ShellSignInLayout>
      ) : (
        <ShellLayout>{children}</ShellLayout>
      )}
    </ShellStateProvider>
  )
}
