import { createModuleRegistry } from '@platform/modules'
import { administrationModule } from '@features/administration/module'
import { enterpriseProduct } from './product'

const selected = [administrationModule]
const selectedIds = selected.map((module) => module.id)
if (
  selectedIds.length !== enterpriseProduct.modules.length ||
  selectedIds.some((id, index) => id !== enterpriseProduct.modules[index])
) {
  throw new Error(
    `Enterprise modules must equal ${enterpriseProduct.modules.join(', ')}, got ${selectedIds.join(', ') || 'none'}`
  )
}

export const enterpriseModules = createModuleRegistry(selected, {
  hostVersion: __APP_VERSION__,
})
