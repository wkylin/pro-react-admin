import { BusinessPage } from '@pro-react-admin/business-ui'
import { useTranslation } from 'react-i18next'
import { AssistantWorkspace } from '../components/AssistantWorkspace'

export default function AssistantPage() {
  const { t } = useTranslation()
  return (
    <BusinessPage fill title={t('assistant.title')} description={t('assistant.description')}>
      <AssistantWorkspace />
    </BusinessPage>
  )
}
