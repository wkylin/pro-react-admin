import { useState } from 'react'
import { App, Button, Empty, Form, Grid, Input, Select, Space, Table, Tag, type TableProps } from 'antd'
import { PlusOutlined } from '@ant-design/icons'
import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { ResourceListPage } from '@pro-react-admin/business-ui'
import { sales, errorKey } from '../api/sales'
import { nextStage, stages, type Customer, type Stage, type Opportunity } from '../model/types'
import { useListFilters, useSales, useSalesAccess, useSalesListQuery, refreshSales } from '../model/useSales'
import { amount, Filters, Editor, LoadError } from './Common'
import { OpportunityEditor } from './Editors'
import { AdministrationProvider } from '@admin/features/administration/model/AdministrationProvider'
import AccessProposalModal, { type PendingProposal } from '@admin/features/administration/pages/AccessProposalModal'
import styles from '../pages/sales.module.less'

const colors = { discovery: 'default', proposal: 'blue', negotiation: 'orange', won: 'success', lost: 'default' }

export default function Opportunities({ customer }: { customer?: Customer }) {
  return (
    <AdministrationProvider>
      {customer ? <OpportunityRecords customer={customer} nested /> : <OpportunityRecords nested={false} />}
    </AdministrationProvider>
  )
}

function OpportunityRecords({ customer, nested }: { customer?: Customer; nested: boolean }) {
  const { t, i18n } = useTranslation()
  const { message } = App.useApp()
  const { create, update } = useSalesAccess()
  const compact = !Grid.useBreakpoint().lg
  const localFilters = useListFilters<Stage>(nested ? 5 : 15)
  const urlFilters = useSalesListQuery(15)
  const stage = nested
    ? localFilters.filter
    : typeof urlFilters.query.filters?.stage === 'string'
      ? (urlFilters.query.filters.stage as Stage)
      : undefined
  const search = nested ? localFilters.search : urlFilters.query.search
  const page = nested ? localFilters.page : urlFilters.query.page
  const pageSize = nested ? localFilters.pageSize : urlFilters.query.pageSize
  const { data, loading, error } = useSales(sales.opportunities, {
    page,
    pageSize,
    search: search || undefined,
    stage,
    customerId: customer?.id,
  })
  const [creating, setCreating] = useState(false)
  const [closing, setClosing] = useState<{ item: Opportunity; stage: 'won' | 'lost'; approval?: boolean }>()
  const [pending, setPending] = useState<string>()
  const [proposal, setProposal] = useState<PendingProposal>()
  const proposeStage = (item: Opportunity, stage: Stage, lostReason?: string) =>
    setProposal({
      change: {
        kind: 'opportunity',
        targetId: item.id,
        change: { expectedStage: item.stage, stage, ...(lostReason ? { lostReason } : {}) },
      },
      target: item.title,
      created: false,
    })
  const money = (value: number) => amount(value, i18n.language)
  async function advance(item: Opportunity, next: Stage) {
    if (pending) return
    setPending(item.id)
    try {
      await sales.changeStage(item, next)
      void message.success(t('crm.stageUpdated'))
    } catch (cause) {
      void message.error(t(errorKey(cause, 'crm.saveFailed')))
    } finally {
      setPending(undefined)
      refreshSales()
    }
  }
  function actions(item: Opportunity) {
    if (item.stage === 'won' || item.stage === 'lost') return <span className={styles.muted}>{t('crm.closed')}</span>
    const next = nextStage[item.stage]
    return (
      <Space wrap size="small">
        <Button
          size="small"
          aria-label={t(`crm.advance.${next}`)}
          disabled={!!pending || loading}
          loading={pending === item.id}
          onClick={() => (next === 'won' ? setClosing({ item, stage: next }) : void advance(item, next))}
        >
          {t(`crm.advance.${next}`)}
        </Button>
        <Button
          size="small"
          type="text"
          disabled={!!pending || loading}
          onClick={() => setClosing({ item, stage: 'lost' })}
        >
          {t('crm.markLost')}
        </Button>
        <Button size="small" disabled={!!pending || loading} onClick={() => proposeStage(item, next)}>
          {t('crm.submitApproval')}
        </Button>
        <Button
          size="small"
          type="text"
          disabled={!!pending || loading}
          onClick={() => setClosing({ item, stage: 'lost', approval: true })}
        >
          {t('crm.submitLostApproval')}
        </Button>
      </Space>
    )
  }
  const stageTag = (value: Stage) => <Tag color={colors[value]}>{t(`crm.stages.${value}`)}</Tag>
  const columns: TableProps<Opportunity>['columns'] = [
    {
      title: t('crm.opportunityTitle'),
      key: 'title',
      render: (_, item) => (
        <div className={styles.stack}>
          <strong>{item.title}</strong>
          {!customer && <Link to={'/sales/customers/' + encodeURIComponent(item.customerId)}>{item.customerName}</Link>}
          {compact && (
            <>
              <Space wrap>
                {stageTag(item.stage)}
                <strong>{money(item.amountCents)}</strong>
              </Space>
              <span className={styles.muted}>
                {t('crm.expectedClose')} · {item.expectedCloseOn}
              </span>
            </>
          )}
          {item.lostReason && (
            <span className={styles.muted}>
              {t('crm.lostReason')} · {item.lostReason}
            </span>
          )}
          {compact && update && actions(item)}
        </div>
      ),
    },
    { title: t('crm.stage'), dataIndex: 'stage', width: 126, responsive: ['lg'], render: stageTag },
    {
      title: t('crm.amount'),
      dataIndex: 'amountCents',
      align: 'right',
      width: 155,
      responsive: ['lg'],
      render: money,
    },
    { title: t('crm.expectedClose'), dataIndex: 'expectedCloseOn', width: 170, responsive: ['lg'] },
    {
      title: t('crm.actions'),
      key: 'actions',
      width: 420,
      responsive: ['lg'],
      hidden: !update,
      render: (_, item) => actions(item),
    },
  ]
  const summary = data && (
    <dl className={styles.summary}>
      <div>
        <dt>{t('crm.openCount')}</dt>
        <dd>{data.summary.openCount}</dd>
      </div>
      <div>
        <dt>{t('crm.openAmount')}</dt>
        <dd>{money(data.summary.openAmountCents)}</dd>
      </div>
      <div>
        <dt>{t('crm.wonAmount')}</dt>
        <dd>{money(data.summary.wonAmountCents)}</dd>
      </div>
    </dl>
  )
  const editors = (
    <>
      {creating && create && <OpportunityEditor customer={customer} onClose={() => setCreating(false)} />}
      {closing && update && (
        <Editor<{ reason?: string }>
          title={t(
            closing.approval ? 'crm.submitLostApproval' : closing.stage === 'won' ? 'crm.advance.won' : 'crm.markLost'
          )}
          confirm={
            closing.approval ? t('crm.submitLostApproval') : closing.stage === 'won' ? t('crm.advance.won') : undefined
          }
          success={closing.approval ? t('admin.accessPreview') : t('crm.stageUpdated')}
          onClose={() => setClosing(undefined)}
          save={({ reason }) => {
            if (closing.approval) {
              proposeStage(closing.item, closing.stage, reason)
              return Promise.resolve()
            }
            return sales.changeStage(closing.item, closing.stage, reason)
          }}
        >
          <p>{closing.item.title}</p>
          {closing.stage === 'won' ? (
            <p>{t('crm.winConfirm')}</p>
          ) : (
            <Form.Item
              name="reason"
              label={t('crm.lostReason')}
              rules={[
                {
                  required: true,
                  min: 4,
                  max: 500,
                  whitespace: true,
                  transform: (value?: string) => value?.trim(),
                  message: t('crm.errors.lostReason'),
                },
              ]}
            >
              <Input.TextArea aria-label={t('crm.lostReason')} rows={3} maxLength={500} />
            </Form.Item>
          )}
        </Editor>
      )}
    </>
  )
  if (!nested) {
    return (
      <ResourceListPage
        title={t('crm.opportunitiesTitle')}
        description={t('crm.opportunitiesDescription')}
        notice={summary}
        onSearch={urlFilters.search}
        searchValue={urlFilters.query.search}
        searchPlaceholder={t('crm.searchOpportunities')}
        searchLabel={t('crm.searchOpportunities')}
        onReload={refreshSales}
        error={error ? t(error) : undefined}
        retryText={t('admin.retry')}
        refreshText={t('sales.refresh')}
        columnSettings={{
          storageKey: 'sales.opportunities',
          settingsText: t('patterns.table.columnSettings'),
          allText: t('patterns.table.allColumns'),
          firstText: t('patterns.table.firstColumns'),
          densityText: t('patterns.table.columnSettings'),
        }}
        exportFilename="opportunities"
        exportColumns={['id', 'title', 'customerName', 'stage', 'amountCents', 'expectedCloseOn']}
        exportCsvText={t('admin.exportCsv')}
        exportJsonText={t('admin.exportJson')}
        selectedText={(count) => t('admin.selectedCount', { count })}
        tableClassName={styles.table}
        filters={
          <>
            <Select<Stage>
              aria-label={t('crm.stage')}
              className={styles.filter}
              allowClear
              placeholder={t('crm.allStages')}
              options={stages.map((value) => ({ value, label: t(`crm.stages.${value}`) }))}
              value={stage}
              onChange={(value) => urlFilters.setFilter('stage', value)}
            />
            {(stage || urlFilters.query.search) && (
              <Button type="text" onClick={urlFilters.reset}>
                {t('crm.clearFilters')}
              </Button>
            )}
          </>
        }
        locale={{
          emptyText: (
            <Empty
              image={Empty.PRESENTED_IMAGE_SIMPLE}
              description={t(!stage && !search && create ? 'sales.firstOpportunity' : 'crm.noOpportunities')}
            />
          ),
        }}
        columns={columns}
        dataSource={data?.items ?? []}
        loading={loading}
        size="middle"
        pagination={{
          current: page,
          total: data?.total,
          pageSize,
          responsive: true,
          showSizeChanger: false,
          showTotal: (count) => t('crm.opportunityCount', { count }),
        }}
        onTableChange={(pagination) => {
          urlFilters.setQuery((current) => ({
            ...current,
            page: pagination.current ?? 1,
            pageSize: pagination.pageSize ?? current.pageSize,
          }))
        }}
        actions={
          create && (
            <Button type="primary" icon={<PlusOutlined />} onClick={() => setCreating(true)}>
              {t('crm.newOpportunity')}
            </Button>
          )
        }
      >
        {editors}
        {proposal && <AccessProposalModal pending={proposal} onClose={() => setProposal(undefined)} />}
      </ResourceListPage>
    )
  }
  return (
    <section className={styles.pipeline} aria-label={t('crm.opportunityRecords')}>
      <div className={styles.row}>
        <h2>{t('crm.relatedOpportunities')}</h2>
        {create && (
          <Button type="primary" icon={<PlusOutlined />} onClick={() => setCreating(true)}>
            {t('crm.newOpportunity')}
          </Button>
        )}
      </div>
      {summary}
      <Filters
        filters={localFilters}
        label={t('crm.searchOpportunities')}
        field={t('crm.stage')}
        all={t('crm.allStages')}
        options={stages.map((value) => ({ value, label: t(`crm.stages.${value}`) }))}
      />
      {error ? (
        <LoadError error={error} />
      ) : (
        <Table<Opportunity>
          rowKey="id"
          loading={loading}
          size="middle"
          className={styles.table}
          dataSource={data?.items ?? []}
          tableLayout="fixed"
          pagination={{
            current: page,
            total: data?.total,
            pageSize,
            onChange: localFilters.setPage,
            responsive: true,
            showSizeChanger: false,
            showTotal: (count) => t('crm.opportunityCount', { count }),
          }}
          locale={{
            emptyText: (
              <Empty
                image={Empty.PRESENTED_IMAGE_SIMPLE}
                description={t(!stage && !search && create ? 'sales.firstOpportunity' : 'crm.noOpportunities')}
              />
            ),
          }}
          columns={columns}
        />
      )}
      {editors}
      {proposal && <AccessProposalModal pending={proposal} onClose={() => setProposal(undefined)} />}
    </section>
  )
}
