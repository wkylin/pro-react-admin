import { useState } from 'react'
import { App, Button, Empty, Form, Grid, Input, Space, Table, Tag } from 'antd'
import { PlusOutlined } from '@ant-design/icons'
import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { sales, errorKey } from '../api/sales'
import { nextStage, stages, type Customer, type Stage, type Opportunity } from '../model/types'
import { useListFilters, useSales, useSalesAccess, refreshSales } from '../model/useSales'
import { amount, Filters, Editor, LoadError } from './Common'
import { OpportunityEditor } from './Editors'
import styles from '../pages/sales.module.less'

const colors = { discovery: 'default', proposal: 'blue', negotiation: 'orange', won: 'success', lost: 'default' }

export default function Opportunities({ customer }: { customer?: Customer }) {
  const { t, i18n } = useTranslation()
  const { message } = App.useApp()
  const { create, update } = useSalesAccess()
  const compact = !Grid.useBreakpoint().lg
  const filters = useListFilters<Stage>(customer ? 5 : 15)
  const { data, loading, error } = useSales(sales.opportunities, {
    ...filters.query,
    stage: filters.filter,
    customerId: customer?.id,
  })
  const [creating, setCreating] = useState(false)
  const [closing, setClosing] = useState<{ item: Opportunity; stage: 'won' | 'lost' }>()
  const [pending, setPending] = useState<string>()
  const money = (value: number) => amount(value, i18n.language)
  async function advance(item: Opportunity, stage: Stage) {
    if (pending) return
    setPending(item.id)
    try {
      await sales.changeStage(item, stage)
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
      </Space>
    )
  }
  const stageTag = (stage: Stage) => <Tag color={colors[stage]}>{t(`crm.stages.${stage}`)}</Tag>
  return (
    <section className={styles.pipeline} aria-label={t('crm.opportunityRecords')}>
      <div className={styles.row}>
        <h2>{t(customer ? 'crm.relatedOpportunities' : 'crm.pipelineSummary')}</h2>
        {create && (
          <Button type="primary" icon={<PlusOutlined />} onClick={() => setCreating(true)}>
            {t('crm.newOpportunity')}
          </Button>
        )}
      </div>
      {data && (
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
      )}
      <Filters
        filters={filters}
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
            current: filters.page,
            total: data?.total,
            pageSize: filters.pageSize,
            onChange: filters.setPage,
            responsive: true,
            showSizeChanger: false,
            showTotal: (count) => t('crm.opportunityCount', { count }),
          }}
          locale={{
            emptyText: (
              <Empty
                image={Empty.PRESENTED_IMAGE_SIMPLE}
                description={t(
                  !filters.filter && !filters.search && create ? 'sales.firstOpportunity' : 'crm.noOpportunities'
                )}
              />
            ),
          }}
          columns={[
            {
              title: t('crm.opportunityTitle'),
              key: 'title',
              render: (_, item) => (
                <div className={styles.stack}>
                  <strong>{item.title}</strong>
                  {!customer && (
                    <Link to={'/sales/customers/' + encodeURIComponent(item.customerId)}>{item.customerName}</Link>
                  )}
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
              width: 245,
              responsive: ['lg'],
              hidden: !update,
              render: (_, item) => actions(item),
            },
          ]}
        />
      )}
      {creating && create && <OpportunityEditor customer={customer} onClose={() => setCreating(false)} />}
      {closing && update && (
        <Editor<{ reason?: string }>
          title={t(closing.stage === 'won' ? 'crm.advance.won' : 'crm.markLost')}
          confirm={closing.stage === 'won' ? t('crm.advance.won') : undefined}
          success={t('crm.stageUpdated')}
          onClose={() => setClosing(undefined)}
          save={({ reason }) => sales.changeStage(closing.item, closing.stage, reason)}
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
    </section>
  )
}
