import type { ApplicationModule } from '@platform/modules'

type ManifestMetadata = Pick<
  ApplicationModule,
  'id' | 'contractVersion' | 'version' | 'compatibility' | 'capabilities' | 'data' | 'uninstall'
>

export const chatRoomManifest: ManifestMetadata = {
  id: 'chat-room',
  contractVersion: 2,
  version: '1.0.0',
  compatibility: { application: '>=5.1.0 <7.0.0' },
  capabilities: ['routes'],
  data: { minimumSupportedVersion: 0, currentVersion: 0, migrations: [] },
  uninstall: { dataPolicy: 'ephemeral', cleanup: 'none' },
}
