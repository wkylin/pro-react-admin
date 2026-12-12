import { Card, Typography } from 'antd'
import { useTranslation } from 'react-i18next'
import { controlPlaneInvariants } from './controlPlane'
import styles from './contract.module.less'

export default function ControlPlaneContract() {
  const { t } = useTranslation()
  return (
    <section className={styles.contract} aria-labelledby="enterprise-contract-title">
      <Typography.Title id="enterprise-contract-title" level={2} className={styles.title}>
        {t('enterpriseProduct.title')}
      </Typography.Title>
      <Typography.Paragraph type="secondary" className={styles.summary}>
        {t('enterpriseProduct.summary')}
      </Typography.Paragraph>
      <div className={styles.rules}>
        {controlPlaneInvariants.map((id) => (
          <Card key={id} className={styles.rule}>
            <Typography.Title level={3}>{t(`enterpriseProduct.invariants.${id}.title`)}</Typography.Title>
            <Typography.Paragraph type="secondary">
              {t(`enterpriseProduct.invariants.${id}.description`)}
            </Typography.Paragraph>
          </Card>
        ))}
      </div>
    </section>
  )
}
