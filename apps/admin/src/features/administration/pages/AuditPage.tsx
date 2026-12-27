import { useCallback, useEffect, useState } from 'react'
import {
  Alert,
  Button,
  DatePicker,
  Descriptions,
  Drawer,
  Grid,
  Input,
  Select,
  Space,
  Switch,
  Table,
  Tag,
  Typography,
  type TableProps,
} from 'antd'
import dayjs from 'dayjs'
import { useTranslation } from 'react-i18next'
import type { ListQuery } from '@pro-react-admin/data'
import { useActivate } from '@platform/keep-alive'
import { useResourceList } from '../model/useResourceList'
import { useAdministration } from '../model/AdministrationProvider'
import { exportAuditLog } from '../api/auditExport'
import { operations, type AuditArchive, type AuditIntegrity } from '../api/operations'
import type { AuditEntry } from '../model/resources'
import ResourceWorkspace from './ResourceWorkspace'
import styles from './workspace.module.less'

const filterValue = (filters: ListQuery['filters'], key: string) => {
  const value = filters?.[key]
  return typeof value === 'string' ? value : ''
}

const auditErrorKeys: Record<string, string> = {
  invalid_url: 'admin.auditWebhookUrlRequired',
  invalid_webhook_url: 'admin.auditWebhookUrlInvalid',
  invalid_secret: 'admin.auditWebhookSecretInvalid',
  invalid_before: 'admin.auditArchiveBeforeInvalid',
  forbidden: 'admin.auditOpsForbidden',
}

const apiErrorCode = (reason: unknown) => {
  if (reason && typeof reason === 'object') {
    const payload = 'response' in reason ? (reason as { response?: unknown }).response : undefined
    if (payload && typeof payload === 'object') {
      if ('error' in payload && typeof (payload as { error?: unknown }).error === 'string') {
        return (payload as { error: string }).error
      }
      const nested = (payload as { data?: { error?: unknown } }).data?.error
      if (typeof nested === 'string') return nested
    }
  }
  if (typeof reason === 'string' && /^[a-z0-9_]+$/.test(reason)) return reason
  if (reason instanceof Error && /^[a-z0-9_]+$/.test(reason.message)) return reason.message
  return undefined
}

const auditErrorMessage = (reason: unknown, translate: (key: string) => string, fallback: string) => {
  const code = apiErrorCode(reason)
  if (code && auditErrorKeys[code]) return translate(auditErrorKeys[code])
  if (reason instanceof Error && reason.message && !/^[a-z0-9_]+$/.test(reason.message)) return reason.message
  if (typeof reason === 'string' && reason && !/^[a-z0-9_]+$/.test(reason)) return reason
  return fallback
}

const webhookUrlIssue = (value: string) => {
  const url = value.trim()
  if (!url) return 'invalid_url'
  try {
    const parsed = new URL(url)
    if (parsed.protocol !== 'https:' || parsed.username || parsed.password) return 'invalid_webhook_url'
  } catch {
    return 'invalid_webhook_url'
  }
  return undefined
}

export default function AuditPage() {
  const { t, i18n } = useTranslation()
  const screens = Grid.useBreakpoint()
  const { provider, demo } = useAdministration()
  const list = useResourceList('audit')
  const [selected, setSelected] = useState<AuditEntry | null>(null)
  const [exporting, setExporting] = useState(false)
  const [integrity, setIntegrity] = useState<AuditIntegrity>()
  const [archives, setArchives] = useState<AuditArchive[]>([])
  const [archiveBefore, setArchiveBefore] = useState('')
  const [webhookUrl, setWebhookUrl] = useState('')
  const [webhookSecret, setWebhookSecret] = useState('')
  const [webhookEnabled, setWebhookEnabled] = useState(false)
  const [opsError, setOpsError] = useState<string>()
  const [opsNotice, setOpsNotice] = useState<string>()
  const loadOps = useCallback(() => {
    if (demo) return
    void operations.listArchives().then(setArchives, () => setArchives([]))
    void operations.getWebhook().then(
      (value) => {
        setWebhookUrl(value.url ?? '')
        setWebhookEnabled(Boolean(value.enabled))
      },
      () => undefined
    )
  }, [demo])
  useEffect(() => {
    loadOps()
  }, [loadOps])
  useActivate(loadOps)
  const filters = list.query.filters ?? {}
  const updateFilter = (key: string, value: string) => {
    const next = { ...filters, [key]: value || undefined }
    list.setFilters(next)
  }
  const runExport = async (format: 'csv' | 'json') => {
    setExporting(true)
    try {
      await exportAuditLog({ demo, provider, query: list.query, format })
    } finally {
      setExporting(false)
    }
  }
  const saveWebhook = () => {
    const issue = webhookUrlIssue(webhookUrl)
    if (issue) {
      setOpsNotice(undefined)
      setOpsError(auditErrorMessage(issue, t, t('admin.auditOpsFailed')))
      return
    }
    void operations
      .saveWebhook({
        url: webhookUrl.trim(),
        enabled: webhookEnabled,
        ...(webhookSecret ? { secret: webhookSecret } : {}),
      })
      .then(
        () => {
          setWebhookSecret('')
          setOpsError(undefined)
          setOpsNotice(t('admin.auditWebhookSaved'))
        },
        (reason) => setOpsError(auditErrorMessage(reason, t, t('admin.auditOpsFailed')))
      )
  }
  const archiveRows = () => {
    const before = new Date(archiveBefore)
    if (!archiveBefore || !Number.isFinite(before.getTime())) {
      setOpsNotice(undefined)
      setOpsError(t('admin.auditArchiveBeforeInvalid'))
      return
    }
    void operations.archiveAudit(before.toISOString()).then(
      async (result) => {
        setOpsError(undefined)
        setOpsNotice(t('admin.auditArchived', { count: result.archived }))
        setArchives(await operations.listArchives())
        list.reload()
      },
      (reason) => setOpsError(auditErrorMessage(reason, t, t('admin.auditOpsFailed')))
    )
  }
  const columns: TableProps<AuditEntry>['columns'] = [
    {
      title: screens.md ? t('admin.time') : t('admin.event'),
      dataIndex: 'at',
      render: (at: string, entry) => {
        const time = new Date(at).toLocaleString(i18n.resolvedLanguage)
        return (
          <>
            <span className={styles.desktopTime}>{time}</span>
            <div className={styles.mobileAudit}>
              <div className={styles.auditSummary}>
                <Tag>{t(`admin.${entry.action}`, { defaultValue: entry.action })}</Tag>
                <Typography.Text strong>{entry.actor}</Typography.Text>
              </div>
              <Typography.Text type="secondary">{time}</Typography.Text>
              <div>
                {t('admin.resource')}: {entry.resource}
              </div>
              <div className={styles.auditRecord}>
                <span>{t('admin.record')}:</span>
                {entry.recordId ? (
                  <Typography.Text className={styles.code} copyable>
                    {entry.recordId}
                  </Typography.Text>
                ) : (
                  '—'
                )}
              </div>
            </div>
          </>
        )
      },
    },
    { title: t('admin.actor'), dataIndex: 'actor', responsive: ['md'] },
    {
      title: t('admin.action'),
      dataIndex: 'action',
      responsive: ['md'],
      render: (action: string) => <Tag>{t(`admin.${action}`, { defaultValue: action })}</Tag>,
    },
    { title: t('admin.resource'), dataIndex: 'resource', responsive: ['md'] },
    {
      title: t('admin.auditOutcome'),
      dataIndex: 'outcome',
      responsive: ['md'],
      render: (outcome: string | null | undefined) =>
        outcome ? (
          <Tag color={outcome === 'denied' ? 'error' : 'success'}>
            {outcome === 'denied' ? t('admin.auditOutcomeDenied') : t('admin.auditOutcomeSuccess')}
          </Tag>
        ) : (
          '—'
        ),
    },
    {
      title: t('admin.record'),
      dataIndex: 'recordId',
      responsive: ['md'],
      render: (id: string) =>
        id ? (
          <Typography.Text className={styles.code} copyable>
            {id}
          </Typography.Text>
        ) : (
          '—'
        ),
    },
  ]
  const rangeValue =
    filterValue(filters, 'from') && filterValue(filters, 'to')
      ? ([dayjs(filterValue(filters, 'from')), dayjs(filterValue(filters, 'to'))] as [dayjs.Dayjs, dayjs.Dayjs])
      : null
  return (
    <ResourceWorkspace
      title={t('admin.audit')}
      description={t('admin.auditDescription')}
      searchPlaceholder={t('admin.auditSearchPlaceholder')}
      onSearch={list.search}
      searchValue={list.query.search}
      onReload={list.reload}
      error={list.error ? auditErrorMessage(list.error, t, t('admin.loadFailed')) : undefined}
      actions={
        <Space wrap>
          <Button loading={exporting} onClick={() => void runExport('csv')}>
            {t('admin.auditExportCsv')}
          </Button>
          <Button loading={exporting} onClick={() => void runExport('json')}>
            {t('admin.auditExportJson')}
          </Button>
          {!demo && (
            <Button
              onClick={() =>
                void operations
                  .verifyAudit()
                  .then(setIntegrity, (reason) => setOpsError(auditErrorMessage(reason, t, t('admin.loadFailed'))))
              }
            >
              {t('admin.auditIntegrity')}
            </Button>
          )}
        </Space>
      }
    >
      {opsError && <Alert type="error" showIcon title={opsError} style={{ marginBottom: 12 }} />}
      {opsNotice && <Alert type="success" showIcon title={opsNotice} style={{ marginBottom: 12 }} />}
      {integrity && (
        <Alert
          type={integrity.ok ? 'success' : 'error'}
          showIcon
          title={
            integrity.ok
              ? t('admin.auditIntegrityOk')
              : t('admin.auditIntegrityBroken', { id: integrity.brokenAt || '—' })
          }
          description={`${t('admin.auditChecked', { count: integrity.checked })} · ${t('admin.auditUnchained', {
            count: integrity.unchained,
          })}`}
          style={{ marginBottom: 12 }}
        />
      )}
      {!demo && (
        <div className={styles.auditOps}>
          <section className={styles.auditOpsPanel}>
            <Typography.Title level={5} className={styles.auditOpsTitle}>
              {t('admin.auditArchive')}
            </Typography.Title>
            <div className={styles.auditOpsRow}>
              <Input
                type="datetime-local"
                aria-label={t('admin.auditArchiveBefore')}
                value={archiveBefore}
                onChange={(event) => setArchiveBefore(event.target.value)}
              />
              <Button disabled={!archiveBefore} onClick={archiveRows}>
                {t('admin.auditArchive')}
              </Button>
              <Typography.Text type="secondary">
                {t('admin.auditArchives')}: {archives.length}
              </Typography.Text>
            </div>
          </section>
          <section className={styles.auditOpsPanel}>
            <Typography.Title level={5} className={styles.auditOpsTitle}>
              {t('admin.auditWebhook')}
            </Typography.Title>
            <div className={styles.auditWebhookFields}>
              <Input
                aria-label={t('admin.auditWebhookUrl')}
                placeholder={t('admin.auditWebhookUrl')}
                value={webhookUrl}
                onChange={(event) => setWebhookUrl(event.target.value)}
              />
              <Input.Password
                aria-label={t('admin.auditWebhookSecret')}
                placeholder={t('admin.auditWebhookSecret')}
                value={webhookSecret}
                onChange={(event) => setWebhookSecret(event.target.value)}
              />
            </div>
            <div className={styles.auditWebhookActions}>
              <Switch
                checked={webhookEnabled}
                onChange={setWebhookEnabled}
                checkedChildren={t('admin.auditWebhookEnabled')}
                unCheckedChildren={t('admin.auditWebhookEnabled')}
              />
              <Button onClick={saveWebhook}>{t('admin.auditWebhook')}</Button>
            </div>
          </section>
        </div>
      )}
      <div className={styles.auditFilters}>
        <DatePicker.RangePicker
          className={styles.auditRange}
          showTime
          allowClear
          value={rangeValue}
          aria-label={t('admin.auditTimeRange')}
          onChange={(range) => {
            list.setFilters({
              ...filters,
              from: range?.[0]?.toISOString(),
              to: range?.[1]?.toISOString(),
            })
          }}
        />
        <Input
          allowClear
          aria-label={t('admin.actor')}
          placeholder={t('admin.actor')}
          value={filterValue(filters, 'actor')}
          onChange={(event) => updateFilter('actor', event.target.value)}
        />
        <Input
          allowClear
          aria-label={t('admin.action')}
          placeholder={t('admin.action')}
          value={filterValue(filters, 'action')}
          onChange={(event) => updateFilter('action', event.target.value)}
        />
        <Input
          allowClear
          aria-label={t('admin.resource')}
          placeholder={t('admin.resource')}
          value={filterValue(filters, 'resource')}
          onChange={(event) => updateFilter('resource', event.target.value)}
        />
        <Select
          allowClear
          aria-label={t('admin.auditOutcome')}
          placeholder={t('admin.auditOutcome')}
          className={styles.auditOutcome}
          value={filterValue(filters, 'outcome') || undefined}
          onChange={(value) => updateFilter('outcome', value ?? '')}
          options={[
            { value: 'success', label: t('admin.auditOutcomeSuccess') },
            { value: 'denied', label: t('admin.auditOutcomeDenied') },
          ]}
        />
        <Input
          allowClear
          aria-label={t('admin.auditRequestId')}
          placeholder={t('admin.auditRequestId')}
          value={filterValue(filters, 'requestId')}
          onChange={(event) => updateFilter('requestId', event.target.value)}
        />
        <Button className={styles.auditClear} onClick={() => list.setFilters(undefined)}>
          {t('admin.auditClearFilters')}
        </Button>
      </div>
      <Table
        rowKey="id"
        columns={columns}
        dataSource={list.data.items}
        loading={list.loading}
        size={screens.md ? 'middle' : 'small'}
        scroll={screens.md ? { x: 900 } : undefined}
        locale={{ emptyText: t('admin.auditEmpty') }}
        onRow={(entry) => ({
          onClick: () => setSelected(entry),
          style: { cursor: 'pointer' },
        })}
        pagination={{
          current: list.query.page,
          pageSize: list.query.pageSize,
          total: list.data.total,
          showSizeChanger: true,
          onChange: (page, pageSize) => list.setQuery((current) => ({ ...current, page, pageSize })),
        }}
      />
      <Drawer
        title={t('admin.auditDetail')}
        open={Boolean(selected)}
        onClose={() => setSelected(null)}
        width={screens.md ? 560 : '100%'}
      >
        {selected && (
          <>
            <Descriptions column={1} size="small">
              <Descriptions.Item label={t('admin.time')}>
                {new Date(selected.at).toLocaleString(i18n.resolvedLanguage)}
              </Descriptions.Item>
              <Descriptions.Item label={t('admin.actor')}>{selected.actor}</Descriptions.Item>
              <Descriptions.Item label={t('admin.action')}>{selected.action}</Descriptions.Item>
              <Descriptions.Item label={t('admin.resource')}>{selected.resource}</Descriptions.Item>
              <Descriptions.Item label={t('admin.record')}>{selected.recordId || '—'}</Descriptions.Item>
              <Descriptions.Item label={t('admin.auditOutcome')}>{selected.outcome || '—'}</Descriptions.Item>
              <Descriptions.Item label={t('admin.auditRequestId')}>{selected.requestId || '—'}</Descriptions.Item>
              <Descriptions.Item label={t('admin.auditIp')}>{selected.ipAddress || '—'}</Descriptions.Item>
              <Descriptions.Item label={t('admin.auditUserAgent')}>{selected.userAgent || '—'}</Descriptions.Item>
            </Descriptions>
            <Typography.Title level={5}>{t('admin.auditBefore')}</Typography.Title>
            <pre className={styles.auditDiff}>
              {selected.before == null ? t('admin.auditNoDiff') : JSON.stringify(selected.before, null, 2)}
            </pre>
            <Typography.Title level={5}>{t('admin.auditAfter')}</Typography.Title>
            <pre className={styles.auditDiff}>
              {selected.after == null ? t('admin.auditNoDiff') : JSON.stringify(selected.after, null, 2)}
            </pre>
          </>
        )}
      </Drawer>
    </ResourceWorkspace>
  )
}
