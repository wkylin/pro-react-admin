import { useMemo, useState } from 'react'
import { Menu, type MenuProps } from 'antd'
import { useLocation } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { isValidElement } from 'react'
import useSafeNavigate from '@platform/navigation/useSafeNavigate'
import { findNavigationChain, type NavigationItem } from '@platform/navigation/menu'
import { permissionService } from '@pro-react-admin/auth/browser'
import { showMessage } from '@platform/feedback/message'
import { getAppShellRouter } from '../../runtime'
import { flattenRouteNodes } from '@platform/navigation/routes'
import { createMenuIcon } from '@layouts/navigation/menu.config'
import { useNavigation } from '@layouts/navigation/useNavigation'
import styles from './index.module.less'

interface ProSecNavProps {
  mode?: MenuProps['mode']
  theme?: MenuProps['theme']
  onMenuClick?: () => void
}
type Preloadable = { preload?: () => unknown }

const ProSecNav = ({ mode = 'inline', theme = 'light', onMenuClick }: ProSecNavProps) => {
  const { pathname } = useLocation()
  const { redirectTo } = useSafeNavigate()
  const { t } = useTranslation()
  const navigation = useNavigation()
  const [expanded, setExpanded] = useState<{ pathname: string; keys: string[] } | null>(null)
  const routeComponents = useMemo(
    () =>
      new Map<string, Preloadable>(
        flattenRouteNodes(getAppShellRouter() as never).flatMap((route) => {
          const key = route.key || route.handle?.routePath || route.path
          return key && isValidElement(route.element) ? [[key, route.element.type as unknown as Preloadable]] : []
        })
      ),
    []
  )
  const chain = findNavigationChain(navigation, pathname)
  const selectedKeys = chain.length ? [chain.at(-1)!.key] : []
  const openKeys = expanded?.pathname === pathname ? expanded.keys : chain.slice(0, -1).map((item) => item.key)
  const preload = (path: string) => {
    void (async () => routeComponents.get(path)?.preload?.())().catch(() => {
      /* Navigation still retries on click. */
    })
  }
  const toItems = (nodes: NavigationItem[]): MenuProps['items'] =>
    nodes.map((item) => {
      const label = item.i18nKey ? t(item.i18nKey, { defaultValue: item.label }) : item.label

      return {
        key: item.key,
        icon: createMenuIcon(item.iconName),
        label: (
          // A bare span bypasses Menu's ellipsis and collapsed-title wrapper.
          <>
            <span title={label} onMouseEnter={() => preload(item.path)}>
              {label}
            </span>
          </>
        ),
        ...(item.children?.length ? { children: toItems(item.children) } : {}),
      }
    })
  const onSelect: NonNullable<MenuProps['onSelect']> = async ({ key }) => {
    if (!(await permissionService.canAccessRoute(key))) {
      showMessage.error('您没有权限访问该页面')
      return
    }
    redirectTo(key)
    onMenuClick?.()
  }
  return (
    <Menu
      className={mode === 'horizontal' ? styles.topMenu : styles.menu}
      mode={mode}
      inlineIndent={8}
      forceSubMenuRender
      theme={theme}
      items={toItems(navigation)}
      selectedKeys={selectedKeys}
      openKeys={mode === 'inline' ? openKeys : undefined}
      onOpenChange={(keys) => setExpanded({ pathname, keys })}
      onSelect={onSelect}
    />
  )
}

export default ProSecNav
