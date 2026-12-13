import { useTranslation } from 'react-i18next'
import BusinessPage from '@shared/ui/BusinessPage'
import Opportunities from '../components/Opportunities'

export default function OpportunitiesPage() {
  const { t } = useTranslation()
  return (
    <BusinessPage title={t('crm.opportunitiesTitle')} description={t('crm.opportunitiesDescription')}>
      <Opportunities />
    </BusinessPage>
  )
}
