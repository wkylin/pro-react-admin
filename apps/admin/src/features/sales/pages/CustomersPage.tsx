import { useState } from 'react'
import { Button, Empty, Grid, Table, Tag } from 'antd'
import { PlusOutlined } from '@ant-design/icons'
import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { BusinessPage } from '@pro-react-admin/business-ui'
import { sales } from '../api/sales'
import { Filters, LoadError } from '../components/Common'
import { CustomerEditor } from '../components/Editors'
import type { Customer } from '../model/types'
import { useListFilters, useSales, useSalesAccess } from '../model/useSales'
import styles from './sales.module.less'

export default function CustomersPage() {
  const { t } = useTranslation()
  const { create, update } = useSalesAccess()
  const filters = useListFilters<Customer['status']>()
  const { data, error, loading } = useSales(sales.customers, { ...filters.query, status: filters.filter })
  const [editor, setEditor] = useState<Customer | 'new'>()
  const compact = !Grid.useBreakpoint().lg
  const status = (item: Customer) => (
    <Tag color={item.status === 'customer' ? 'success' : 'blue'}>{t(`crm.statuses.${item.status}`)}</Tag>
  )
  const next = (item: Customer) => item.nextFollowUpOn || t('crm.notScheduled')
  return (
    <BusinessPage
      title={t('crm.customersTitle')}
      description={t('sales.customersIntro')}
      actions={
        create && (
          <Button type="primary" icon={<PlusOutlined />} onClick={() => setEditor('new')}>
            {t('crm.newCustomer')}
          </Button>
        )
      }
      toolbar={
        <Filters
          filters={filters}
          label={t('crm.searchCustomers')}
          field={t('crm.status')}
          all={t('crm.allStatuses')}
          options={(['lead', 'customer'] as const).map((value) => ({ value, label: t(`crm.statuses.${value}`) }))}
        />
      }
    >
      {error ? (
        <LoadError error={error} />
      ) : (
        <Table<Customer>
          loading={loading}
          rowKey="id"
          size="middle"
          className={styles.table}
          dataSource={data?.items ?? []}
          tableLayout="fixed"
          pagination={{
            current: filters.page,
            pageSize: filters.pageSize,
            total: data?.total,
            onChange: filters.setPage,
            responsive: true,
            showSizeChanger: false,
            showTotal: (count) => t('crm.customerCount', { count }),
          }}
          locale={{
            emptyText: (
              <Empty
                image={Empty.PRESENTED_IMAGE_SIMPLE}
                description={t(
                  !filters.filter && !filters.search && create ? 'sales.firstCustomer' : 'crm.noCustomers'
                )}
              />
            ),
          }}
          columns={[
            {
              title: t('crm.company'),
              key: 'company',
              render: (_, item) => (
                <div className={styles.stack}>
                  <Link to={'/sales/customers/' + encodeURIComponent(item.id)}>{item.company}</Link>
                  {compact && (
                    <>
                      {status(item)}
                      <span>{item.contact}</span>
                      <span>{item.email}</span>
                      <span className={styles.muted}>
                        {t('crm.owner')} · {item.ownerName || t('sales.unassigned')}
                      </span>
                      <span className={styles.muted}>
                        {t('crm.nextFollowUp')} · {next(item)}
                      </span>
                    </>
                  )}
                </div>
              ),
            },
            {
              title: t('crm.contact'),
              key: 'contact',
              responsive: ['lg'],
              render: (_, item) => (
                <div className={styles.stack}>
                  <span>{item.contact}</span>
                  <span className={styles.muted}>{item.email}</span>
                </div>
              ),
            },
            {
              title: t('crm.owner'),
              key: 'owner',
              responsive: ['lg'],
              width: '16%',
              render: (_, item) => item.ownerName || t('sales.unassigned'),
            },
            {
              title: t('crm.status'),
              key: 'status',
              responsive: ['lg'],
              width: 145,
              render: (_, item) => status(item),
            },
            {
              title: t('crm.nextFollowUp'),
              key: 'next',
              responsive: ['lg'],
              width: 148,
              render: (_, item) => next(item),
            },
            {
              title: t('crm.actions'),
              key: 'actions',
              width: 106,
              hidden: !update,
              render: (_, item) => (
                <Button size="small" onClick={() => setEditor(item)}>
                  {t('sales.edit')}
                </Button>
              ),
            },
          ]}
        />
      )}
      {editor && (editor === 'new' ? create : update) && (
        <CustomerEditor customer={editor === 'new' ? undefined : editor} onClose={() => setEditor(undefined)} />
      )}
    </BusinessPage>
  )
}
