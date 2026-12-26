import React, { useEffect, useMemo } from 'react'
import { RouterProvider, createHashRouter, type RouteObject } from 'react-router-dom'
import { ConfigProvider, App as AntdApp } from 'antd'
import { StyleProvider } from '@ant-design/cssinjs'
import dayjs from 'dayjs'
import zhCN from 'antd/locale/zh_CN'
import enUS from 'antd/locale/en_US'
import { useTranslation } from 'react-i18next'
import 'dayjs/locale/zh-cn'
import 'antd/dist/reset.css'
import '@theme/fonts.css'
import '@theme/theme-tokens.generated.css'
import '@theme/reset.css'
import './styles/action-links.css'

import RootLayout from '@pro-react-admin/app-shell/routing/RootLayout'
import RouterErrorElement from '@pro-react-admin/app-shell/routing/RouterErrorElement'
import { getAppShellRouter } from './runtime'
import { useProThemeContext } from '@theme/hooks'
import { createAdminTheme } from '@theme/createTheme'
import ThemeFeedback from './theme/ThemeFeedback'
import { useRemoveGlobalLoader } from './hooks/useRemoveGlobalLoader'
import ServiceWorkerUpdatePrompt from '@platform/pwa/ServiceWorkerUpdatePrompt'

dayjs.locale('zh-cn')

const ProThemeIndex: React.FC = () => {
  useRemoveGlobalLoader()
  const { themeSettings, resolvedTheme } = useProThemeContext()
  const { colorPrimary, compactAlgorithm } = themeSettings
  // Ant Design caches derivative themes by algorithm identity. Keep both variants
  // stable across appearance changes so returning to a theme reuses its cache.
  const appearances = useMemo(() => {
    const settings = { colorPrimary, compactAlgorithm }
    return { light: createAdminTheme(settings, 'light'), dark: createAdminTheme(settings, 'dark') }
  }, [colorPrimary, compactAlgorithm])
  const appearance = appearances[resolvedTheme]
  const { i18n } = useTranslation()
  const isChinese = i18n.resolvedLanguage?.startsWith('zh') ?? true
  useEffect(() => {
    dayjs.locale(isChinese ? 'zh-cn' : 'en')
  }, [isChinese])

  const router = useMemo(
    () =>
      createHashRouter([
        {
          element: <RootLayout />,
          errorElement: <RouterErrorElement />,
          children: getAppShellRouter() as RouteObject[],
        },
      ]),
    []
  )

  return (
    <StyleProvider hashPriority="high">
      <ConfigProvider
        theme={appearance}
        componentSize="middle"
        input={{ autoComplete: 'off' }}
        prefixCls="wui-ant"
        iconPrefixCls="wui-icon"
        locale={isChinese ? zhCN : enUS}
      >
        <AntdApp>
          <ThemeFeedback />
          <ServiceWorkerUpdatePrompt />
          <RouterProvider router={router} />
        </AntdApp>
      </ConfigProvider>
    </StyleProvider>
  )
}

export default ProThemeIndex
export { ProThemeIndex }
