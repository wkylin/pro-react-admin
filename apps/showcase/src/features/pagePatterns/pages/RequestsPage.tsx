import { useCallback, useMemo, useState } from 'react'
import { Alert, Button, Select, Space, Tag, Typography, type TableProps } from 'antd'
import { PlusOutlined } from '@ant-design/icons'
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router-dom'
import { useActiveSearchParams } from '@platform/keep-alive'
import { ResourceListPage } from '@pro-react-admin/business-ui'
import { readListQuery, writeListQuery, type ListQuery } from '@pro-react-admin/data'
import { useResourceList } from '@pro-react-admin/data/browser'
import { useExampleRequests } from '../model/ExampleRequestsProvider'
import type { ExampleRequest, RequestCategory, RequestStatus } from '../model/requests'

const statuses: RequestStatus[] = ['pending', 'active', 'done']
const categories: RequestCategory[] = ['operations', 'support', 'finance']

export default function RequestsPage() {
  const { t, i18n } = useTranslation()
  const navigate = useNavigate()
  const provider = useExampleRequests()
  const [params, setSearchParams] = useActiveSearchParams()
  const query = useMemo(() => {
    const next = readListQuery(params)
    if (!params.get('size')) next.pageSize = 8
    if (!params.get('sort')) {
      next.sort = 'createdAt'
      next.order = 'desc'
    }
    return next
  }, [params])
  const setQuery = useCallback(
    (update: ListQuery | ((current: ListQuery) => ListQuery)) =>
      setSearchParams(
        (previous) => {
          const current = readListQuery(previous)
          if (!previous.get('size')) current.pageSize = 8
          if (!previous.get('sort')) {
            current.sort = 'createdAt'
            current.order = 'desc'
          }
          const next = typeof update === 'function' ? update(current) : update
          return writeListQuery(previous, next)
        },
        { replace: true }
      ),
    [setSearchParams]
  )
  const onPageOverflow = useCallback((page: number) => setQuery((current) => ({ ...current, page })), [setQuery])
  const list = useResourceList(provider, 'requests', query, onPageOverflow)
  const status = typeof query.filters?.status === 'string' ? query.filters.status : undefined
  const category = typeof query.filters?.category === 'string' ? query.filters.category : undefined
  const [selected, setSelected] = useState<ExampleRequest[]>([])
  const columns = useMemo<TableProps<ExampleRequest>['columns']>(
    () => [
      {
        title: t('patterns.title'),
        dataIndex: 'title',
        sorter: true,
        sortOrder: query.sort === 'title' ? (query.order === 'desc' ? 'descend' : 'ascend') : null,
        render: (_, record) => (
          <Space orientation="vertical" size={0}>
            <Button type="link" onClick={() => navigate(`/patterns/requests/${record.id}`)}>
              {record.title}
            </Button>
            <Typography.Text type="secondary">{record.id}</Typography.Text>
          </Space>
        ),
      },
      { title: t('patterns.owner'), dataIndex: 'owner' },
      {
        title: t('patterns.categoryLabel'),
        dataIndex: 'category',
        render: (value: RequestCategory) => t(`patterns.category.${value}`),
      },
      {
        title: t('patterns.statusLabel'),
        dataIndex: 'status',
        render: (value: RequestStatus) => (
          <Tag color={value === 'done' ? 'success' : value === 'active' ? 'processing' : 'default'}>
            {t(`patterns.status.${value}`)}
          </Tag>
        ),
      },
      {
        title: t('patterns.createdAt'),
        dataIndex: 'createdAt',
        sorter: true,
        sortOrder: query.sort === 'createdAt' ? (query.order === 'asc' ? 'ascend' : 'descend') : null,
        render: (value: string) => new Date(value).toLocaleDateString(i18n.resolvedLanguage),
      },
      {
        title: t('patterns.table.actions'),
        key: 'actions',
        render: (_, record) => (
          <Button type="link" onClick={() => navigate(`/patterns/requests/${record.id}`)}>
            {t('patterns.viewDetail')}
          </Button>
        ),
      },
    ],
    [i18n.resolvedLanguage, navigate, query.order, query.sort, t]
  )

  return (
    <ResourceListPage
      title={t('patterns.listTitle')}
      description={t('patterns.listDescription')}
      eyebrow={<Tag>{t('patterns.eyebrow')}</Tag>}
      notice={
        <Alert type="info" showIcon title={t('patterns.demoNotice')} description={t('patterns.demoDescription')} />
      }
      onSearch={(value) => setQuery((current) => ({ ...current, page: 1, search: value.trim() || undefined }))}
      searchValue={query.search}
      searchPlaceholder={t('patterns.searchPlaceholder')}
      searchLabel={t('patterns.search')}
      searchButtonText={t('patterns.query')}
      onReset={() =>
        setQuery((current) => ({
          ...current,
          page: 1,
          search: undefined,
          filters: undefined,
        }))
      }
      resetText={t('patterns.reset')}
      onReload={list.reload}
      error={list.error}
      retryText={t('patterns.retry')}
      refreshText={t('patterns.query')}
      showIndex
      indexTitle={t('patterns.table.index')}
      columnSettings={{
        storageKey: 'patterns.requests',
        settingsText: t('patterns.table.columnSettings'),
        allText: t('patterns.table.allColumns'),
        firstText: t('patterns.table.firstColumns'),
        densityText: t('patterns.table.columnSettings'),
      }}
      exportFilename="requests"
      exportColumns={['id', 'title', 'owner', 'category', 'status', 'createdAt']}
      exportCsvText={t('admin.exportCsv')}
      exportJsonText={t('admin.exportJson')}
      selectedText={(count) => t('admin.selectedCount', { count })}
      onSelectedRowKeysChange={(_, rows) => setSelected(rows)}
      batchActions={
        <Button
          danger
          onClick={() => {
            void Promise.all(selected.map((row) => provider.remove('requests', row.id))).then(() => {
              setSelected([])
              list.reload()
            })
          }}
        >
          {t('admin.batchDelete')}
        </Button>
      }
      filters={
        <>
          <Select
            aria-label={t('patterns.statusLabel')}
            allowClear
            placeholder={t('patterns.allStatuses')}
            options={statuses.map((value) => ({ value, label: t(`patterns.status.${value}`) }))}
            value={status}
            onChange={(value) =>
              setQuery((current) => ({ ...current, page: 1, filters: { ...current.filters, status: value } }))
            }
          />
          <Select
            aria-label={t('patterns.categoryLabel')}
            allowClear
            placeholder={t('patterns.categoryPlaceholder')}
            options={categories.map((value) => ({ value, label: t(`patterns.category.${value}`) }))}
            value={category}
            onChange={(value) =>
              setQuery((current) => ({ ...current, page: 1, filters: { ...current.filters, category: value } }))
            }
          />
        </>
      }
      columns={columns}
      dataSource={list.data.items}
      loading={list.loading}
      locale={{ emptyText: t('patterns.empty') }}
      pagination={{
        current: query.page,
        pageSize: query.pageSize,
        total: list.data.total,
        showSizeChanger: true,
      }}
      onTableChange={(pagination, _, sorter) => {
        const sort = Array.isArray(sorter) ? sorter[0] : sorter
        setQuery((current) => ({
          ...current,
          page: pagination.current ?? 1,
          pageSize: pagination.pageSize ?? current.pageSize,
          sort: sort.order ? String(sort.field) : 'createdAt',
          order: sort.order === 'ascend' ? 'asc' : 'desc',
        }))
      }}
      actions={
        <Space wrap>
          <Button onClick={() => navigate('/patterns/step-form')}>{t('patterns.stepForm')}</Button>
          <Button type="primary" icon={<PlusOutlined />} onClick={() => navigate('/patterns/basic-form')}>
            {t('patterns.createRequest')}
          </Button>
        </Space>
      }
    />
  )
}
