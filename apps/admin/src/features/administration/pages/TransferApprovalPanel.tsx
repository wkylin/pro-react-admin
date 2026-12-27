import { useCallback, useEffect, useState } from 'react'
import { Alert, App, Button, Input, Modal, Space, Table, Tag, Typography } from 'antd'
import { useTranslation } from 'react-i18next'
import { hasEffectivePermission, usePermission } from '@pro-react-admin/auth/browser'
import { useActivate } from '@platform/keep-alive'
import { operations } from '../api/operations'
import { useAdministration } from '../model/AdministrationProvider'

interface TransferRequest {
  id: string
  kind: string
  status: string
  requesterId: string
  reason: string
  createdAt: string
}

export default function TransferApprovalPanel() {
  const { t } = useTranslation()
  const { message } = App.useApp()
  const { demo, accessRevision } = useAdministration()
  const { current } = usePermission()
  const canReview = !!current && hasEffectivePermission(current, 'access:approve')
  const canSee =
    !!current &&
    (canReview || hasEffectivePermission(current, 'crm:export') || hasEffectivePermission(current, 'crm:import'))
  const [items, setItems] = useState<TransferRequest[]>([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string>()
  const [selected, setSelected] = useState<TransferRequest | null>(null)
  const [reason, setReason] = useState('')
  const [busy, setBusy] = useState(false)
  const [revision, setRevision] = useState(0)
  const reload = useCallback(() => setRevision((value) => value + 1), [])
  useActivate(reload)

  useEffect(() => {
    if (demo || !canSee) return
    let active = true
    setLoading(true)
    void operations.listTransfers().then(
      (result) => {
        if (!active) return
        if (!Array.isArray(result)) {
          setItems([])
          setError(t('admin.loadFailed'))
          setLoading(false)
          return
        }
        setItems(result)
        setError(undefined)
        setLoading(false)
      },
      (cause) => {
        if (!active) return
        setError(cause instanceof Error ? cause.message : t('admin.loadFailed'))
        setLoading(false)
      }
    )
    return () => {
      active = false
    }
  }, [demo, canSee, revision, accessRevision, t])

  const decide = async (decision: 'approved' | 'rejected') => {
    if (!selected || busy || !reason.trim()) return
    setBusy(true)
    try {
      await operations.decideTransfer(selected.id, decision, reason.trim())
      void message.success(t(`admin.accessStatus.${decision}`))
      setSelected(null)
      setReason('')
      reload()
    } catch (cause) {
      void message.error(cause instanceof Error ? cause.message : t('admin.saveFailed'))
    } finally {
      setBusy(false)
    }
  }

  if (!canSee) return null
  return (
    <section aria-labelledby="crm-transfer-heading" style={{ marginTop: 32 }}>
      <Typography.Title id="crm-transfer-heading" level={4}>
        {t('admin.crmTransfers')}
      </Typography.Title>
      <Typography.Paragraph type="secondary">{t('admin.crmTransfersDescription')}</Typography.Paragraph>
      {demo ? (
        <Alert type="info" showIcon title={t('admin.operationsNeedApi')} />
      ) : (
        <>
          {error && <Alert type="error" showIcon title={error} style={{ marginBottom: 16 }} />}
          <Table<TransferRequest>
            rowKey="id"
            loading={loading}
            dataSource={items}
            pagination={false}
            locale={{ emptyText: t('admin.crmTransfersEmpty') }}
            columns={[
              {
                title: t('admin.crmTransferKind'),
                dataIndex: 'kind',
                render: (value: string) => t(`admin.crmTransferKinds.${value}`),
              },
              {
                title: t('admin.status'),
                dataIndex: 'status',
                render: (value: string) => (
                  <Tag color={value === 'pending' ? 'processing' : value === 'approved' ? 'success' : 'default'}>
                    {t(`admin.crmTransferStatus.${value}`)}
                  </Tag>
                ),
              },
              { title: t('admin.reason'), dataIndex: 'reason' },
              {
                title: t('admin.time'),
                dataIndex: 'createdAt',
                render: (value: string) => new Date(value).toLocaleString(),
              },
              {
                title: t('admin.actions'),
                key: 'actions',
                render: (_, request) =>
                  canReview && request.status === 'pending' && request.requesterId !== current?.userId ? (
                    <Button type="link" onClick={() => setSelected(request)}>
                      {t('admin.accessDetails')}
                    </Button>
                  ) : null,
              },
            ]}
          />
        </>
      )}
      <Modal
        title={t('admin.crmTransferReview')}
        open={Boolean(selected)}
        onCancel={() => setSelected(null)}
        footer={
          <Space>
            <Button onClick={() => setSelected(null)}>{t('admin.cancel')}</Button>
            <Button danger loading={busy} onClick={() => void decide('rejected')}>
              {t('admin.reject')}
            </Button>
            <Button type="primary" loading={busy} onClick={() => void decide('approved')}>
              {t('admin.approve')}
            </Button>
          </Space>
        }
      >
        <Input.TextArea
          aria-label={t('admin.reason')}
          rows={3}
          value={reason}
          onChange={(event) => setReason(event.target.value)}
          placeholder={t('admin.reason')}
        />
      </Modal>
    </section>
  )
}
