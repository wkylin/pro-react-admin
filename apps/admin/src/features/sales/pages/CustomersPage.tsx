import { useState } from 'react'
import { Button, Empty, Grid, Select, Tag } from 'antd'
import { PlusOutlined } from '@ant-design/icons'
import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { ResourceListPage } from '@pro-react-admin/business-ui'
import { FieldGuard } from '@pro-react-admin/app-shell'
import { sales } from '../api/sales'
import { CustomerEditor } from '../components/Editors'
import type { Customer } from '../model/types'
import { refreshSales, useSales, useSalesAccess, useSalesListQuery } from '../model/useSales'
import styles from './sales.module.less'

export default function CustomersPage() {
  const { t } = useTranslation()
  const { create, update } = useSalesAccess()
  const list = useSalesListQuery()
  const status =
    typeof list.query.filters?.status === 'string' ? (list.query.filters.status as Customer['status']) : undefined
  const { data, error, loading } = useSales(sales.customers, {
    page: list.query.page,
    pageSize: list.query.pageSize,
    search: list.query.search,
    status,
  })
  const [editor, setEditor] = useState<Customer | 'new'>()
  const compact = !Grid.useBreakpoint().lg
  const statusTag = (item: Customer) => (
    <Tag color={item.status === 'customer' ? 'success' : 'blue'}>{t(`crm.statuses.${item.status}`)}</Tag>
  )
  const next = (item: Customer) => item.nextFollowUpOn || t('crm.notScheduled')
  return (
    <ResourceListPage
      title={t('crm.customersTitle')}
      description={t('sales.customersIntro')}
      onSearch={list.search}
      searchValue={list.query.search}
      searchPlaceholder={t('crm.searchCustomers')}
      searchLabel={t('crm.searchCustomers')}
      onReload={refreshSales}
      error={error ? t(error) : undefined}
      retryText={t('admin.retry')}
      refreshText={t('sales.refresh')}
      columnSettings={{
        storageKey: 'sales.customers',
        settingsText: t('patterns.table.columnSettings'),
        allText: t('patterns.table.allColumns'),
        firstText: t('patterns.table.firstColumns'),
        densityText: t('patterns.table.columnSettings'),
      }}
      exportFilename="customers"
      exportColumns={['id', 'company', 'contact', 'email', 'ownerName', 'status']}
      exportCsvText={t('admin.exportCsv')}
      exportJsonText={t('admin.exportJson')}
      selectedText={(count) => t('admin.selectedCount', { count })}
      tableClassName={styles.table}
      filters={
        <>
          <Select<Customer['status']>
            aria-label={t('crm.status')}
            className={styles.filter}
            allowClear
            placeholder={t('crm.allStatuses')}
            options={(['lead', 'customer'] as const).map((value) => ({ value, label: t(`crm.statuses.${value}`) }))}
            value={status}
            onChange={(value) => list.setFilter('status', value)}
          />
          {(status || list.query.search) && (
            <Button type="text" onClick={list.reset}>
              {t('crm.clearFilters')}
            </Button>
          )}
        </>
      }
      locale={{
        emptyText: (
          <Empty
            image={Empty.PRESENTED_IMAGE_SIMPLE}
            description={t(!status && !list.query.search && create ? 'sales.firstCustomer' : 'crm.noCustomers')}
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
                  {statusTag(item)}
                  <span>{item.contact}</span>
                  <FieldGuard permission="crm:email" fallback={<span>{t('crm.emailHidden')}</span>}>
                    <span>{item.email || t('crm.emailHidden')}</span>
                  </FieldGuard>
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
              <FieldGuard
                permission="crm:email"
                fallback={<span className={styles.muted}>{t('crm.emailHidden')}</span>}
              >
                <span className={styles.muted}>{item.email || t('crm.emailHidden')}</span>
              </FieldGuard>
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
          render: (_, item) => statusTag(item),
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
      dataSource={data?.items ?? []}
      loading={loading}
      size="middle"
      pagination={{
        current: list.query.page,
        pageSize: list.query.pageSize,
        total: data?.total,
        showSizeChanger: false,
        showTotal: (count) => t('crm.customerCount', { count }),
      }}
      onTableChange={(pagination) => {
        list.setQuery((current) => ({
          ...current,
          page: pagination.current ?? 1,
          pageSize: pagination.pageSize ?? current.pageSize,
        }))
      }}
      actions={
        create && (
          <Button type="primary" icon={<PlusOutlined />} onClick={() => setEditor('new')}>
            {t('crm.newCustomer')}
          </Button>
        )
      }
    >
      {editor && (editor === 'new' ? create : update) && (
        <CustomerEditor customer={editor === 'new' ? undefined : editor} onClose={() => setEditor(undefined)} />
      )}
    </ResourceListPage>
  )
}
