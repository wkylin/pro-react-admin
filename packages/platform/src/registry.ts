import {
  MODULE_CONTRACT_VERSION,
  type ModuleCapability,
  type ModuleContractMetadata,
  type ModuleDataMigration,
  type ModuleUninstallDataPolicy,
} from '@pro-react-admin/contracts'
import { normalizeRouteTree, type RouteMeta, type RouteNode } from './routes.ts'
import { satisfiesVersionRange } from './versionRange.ts'

export interface ModuleRoutePolicy {
  permission?: string | readonly string[]
  access?: string
  title?: string
  i18nKey?: string
}

/** React components and resource parsers stay opaque. Apps supply them; this kernel only checks presence. */
export interface PlatformModule extends ModuleContractMetadata {
  routes: readonly RouteNode[]
  resources?: object
  Provider?: unknown
  headerAction?: { Component: unknown; route?: string }
}

export interface ModuleRegistry<T extends PlatformModule = PlatformModule> {
  hostVersion: string
  modules: readonly T[]
  routes: RouteNode[]
  resources: Readonly<Record<string, object>>
}

export interface CreateModuleRegistryOptions {
  hostVersion: string
  /** Exact path lookup. Dynamic and inherited route policies stay in the application annotator. */
  resolvePolicy?: (path: string) => ModuleRoutePolicy | undefined
  annotateRoutes?: (routes: RouteNode[]) => RouteNode[]
}

const knownCapabilities: readonly ModuleCapability[] = ['routes', 'resources', 'provider', 'header-action']
const uninstallDataPolicies: readonly ModuleUninstallDataPolicy[] = [
  'retain',
  'archive-before-removal',
  'remove-after-confirmation',
  'ephemeral',
]

/** Resolve dependencies and validate the complete composition before mounting any feature. */
export function createModuleRegistry<T extends PlatformModule>(
  definitions: readonly T[],
  options: CreateModuleRegistryOptions
): ModuleRegistry<T> {
  const { hostVersion } = options
  if (!satisfiesVersionRange(hostVersion, hostVersion)) throw new Error(`Invalid application version: ${hostVersion}`)

  const byId = new Map<string, T>()
  for (const definition of definitions) {
    if (!definition || typeof definition !== 'object') throw new Error('Invalid module manifest')
    if (!/^[a-z][a-z0-9-]*$/.test(definition.id)) throw new Error(`Invalid module id: ${definition.id}`)
    const moduleId = definition.id
    if (definition.contractVersion !== MODULE_CONTRACT_VERSION) {
      throw new Error(`Unsupported module contract: ${moduleId}`)
    }
    validateV2Manifest(definition, hostVersion)
    if (byId.has(definition.id)) throw new Error(`Duplicate module: ${definition.id}`)
    byId.set(definition.id, definition)
  }

  const ordered: T[] = []
  const visiting = new Set<string>()
  const visited = new Set<string>()
  const visit = (id: string) => {
    if (visited.has(id)) return
    if (visiting.has(id)) throw new Error(`Module dependency cycle: ${id}`)
    const definition = byId.get(id)
    if (!definition) throw new Error(`Missing module dependency: ${id}`)
    visiting.add(id)
    for (const dependency of definition.dependencies ?? []) visit(dependency)
    visiting.delete(id)
    visited.add(id)
    ordered.push(definition)
  }
  for (const id of byId.keys()) visit(id)

  const paths = new Map<string, string>()
  const routes: RouteNode[] = []
  const resources: Record<string, object> = {}
  for (const definition of ordered) {
    const validateRoutes = (nodes: readonly RouteNode[]) => {
      for (const route of nodes) {
        const fullPath = route.meta?.routePath as string
        if (route.path && /[?#]|\/\/+|(?:^|\/)\.\.?($|\/)/.test(route.path))
          throw new Error(`Invalid module route: ${route.path}`)
        if (route.handle?.routePath !== fullPath) throw new Error(`Module route metadata conflicts: ${fullPath}`)
        if (route.auth === false || route.meta?.access === 'public')
          throw new Error(`Public routes belong to application routing: ${definition.id}`)
        if (!route.element && !route.children?.length) throw new Error(`Module route has no page: ${fullPath}`)
        if (!route.children?.length) {
          if (fullPath === '/' || /[?#]|\/\/+|(?:^|\/)\.\.?($|\/)/.test(fullPath))
            throw new Error(`Invalid module route: ${fullPath}`)
          const canonical = fullPath.toLowerCase().replace(/:[^/]+/g, ':parameter')
          if (paths.has(canonical)) throw new Error(`Duplicate module route: ${fullPath}`)
          paths.set(canonical, definition.id)
          const policy = options.resolvePolicy?.(fullPath)
          const authenticatedSelfService = policy?.access === 'authenticated' && route.meta?.access === 'authenticated'
          if (!policy?.permission && !authenticatedSelfService)
            throw new Error(`Module route requires an explicit permission policy: ${fullPath}`)
          if (policy && route.meta?.permission && route.meta.permission !== policy.permission)
            throw new Error(`Module route permission conflicts with policy: ${fullPath}`)
        }
        if (route.children) validateRoutes(route.children)
      }
    }
    const normalized = normalizeRouteTree(definition.routes)
    validateRoutes(normalized)
    if (
      definition.headerAction?.route &&
      paths.get(definition.headerAction.route.toLowerCase().replace(/:[^/]+/g, ':parameter')) !== definition.id
    )
      throw new Error(`Module header action requires a route owned by ${definition.id}`)
    routes.push(
      ...(options.annotateRoutes?.(normalized) ?? annotateRoutesFromPolicies(normalized, options.resolvePolicy))
    )
    resources[definition.id] = Object.freeze({ ...(definition.resources ?? {}) })
  }

  return { hostVersion, modules: Object.freeze(ordered), routes, resources: Object.freeze(resources) }
}

function validateV2Manifest(module: PlatformModule, hostVersion: string) {
  if (!Array.isArray(module.routes) || module.routes.length === 0)
    throw new Error(`Module ${module.id} must declare at least one route`)
  if (!satisfiesVersionRange(module.version, module.version)) throw new Error(`Invalid module version: ${module.id}`)
  if (!module.compatibility || typeof module.compatibility.application !== 'string')
    throw new Error(`Module ${module.id} has an invalid application compatibility range`)
  if (!satisfiesVersionRange(hostVersion, module.compatibility.application))
    throw new Error(`Module ${module.id} is incompatible with application ${hostVersion}`)

  if (!Array.isArray(module.capabilities)) throw new Error(`Module ${module.id} must declare its capabilities`)
  const actualCapabilities = new Set<ModuleCapability>(['routes'])
  if (module.resources && Object.keys(module.resources).length) actualCapabilities.add('resources')
  if (module.Provider) actualCapabilities.add('provider')
  if (module.headerAction) actualCapabilities.add('header-action')

  const declared = new Set(module.capabilities)
  if (
    declared.size !== module.capabilities.length ||
    module.capabilities.some((capability) => !knownCapabilities.includes(capability)) ||
    declared.size !== actualCapabilities.size ||
    [...actualCapabilities].some((capability) => !declared.has(capability))
  ) {
    throw new Error(`Module ${module.id} capability declaration does not match its compiled features`)
  }

  if (!module.data || !Array.isArray(module.data.migrations))
    throw new Error(`Module ${module.id} has an invalid data migration contract`)
  const { minimumSupportedVersion, currentVersion, migrations } = module.data
  if (
    !Number.isSafeInteger(minimumSupportedVersion) ||
    !Number.isSafeInteger(currentVersion) ||
    minimumSupportedVersion < 0 ||
    currentVersion < minimumSupportedVersion
  ) {
    throw new Error(`Module ${module.id} has an invalid data version range`)
  }
  const migrationByFrom = new Map<number, ModuleDataMigration>()
  const migrationIds = new Set<string>()
  for (const migration of migrations) {
    if (
      !migration ||
      typeof migration !== 'object' ||
      !/^[a-z][a-z0-9-]*$/.test(migration.id) ||
      migrationIds.has(migration.id) ||
      !Number.isSafeInteger(migration.from) ||
      !Number.isSafeInteger(migration.to) ||
      migration.from < minimumSupportedVersion ||
      migration.to !== migration.from + 1 ||
      migration.to > currentVersion ||
      !/^[a-f0-9]{64}$/.test(migration.checksum) ||
      typeof migration.requiresBackup !== 'boolean' ||
      !['reversible', 'backup-restore', 'forward-only'].includes(migration.rollback) ||
      (migration.rollback !== 'reversible' && !migration.requiresBackup) ||
      migrationByFrom.has(migration.from)
    ) {
      const migrationId = migration && typeof migration === 'object' ? migration.id : 'unknown'
      throw new Error(`Module ${module.id} has an invalid data migration: ${migrationId}`)
    }
    migrationIds.add(migration.id)
    migrationByFrom.set(migration.from, migration)
  }
  for (let version = minimumSupportedVersion; version < currentVersion; version += 1) {
    if (!migrationByFrom.has(version))
      throw new Error(`Module ${module.id} is missing migration from data version ${version}`)
  }
  if (!module.uninstall || !uninstallDataPolicies.includes(module.uninstall.dataPolicy)) {
    throw new Error(`Module ${module.id} has an invalid uninstall data policy`)
  }
  if (module.uninstall.cleanup !== (module.Provider ? 'provider-unmount' : 'none')) {
    throw new Error(`Module ${module.id} uninstall cleanup must match its Provider lifecycle`)
  }
  if (module.uninstall.dataPolicy === 'ephemeral' && currentVersion > 0) {
    throw new Error(`Module ${module.id} cannot mark versioned persistent data as ephemeral`)
  }
}

function annotateRoutesFromPolicies(
  routes: readonly RouteNode[],
  resolvePolicy: CreateModuleRegistryOptions['resolvePolicy']
): RouteNode[] {
  const walk = (routeNodes: readonly RouteNode[]): RouteNode[] =>
    routeNodes.map((route) => {
      const meta: RouteMeta = { ...(route.meta ?? {}) }
      const identifiers = collectRouteIdentifiers(route)
      const policy = identifiers.map((identifier) => resolvePolicy?.(identifier)).find(Boolean)
      const permission = policy?.permission
      if (permission) {
        meta.permission = permission as string | string[]
        if (meta.access !== 'public') meta.access = 'permissioned'
      }
      const next: RouteNode = {
        ...route,
        meta,
        handle: {
          ...(route.handle ?? {}),
          ...(policy?.title ? { title: policy.title } : {}),
          ...(policy?.i18nKey ? { i18nKey: policy.i18nKey } : {}),
        },
      }
      if (Array.isArray(route.children)) next.children = walk(route.children)
      return next
    })
  return walk(routes)
}

function collectRouteIdentifiers(route: RouteNode): string[] {
  const identifiers: string[] = []
  const add = (value: string | undefined): void => {
    if (!value) return
    if (value === '*') {
      identifiers.push('/*')
      return
    }
    const normalized = value.startsWith('/') ? value : `/${value}`
    identifiers.push(normalized)
  }
  add(route.key)
  add(route.meta?.routeKey)
  add(route.meta?.routePath)
  add(route.path)
  return Array.from(new Set(identifiers))
}
