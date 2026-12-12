import AdministrationHome from '@features/administration/pages/HomePage'
import ControlPlaneContract from '@features/administration/ControlPlaneContract'

export default function ControlPlaneHome() {
  return <AdministrationHome preface={<ControlPlaneContract />} />
}
