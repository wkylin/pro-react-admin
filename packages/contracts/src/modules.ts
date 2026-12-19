export const MODULE_CONTRACT_VERSION = 2 as const

export type ModuleCapability = 'routes' | 'resources' | 'provider' | 'header-action'

export type ModuleRollbackStrategy = 'reversible' | 'backup-restore' | 'forward-only'

export type ModuleUninstallDataPolicy = 'retain' | 'archive-before-removal' | 'remove-after-confirmation' | 'ephemeral'

export interface ModuleDataMigration {
  id: string
  from: number
  to: number
  checksum: string
  requiresBackup: boolean
  rollback: ModuleRollbackStrategy
}

export interface ModuleContractMetadata {
  id: string
  contractVersion: typeof MODULE_CONTRACT_VERSION
  version: string
  dependencies?: readonly string[]
  compatibility: {
    application: string
  }
  capabilities: readonly ModuleCapability[]
  data: {
    minimumSupportedVersion: number
    currentVersion: number
    migrations: readonly ModuleDataMigration[]
  }
  uninstall: {
    dataPolicy: ModuleUninstallDataPolicy
    cleanup: 'provider-unmount' | 'none'
  }
}

export function isSupportedModuleContract(value: unknown): value is ModuleContractMetadata {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false
  const candidate = value as Partial<ModuleContractMetadata>
  return (
    typeof candidate.id === 'string' &&
    candidate.id.length > 0 &&
    candidate.contractVersion === MODULE_CONTRACT_VERSION &&
    typeof candidate.version === 'string' &&
    Array.isArray(candidate.capabilities)
  )
}
