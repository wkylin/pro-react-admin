import { useState } from 'react'
import { Button, Empty, Input, Pagination, Skeleton, Tag, Timeline } from 'antd'
import { ArrowLeftOutlined, PlusOutlined } from '@ant-design/icons'
import { Link, useParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { ResourceDetailPage } from '@pro-react-admin/business-ui'
import { FieldGuard } from '@pro-react-admin/app-shell'
import { sales } from '../api/sales'
import { useListFilters, useSales, useSalesAccess } from '../model/useSales'
import { LoadError } from '../components/Common'
import { CustomerEditor, FollowUpEditor } from '../components/Editors'
import { RelationshipPanels } from '../components/RelationshipPanels'
import Opportunities from '../components/Opportunities'
import styles from './sales.module.less'

function History({ customerId }: { customerId: string }) {
  const { t, i18n } = useTranslation()
  const filters = useListFilters(5)
  const { data, loading, error } = useSales(sales.followUps, { ...filters.query, customerId })
  return (
    <section className={styles.history}>
      <div className={styles.row}>
        <h2>{t('crm.followUps')}</h2>
        <Input.Search
          allowClear
          maxLength={200}
          className={styles.notesSearch}
          aria-label={t('sales.searchNotes')}
          placeholder={t('sales.searchNotes')}
          onSearch={filters.onSearch}
        />
      </div>
      {error ? (
        <LoadError error={error} />
      ) : loading ? (
        <Skeleton active paragraph={{ rows: 2 }} />
      ) : data?.items.length ? (
        <>
          <Timeline
            items={data.items.map((item) => ({
              key: item.id,
              children: (
                <div className={styles.stack}>
                  <strong>{t(`crm.kinds.${item.kind}`)}</strong>
                  <time className={styles.muted} dateTime={item.createdAt}>
                    {new Date(item.createdAt).toLocaleString(i18n.language)}
                  </time>
                  <p className={styles.notes}>{item.content}</p>
                  {item.nextFollowUpOn && (
                    <span className={styles.muted}>
                      {t('crm.nextFollowUp')} · {item.nextFollowUpOn}
                    </span>
                  )}
                </div>
              ),
            }))}
          />
          <Pagination
            hideOnSinglePage
            size="small"
            responsive
            current={filters.page}
            pageSize={filters.pageSize}
            showSizeChanger={false}
            total={data.total}
            onChange={filters.setPage}
          />
        </>
      ) : (
        <Empty
          image={Empty.PRESENTED_IMAGE_SIMPLE}
          description={t(filters.search ? 'sales.noNotes' : 'sales.noHistory')}
        />
      )}
    </section>
  )
}

export default function CustomerDetailPage() {
  const { id } = useParams()
  return <Detail key={id} id={id ?? ''} />
}

function Detail({ id }: { id: string }) {
  const { t } = useTranslation()
  const { create, update } = useSalesAccess()
  const { data: customer, error } = useSales(sales.customer, id)
  const [editor, setEditor] = useState<'edit' | 'followUp'>()
  return (
    <ResourceDetailPage
      title={customer?.company || t('crm.customerDetailTitle')}
      eyebrow={
        <Link className={styles.backLink} to="/sales/customers">
          <ArrowLeftOutlined aria-hidden="true" />
          <span>{t('crm.backCustomers')}</span>
        </Link>
      }
      actions={
        customer && (
          <>
            {update && <Button onClick={() => setEditor('edit')}>{t('crm.editCustomer')}</Button>}
            {create && (
              <Button type="primary" icon={<PlusOutlined />} onClick={() => setEditor('followUp')}>
                {t('crm.addFollowUp')}
              </Button>
            )}
          </>
        )
      }
      loading={!customer && !error}
      error={error ? t(error) : undefined}
      items={
        customer
          ? [
              {
                key: 'status',
                label: t('crm.status'),
                children: (
                  <Tag color={customer.status === 'customer' ? 'success' : 'blue'}>
                    {t(`crm.statuses.${customer.status}`)}
                  </Tag>
                ),
              },
              { key: 'contact', label: t('crm.contact'), children: customer.contact },
              {
                key: 'email',
                label: t('crm.email'),
                children: (
                  <FieldGuard permission="crm:email" fallback={<span>{t('crm.emailHidden')}</span>}>
                    <span className={styles.wrap}>{customer.email || t('crm.notProvided')}</span>
                  </FieldGuard>
                ),
              },
              {
                key: 'phone',
                label: t('crm.phone'),
                children: (
                  <FieldGuard permission="crm:phone" fallback={<span>{t('crm.phoneHidden')}</span>}>
                    <span className={styles.wrap}>{customer.phone || t('crm.notProvided')}</span>
                  </FieldGuard>
                ),
              },
              { key: 'owner', label: t('crm.owner'), children: customer.ownerName || t('sales.unassigned') },
              {
                key: 'next',
                label: t('crm.nextFollowUp'),
                children: customer.nextFollowUpOn || t('crm.notScheduled'),
              },
            ]
          : undefined
      }
      extra={
        customer && (
          <>
            <History customerId={id} />
            <RelationshipPanels customer={customer} />
            <Opportunities customer={customer} />
            {editor === 'edit' && update && <CustomerEditor customer={customer} onClose={() => setEditor(undefined)} />}
            {editor === 'followUp' && create && (
              <FollowUpEditor customer={customer} onClose={() => setEditor(undefined)} />
            )}
          </>
        )
      }
    />
  )
}
