import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'
import { createHashRouter, RouterProvider, type RouteObject } from 'react-router-dom'
import RootLayout from '../routing/RootLayout'
import RouterErrorElement from '../routing/RouterErrorElement'
import { getAppShellRouter } from '../runtime'

export type AppRouter = ReturnType<typeof createHashRouter>

/** Construct once per application root, outside React rendering and identity scopes. */
export function createAppRouter(): AppRouter {
  return createHashRouter([
    {
      element: <RootLayout />,
      errorElement: <RouterErrorElement />,
      children: getAppShellRouter() as RouteObject[],
    },
  ])
}

const AppRouterContext = createContext<AppRouter | null>(null)

export function AppRouterScope({ router, children }: { router: AppRouter; children: ReactNode }) {
  return <AppRouterContext.Provider value={router}>{children}</AppRouterContext.Provider>
}

export function useAppRouter(): AppRouter {
  const router = useContext(AppRouterContext)
  if (!router) throw new Error('ProThemeIndex requires an application router scope')
  return router
}

/** Legacy direct mounts own a router; renderApp supplies one outside SessionScope. */
function StandaloneAppRouter() {
  const [router, setRouter] = useState<AppRouter | null>(null)
  useEffect(() => {
    const instance = createAppRouter()
    setRouter(instance)
    return () => instance.dispose()
  }, [])
  return router ? <RouterProvider router={router} /> : null
}

export function AppRouterView() {
  const router = useContext(AppRouterContext)
  return router ? <RouterProvider router={router} /> : <StandaloneAppRouter />
}
