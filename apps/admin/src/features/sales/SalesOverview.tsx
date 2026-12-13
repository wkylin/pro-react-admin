import { Alert, Button, Skeleton } from 'antd'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'
import { sales } from './api/sales'
import { useSales, refreshSales } from './model/useSales'
import styles from './overview.module.less'

export default function SalesOverview() {
  const { t, i18n } = useTranslation()
  const query = { page: 1, pageSize: 1 }
  const customers = useSales(sales.customers, query)
  const opportunities = useSales(sales.opportunities, query)
  const error = customers.error || opportunities.error
  const money = new Intl.NumberFormat(i18n.resolvedLanguage, { style: 'currency', currency: 'CNY' })
  const count = new Intl.NumberFormat(i18n.resolvedLanguage)
  const summary = opportunities.data?.summary
  return (
    <section aria-label={t('adminOverview.sales')} className={styles.overview}>
      {error ? (
        <Alert
          type="error"
          title={t(error)}
          showIcon
          action={<Button onClick={refreshSales}>{t('admin.retry')}</Button>}
        />
      ) : !summary || !customers.data ? (
        <Skeleton active paragraph={{ rows: 1 }} />
      ) : (
        <div className={styles.metrics}>
          <Link to="/sales/customers">
            <span>{t('adminOverview.customers')}</span>
            <strong>{count.format(customers.data.total)}</strong>
          </Link>
          <Link to="/sales/opportunities">
            <span>{t('adminOverview.openDeals')}</span>
            <strong>{count.format(summary.openCount)}</strong>
          </Link>
          <Link to="/sales/opportunities">
            <span>{t('adminOverview.openValue')}</span>
            <strong>{money.format(summary.openAmountCents / 100)}</strong>
          </Link>
          <Link to="/sales/opportunities">
            <span>{t('adminOverview.wonValue')}</span>
            <strong>{money.format(summary.wonAmountCents / 100)}</strong>
          </Link>
        </div>
      )}
    </section>
  )
}
