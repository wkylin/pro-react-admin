import { RemoteScope } from '@pro-react-admin/app-shell'
import QualityApp from '../workflow/QualityApp'

export default function ProjectBRemoteApp() {
  return (
    <RemoteScope projectId="projectB">
      <QualityApp remote />
    </RemoteScope>
  )
}
