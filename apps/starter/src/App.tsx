import { App as AntdApp, ConfigProvider, Spin, theme } from 'antd'
import { Suspense } from 'react'
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import AdminLayout from './layout/AdminLayout'
import { starterRouteElement, starterRoutes } from './modules/workspace'
import { useStarterStore } from './store/useStarterStore'

export default function App() {
  const themeMode = useStarterStore((state) => state.themeMode)

  return (
    <ConfigProvider
      theme={{
        algorithm: themeMode === 'dark' ? theme.darkAlgorithm : theme.defaultAlgorithm,
      }}
    >
      <AntdApp>
        <BrowserRouter>
          <AdminLayout>
            <Suspense
              fallback={
                <div style={{ display: 'flex', justifyContent: 'center', padding: 48 }}>
                  <Spin />
                </div>
              }
            >
              <Routes>
                {starterRoutes.map((route) => (
                  <Route
                    key={route.handle?.routePath ?? route.path}
                    path={route.path}
                    element={starterRouteElement(route)}
                  />
                ))}
                <Route path="*" element={<Navigate to="/" replace />} />
              </Routes>
            </Suspense>
          </AdminLayout>
        </BrowserRouter>
      </AntdApp>
    </ConfigProvider>
  )
}
