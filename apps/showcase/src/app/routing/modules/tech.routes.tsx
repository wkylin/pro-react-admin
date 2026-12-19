import { lazy } from 'react'

const WebpackPage = lazy(() => import('@pages/build/webpack'))

export const techRoutes = [
  {
    path: '/build/webpack',
    element: <WebpackPage />,
    meta: {
      title: 'Webpack / Vite',
      requiresAuth: true,
    },
  },
]
