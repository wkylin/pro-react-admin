import { useState } from 'react'
import { App, Button, Empty, Form, Grid, Input, Select, Space, Tag } from 'antd'
import { PlusOutlined } from '@ant-design/icons'
import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { ResourceListPage } from '@pro-react-admin/business-ui'
import { FieldGuard } from '@pro-react-admin/app-shell'
import { sales, errorKey } from '../api/sales'
import { CustomerEditor } from '../components/Editors'
import { Editor } from '../components/Common'
import type { Customer, CustomerDraft } from '../model/types'
import { refreshSales, useSales, useSalesAccess, useSalesListQuery } from '../model/useSales'
import styles from './sales.module.less'

function parseImportRows(text: string): CustomerDraft[] {
  return text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => {
      const [company, contact, email, phone] = line.split(',').map((part) => part.trim())
      if (!company || !contact || !email) throw new Error('invalid_import')
      return { company, contact, email, ...(phone ? { phone } : {}) }
    })
}

function downloadExport(filename: string, rows: unknown[]) {
  const blob = new Blob([JSON.stringify(rows, null, 2)], { type: 'application/json' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  link.click()
  URL.revokeObjectURL(url)
}

export default function CustomersPage() {
  const { t } = useTranslation()
  const { message } = App.useApp()
  const { create, update, import: canImport, export: canExport } = useSalesAccess()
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
  const [importing, setImporting] = useState(false)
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
                    <span>{item.email || t('crm.notProvided')}</span>
                  </FieldGuard>
                  <FieldGuard permission="crm:phone" fallback={<span>{t('crm.phoneHidden')}</span>}>
                    <span>{item.phone || t('crm.notProvided')}</span>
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
                <span className={styles.muted}>{item.email || t('crm.notProvided')}</span>
              </FieldGuard>
              <FieldGuard
                permission="crm:phone"
                fallback={<span className={styles.muted}>{t('crm.phoneHidden')}</span>}
              >
                <span className={styles.muted}>{item.phone || t('crm.notProvided')}</span>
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
        <Space wrap>
          {canExport && (
            <Button
              onClick={() =>
                void sales.exportCustomers().then(
                  (result) => {
                    if (result.pending) {
                      void message.info(t('crm.exportPending'))
                      return
                    }
                    downloadExport('customers.json', result.items)
                    void message.success(t('crm.exported'))
                  },
                  (cause) => message.error(t(errorKey(cause, 'sales.loadFailed')))
                )
              }
            >
              {t('crm.exportCustomers')}
            </Button>
          )}
          {canImport && <Button onClick={() => setImporting(true)}>{t('crm.importCustomers')}</Button>}
          {create && (
            <Button type="primary" icon={<PlusOutlined />} onClick={() => setEditor('new')}>
              {t('crm.newCustomer')}
            </Button>
          )}
        </Space>
      }
    >
      {editor && (editor === 'new' ? create : update) && (
        <CustomerEditor customer={editor === 'new' ? undefined : editor} onClose={() => setEditor(undefined)} />
      )}
      {importing && canImport && (
        <Editor<{ rows: string }>
          title={t('crm.importCustomers')}
          onClose={() => setImporting(false)}
          success={(result) =>
            result && typeof result === 'object' && 'pending' in result && result.pending
              ? null
              : t('crm.imported', {
                  count:
                    result && typeof result === 'object' && 'created' in result && typeof result.created === 'number'
                      ? result.created
                      : 0,
                })
          }
          save={async ({ rows }) => {
            let parsed: CustomerDraft[]
            try {
              parsed = parseImportRows(rows)
            } catch {
              throw Object.assign(new Error('invalid_import'), { status: 400 })
            }
            if (!parsed.length) throw Object.assign(new Error('invalid_import'), { status: 400 })
            const result = await sales.importCustomers(parsed)
            if (result.pending) void message.info(t('crm.importPending'))
            return result
          }}
        >
          <p>{t('crm.importHint')}</p>
          <Form.Item name="rows" rules={[{ required: true, message: t('crm.importInvalid') }]}>
            <Input.TextArea aria-label={t('crm.importCustomers')} rows={8} />
          </Form.Item>
        </Editor>
      )}
    </ResourceListPage>
  )
}
