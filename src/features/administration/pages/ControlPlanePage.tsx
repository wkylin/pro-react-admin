import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import BusinessPage from '@shared/ui/BusinessPage'
import ControlPlaneContract from '../ControlPlaneContract'
import styles from './controlPlane.module.less'

export default function ControlPlanePage() {
  const { t } = useTranslation()
  return (
    <BusinessPage title={t('menu.controlPlane')} headingId="control-plane-title">
      <ControlPlaneContract />
      <Link className={styles.openAdministration} to="/administration/users">
        {t('enterpriseProduct.openAdministration')}
      </Link>
    </BusinessPage>
  )
}
