import { useCallback, useEffect, useState } from 'react'
import { Button, Select, Space, Table, Tag, Typography } from 'antd'
import { useTranslation } from 'react-i18next'
import { useActivate, useActiveSearchParams } from '@platform/keep-alive'
import AccessReviewDialog from './AccessReviewDialog'
import PasswordResetPanel from './PasswordResetPanel'
import TransferApprovalPanel from './TransferApprovalPanel'
import type { AccessRequest, AccessStatus } from '../api/accessRequests'
import { accessTargetLabel } from '../api/accessRequests'
import { useAdministration } from '../model/AdministrationProvider'
import { readAccessRequestQuery, writeAccessRequestQuery } from '../model/accessRequestQuery'
import ResourceWorkspace from './ResourceWorkspace'

export default function AccessRequestsPage() {
  const { t } = useTranslation()
  const { access, accessRevision } = useAdministration()
  const [searchParams, setSearchParams] = useActiveSearchParams()
  const { page, status } = readAccessRequestQuery(searchParams)
  const updateView = useCallback(
    ({ nextPage, nextStatus }: { nextPage?: number; nextStatus?: AccessStatus | 'all' }) =>
      setSearchParams((previous) => writeAccessRequestQuery(previous, { nextPage, nextStatus }), { replace: true }),
    [setSearchParams]
  )
  const [items, setItems] = useState<AccessRequest[]>([])
  const [total, setTotal] = useState(0)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string>()
  const [selected, setSelected] = useState<AccessRequest | null>(null)
  const [revision, setRevision] = useState(0)
  const reload = useCallback(() => setRevision((value) => value + 1), [])
  useActivate(reload)
  useEffect(() => {
    let active = true
    setLoading(true)
    void access
      .list({ page, pageSize: 20, status })
      .then(
        (result) => {
          if (!active) return
          setItems(result.items)
          setTotal(result.total)
          setError(undefined)
        },
        (cause) => {
          if (active) setError(cause instanceof Error ? cause.message : t('admin.loadFailed'))
        }
      )
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [access, page, status, revision, accessRevision, t])
  return (
    <ResourceWorkspace
      title={t('admin.accessRequests')}
      description={t('admin.accessRequestsDescription')}
      onReload={reload}
      error={error}
      actions={
        <Select
          aria-label={t('admin.status')}
          value={status ?? 'all'}
          style={{ minWidth: 150 }}
          onChange={(value) => {
            updateView({ nextStatus: value as AccessStatus | 'all', nextPage: 1 })
          }}
          options={['pending', 'approved', 'rejected', 'stale', 'cancelled', 'expired', 'all'].map((value) => ({
            value,
            label: t(`admin.accessStatus.${value}`),
          }))}
        />
      }
    >
      <Table<AccessRequest>
        rowKey="id"
        loading={loading}
        dataSource={items}
        columns={[
          {
            title: t('admin.accessTarget'),
            key: 'target',
            render: (_, request) => (
              <Space orientation="vertical" size={0}>
                <Typography.Text strong>{accessTargetLabel(request)}</Typography.Text>
                <Typography.Text type="secondary">{t(`admin.accessKind.${request.kind}`)}</Typography.Text>
              </Space>
            ),
          },
          { title: t('admin.actor'), dataIndex: 'actor', responsive: ['md'] },
          { title: t('admin.affectedUsers'), dataIndex: ['affected', 'count'], responsive: ['md'] },
          {
            title: t('admin.status'),
            dataIndex: 'status',
            render: (value: AccessStatus) => (
              <Tag
                color={
                  value === 'pending'
                    ? 'processing'
                    : value === 'approved'
                      ? 'success'
                      : value === 'stale' || value === 'expired'
                        ? 'warning'
                        : 'default'
                }
              >
                {t(`admin.accessStatus.${value}`)}
              </Tag>
            ),
          },
          {
            title: t('admin.time'),
            dataIndex: 'createdAt',
            responsive: ['lg'],
            render: (value: string) => new Date(value).toLocaleString(),
          },
          {
            title: t('admin.actions'),
            key: 'actions',
            render: (_, request) => (
              <Button
                type="link"
                onClick={() => {
                  setSelected(request)
                }}
              >
                {t('admin.accessDetails')}
              </Button>
            ),
          },
        ]}
        pagination={{
          current: page,
          pageSize: 20,
          total,
          onChange: (nextPage) => updateView({ nextPage }),
          showSizeChanger: false,
        }}
        locale={{ emptyText: t('admin.accessEmpty') }}
        scroll={{ x: 640 }}
      />
      {selected && (
        <AccessReviewDialog
          selected={selected}
          onClose={() => setSelected(null)}
          onDecided={reload}
          onUpdated={setSelected}
        />
      )}
      <PasswordResetPanel />
      <TransferApprovalPanel />
    </ResourceWorkspace>
  )
}
