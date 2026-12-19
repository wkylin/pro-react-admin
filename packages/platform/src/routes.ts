export interface RouteMeta extends Record<string, unknown> {
  title?: string
  i18nKey?: string
  routeKey?: string
  routePath?: string
  permission?: string | string[]
  category?: string
  access?: 'public' | 'authenticated' | 'permissioned'
  layout?: 'primary' | 'standalone' | 'none'
  tab?: boolean
  tabKey?: string
}

export interface RouteHandle extends Record<string, unknown> {
  tab?: boolean
  tabKey?: string
  routeKey?: string
  routePath?: string
  title?: string
  i18nKey?: string
}

/** View payloads stay opaque so this kernel can run without React. */
export interface RouteNode {
  path?: string
  element?: unknown
  index?: boolean
  children?: RouteNode[]
  name?: string
  i18nKey?: string
  key?: string
  auth?: boolean
  meta?: RouteMeta | null
  handle?: RouteHandle
  [property: string]: unknown
}

export function buildFullPath(parent: string, current = ''): string {
  if (current.startsWith('/')) return current.replace(/\/+$/, '') || '/'
  return `${parent}/${current}`.replace(/\/+/g, '/').replace(/\/$/, '') || '/'
}

/** Normalization preserves index routes and supplies common tab/breadcrumb metadata. */
export function normalizeRouteTree<T extends RouteNode>(routes: readonly T[], parentPath = ''): T[] {
  return routes.map((route) => {
    const fullPath = route.index ? parentPath || '/' : buildFullPath(parentPath, route.path)
    const meta = route.meta ?? {}
    const hasChildren = Boolean(route.children?.length)
    return {
      ...route,
      key: fullPath,
      handle: {
        ...route.handle,
        routeKey: route.handle?.routeKey ?? fullPath,
        routePath: route.handle?.routePath ?? fullPath,
        title: route.handle?.title ?? meta.title ?? route.name,
        i18nKey: route.handle?.i18nKey ?? route.i18nKey ?? meta.i18nKey,
        tab: route.handle?.tab ?? meta.tab ?? (!hasChildren && Boolean(route.element)),
        tabKey: route.handle?.tabKey ?? meta.tabKey,
      },
      meta: {
        ...meta,
        routePath: fullPath,
        routeKey: fullPath,
      },
      ...(route.children ? { children: normalizeRouteTree(route.children as unknown as readonly T[], fullPath) } : {}),
    }
  }) as T[]
}

export function flattenRouteNodes<T extends RouteNode>(routes: readonly T[]): T[] {
  return routes.flatMap((route) => [route, ...flattenRouteNodes((route.children ?? []) as unknown as readonly T[])])
}
