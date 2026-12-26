import { useTranslation } from 'react-i18next'
import logo from '../../assets/images/pro-logo.png'
import styles from './index.module.less'

export interface PageLoadingProps {
  /** Fill the viewport when loading a root-level page. */
  fullPage?: boolean
}

/** The shared loading state for a lazily loaded application page. */
export default function PageLoading({ fullPage = false }: PageLoadingProps) {
  const { t } = useTranslation(undefined, { useSuspense: false })

  return (
    <div className={styles.pageLoading} data-full-page={fullPage || undefined} role="status" data-page-loading>
      <div className={styles.content}>
        <div className={styles.brand} aria-hidden="true">
          <img src={logo} alt="" />
          <span>{t('projectGuide.brand')}</span>
        </div>
        <span className={styles.message}>{t('admin.pageLoading')}</span>
        <div className={styles.track} aria-hidden="true">
          <span />
        </div>
      </div>
    </div>
  )
}
