import {
  createContext,
  createElement,
  useContext,
  type ComponentType,
  type PropsWithChildren,
  type ReactNode,
  type CSSProperties,
} from 'react'
import type { ModuleContractMetadata } from '@contracts/modules'
import { createModuleRegistry as createPlatformModuleRegistry, type PlatformModule } from '@pro-react-admin/platform'
import type { RouteNode as PlatformRouteNode } from '@pro-react-admin/platform'
import { routePolicies } from '@pro-react-admin/auth/browser'
import { annotateRoutesWithPermissions, type RouteNode } from '@platform/navigation/routes'
import type { DataRecord, ResourceDefinitions } from '@pro-react-admin/data'
import { usePermission } from '@pro-react-admin/auth/browser'
import { canAccessPath } from '@pro-react-admin/auth/browser'

export type { ModuleCapability, ModuleDataMigration } from '@contracts/modules'

/** Compiled, trusted features. Authentication and the application shell remain application-owned. */
export interface ApplicationModule extends ModuleContractMetadata {
  routes: readonly RouteNode[]
  resources?: ResourceDefinitions<Record<string, DataRecord>>
  Provider?: ComponentType<{ children: ReactNode }>
  headerAction?: { Component: ComponentType<ModuleActionProps>; route?: string }
}

export interface ModuleActionProps {
  placement: 'header' | 'mobile'
  buttonStyle?: CSSProperties
}

export interface ModuleRegistry {
  hostVersion: string
  modules: readonly ApplicationModule[]
  routes: RouteNode[]
  resources: Readonly<Record<string, ResourceDefinitions<Record<string, DataRecord>>>>
}

/** Resolve dependencies and validate the complete composition before mounting any feature. */
export function createModuleRegistry(
  definitions: readonly ApplicationModule[],
  { hostVersion }: { hostVersion: string }
): ModuleRegistry {
  const registry = createPlatformModuleRegistry(definitions as unknown as readonly PlatformModule[], {
    hostVersion,
    resolvePolicy: (path) => routePolicies[path],
    annotateRoutes: (routes) => annotateRoutesWithPermissions(routes as unknown as RouteNode[]) as PlatformRouteNode[],
  })
  return registry as ModuleRegistry
}

const ModuleContext = createContext<ModuleRegistry | null>(null)

/** Provider state and effect cleanup follow this application's React lifetime. */
export function ApplicationModules({ registry, children }: PropsWithChildren<{ registry: ModuleRegistry }>) {
  const content = registry.modules.reduceRight(
    (child, definition) =>
      definition.Provider ? createElement(definition.Provider, { key: definition.id, children: child }) : child,
    children
  )
  return <ModuleContext.Provider value={registry}>{content}</ModuleContext.Provider>
}

export function useApplicationModules() {
  const registry = useContext(ModuleContext)
  if (!registry) throw new Error('ApplicationModules required')
  return registry
}

export function useModuleActions() {
  const registry = useContext(ModuleContext)
  const { current } = usePermission()
  return (
    registry?.modules.filter(
      (definition) =>
        definition.headerAction &&
        (!definition.headerAction.route || (current && canAccessPath(current, definition.headerAction.route)))
    ) ?? []
  )
}

export function ModuleAction({ moduleId, ...props }: ModuleActionProps & { moduleId: string }) {
  const Action = useModuleActions().find((definition) => definition.id === moduleId)?.headerAction?.Component
  return Action ? <Action {...props} /> : null
}

export function ModuleActions(props: ModuleActionProps) {
  return (
    <>
      {useModuleActions().map((definition) => (
        <ModuleAction key={definition.id} moduleId={definition.id} {...props} />
      ))}
    </>
  )
}
