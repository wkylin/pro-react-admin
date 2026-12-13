import type { ApplicationModule } from '@platform/modules'
import { salesRoutes } from './routes'

export const salesModule: ApplicationModule = {
  id: 'sales',
  contractVersion: 2,
  version: '1.0.0',
  compatibility: { application: '>=6.1.1 <7.0.0' },
  capabilities: ['routes'],
  routes: salesRoutes,
  // All records and schema migrations belong to the Enterprise API.
  data: { minimumSupportedVersion: 0, currentVersion: 0, migrations: [] },
  uninstall: { dataPolicy: 'retain', cleanup: 'none' },
}
