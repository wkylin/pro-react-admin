import { useTranslation } from 'react-i18next'
import styles from './AccessGate.module.less'

export default function AccessGate({ failed = false, onRetry }: { failed?: boolean; onRetry?: () => void }) {
  const { t } = useTranslation()
  return (
    <div className={styles.gate} role="status" aria-live="polite">
      <div className={styles.panel}>
        <div className={styles.brand}>
          <span className={styles.mark} aria-hidden="true">
            <i />
            <i />
            <i />
            <i />
          </span>
          <span>{t('identity.brand')}</span>
        </div>
        <p className={styles.eyebrow}>{t('identity.enterpriseBrand')}</p>
        <h1 className={styles.title}>
          {failed ? t('identity.permissionCheckFailed') : t('identity.checkingPermissions')}
        </h1>
        {failed ? (
          <button className={styles.retry} type="button" onClick={onRetry}>
            {t('identity.retryPermissionCheck')}
          </button>
        ) : (
          <div className={styles.track} aria-hidden="true">
            <span />
          </div>
        )}
      </div>
    </div>
  )
}
