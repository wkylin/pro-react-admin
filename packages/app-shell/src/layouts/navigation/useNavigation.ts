import { useMemo } from 'react'
import { usePermission } from '@pro-react-admin/auth/browser'
import { filterNavigationTree, filterNavigationByRoutes } from '@platform/navigation/menu'
import { flattenRouteNodes } from '@platform/navigation/routes'
import { getAppShellRouter } from '../../runtime'
import { mainLayoutMenu } from './menu.config'

export function useNavigation() {
  const { current } = usePermission()
  return useMemo(() => {
    const paths = new Set(
      flattenRouteNodes(getAppShellRouter() as never).map((route) => route.handle?.routePath ?? route.path ?? '')
    )
    return filterNavigationTree(filterNavigationByRoutes(mainLayoutMenu, paths), current)
  }, [current])
}
