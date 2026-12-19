import { useApplicationModules } from '@platform/modules'
import AdministrationHome from '../features/administration/pages/HomePage'
import SalesOverview from '@admin/features/sales/SalesOverview'
import { useSalesAccess, refreshSales } from '@admin/features/sales/model/useSales'

export default function EnterpriseWorkspace() {
  const { modules } = useApplicationModules()
  const { read } = useSalesAccess()
  const showSales = read && modules.some(({ id }) => id === 'sales')
  return (
    <AdministrationHome overview={showSales && <SalesOverview />} onRefresh={showSales ? refreshSales : undefined} />
  )
}
