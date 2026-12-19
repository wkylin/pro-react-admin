import ProThemeIndex from '../ProThemeIndex'
import { ProThemeProvider } from '@theme/hooks'
import WatermarkProvider from '@wui/WatermarkProvider'

/** Shared application assembly, with project-specific routes selected at build time. */
export default function Application({
  name = 'Pro React Admin',
  watermark = true,
  projectId = 'enterprise',
}: {
  name?: string
  watermark?: boolean
  projectId?: string
}) {
  const app = <ProThemeIndex />
  return (
    <ProThemeProvider projectId={projectId}>
      {watermark ? <WatermarkProvider content={name}>{app}</WatermarkProvider> : app}
    </ProThemeProvider>
  )
}
