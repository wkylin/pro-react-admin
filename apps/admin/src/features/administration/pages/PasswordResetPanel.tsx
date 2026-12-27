import { useCallback, useEffect, useState } from 'react'
import { Alert, App, Button, Input, Modal, Space, Table, Tag, Typography } from 'antd'
import { useTranslation } from 'react-i18next'
import { usePermission } from '@pro-react-admin/auth/browser'
import { hasEffectivePermission } from '@pro-react-admin/auth/browser'
import { decidePasswordReset, listPasswordResets, type PasswordResetRequest } from '../api/passwordResets'
import { useActivate } from '@platform/keep-alive'
import { useAdministration } from '../model/AdministrationProvider'

export default function PasswordResetPanel() {
  const { t } = useTranslation()
  const { message } = App.useApp()
  const { demo, accessRevision } = useAdministration()
  const { current } = usePermission()
  const canApprove = !!current && hasEffectivePermission(current, 'access:approve')
  const [items, setItems] = useState<PasswordResetRequest[]>([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string>()
  const [selected, setSelected] = useState<PasswordResetRequest | null>(null)
  const [reason, setReason] = useState('')
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [busy, setBusy] = useState(false)
  const [revision, setRevision] = useState(0)
  const reload = useCallback(() => setRevision((value) => value + 1), [])
  useActivate(reload)

  useEffect(() => {
    if (demo) return
    let active = true
    setLoading(true)
    void listPasswordResets({ page: 1, pageSize: 20 })
      .then(
        (result) => {
          if (!active) return
          setItems(result.items)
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
  }, [demo, revision, accessRevision, t])

  const independent = !!current && !!selected && selected.userId !== current.userId
  const decide = async (decision: 'approve' | 'reject') => {
    if (!selected || busy || !reason.trim()) return
    if (decision === 'approve') {
      if (password.length < 12 || password.length > 256) {
        void message.error(t('admin.passwordResetTooShort'))
        return
      }
      if (password !== confirm) {
        void message.error(t('admin.passwordResetMismatch'))
        return
      }
    }
    setBusy(true)
    try {
      await decidePasswordReset(selected.id, decision, reason.trim(), decision === 'approve' ? password : undefined)
      void message.success(t(`admin.accessStatus.${decision === 'approve' ? 'approved' : 'rejected'}`))
      setSelected(null)
      setReason('')
      setPassword('')
      setConfirm('')
      reload()
    } catch (cause) {
      void message.error(cause instanceof Error ? cause.message : t('admin.saveFailed'))
    } finally {
      setBusy(false)
    }
  }

  return (
    <section aria-labelledby="password-reset-heading" style={{ marginTop: 32 }}>
      <Typography.Title id="password-reset-heading" level={4}>
        {t('admin.passwordResets')}
      </Typography.Title>
      <Typography.Paragraph type="secondary">{t('admin.passwordResetsDescription')}</Typography.Paragraph>
      {demo ? (
        <Alert type="info" showIcon title={t('admin.passwordResetDemo')} />
      ) : (
        <>
          {error && <Alert type="error" showIcon title={error} style={{ marginBottom: 16 }} />}
          <Table<PasswordResetRequest>
            rowKey="id"
            loading={loading}
            dataSource={items}
            pagination={false}
            locale={{ emptyText: t('admin.passwordResetsEmpty') }}
            columns={[
              {
                title: t('admin.accessTarget'),
                key: 'target',
                render: (_, request) => (
                  <Space orientation="vertical" size={0}>
                    <Typography.Text strong>{request.email}</Typography.Text>
                    <Typography.Text type="secondary">{request.name}</Typography.Text>
                  </Space>
                ),
              },
              {
                title: t('admin.status'),
                dataIndex: 'status',
                render: (value: PasswordResetRequest['status']) => (
                  <Tag color={value === 'pending' ? 'processing' : value === 'approved' ? 'success' : 'default'}>
                    {t(`admin.accessStatus.${value}`)}
                  </Tag>
                ),
              },
              {
                title: t('admin.time'),
                dataIndex: 'createdAt',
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
                      setReason('')
                      setPassword('')
                      setConfirm('')
                    }}
                  >
                    {t('admin.accessDetails')}
                  </Button>
                ),
              },
            ]}
          />
        </>
      )}
      {selected && (
        <Modal
          open
          title={t('admin.passwordResets')}
          onCancel={() => {
            if (!busy) setSelected(null)
          }}
          footer={
            selected.status === 'pending' && canApprove && independent ? (
              <Space>
                <Button disabled={busy} onClick={() => setSelected(null)}>
                  {t('admin.cancel')}
                </Button>
                <Button disabled={!reason.trim()} loading={busy} onClick={() => void decide('reject')}>
                  {t('admin.accessReject')}
                </Button>
                <Button type="primary" disabled={!reason.trim()} loading={busy} onClick={() => void decide('approve')}>
                  {t('admin.accessApprove')}
                </Button>
              </Space>
            ) : (
              <Button onClick={() => setSelected(null)}>{t('admin.cancel')}</Button>
            )
          }
          destroyOnHidden
        >
          <Space orientation="vertical" style={{ width: '100%' }} size="middle">
            {selected.status === 'pending' && canApprove && !independent && (
              <Alert type="info" showIcon title={t('admin.accessCannotReview')} />
            )}
            <Typography.Text>
              {selected.name} · {selected.email}
            </Typography.Text>
            <Typography.Text type="secondary">{t(`admin.accessStatus.${selected.status}`)}</Typography.Text>
            {selected.decisionReason && <Typography.Text>{selected.decisionReason}</Typography.Text>}
            {selected.status === 'pending' && canApprove && independent && (
              <>
                <Input.TextArea
                  aria-label={t('admin.accessDecisionReason')}
                  placeholder={t('admin.accessDecisionReason')}
                  value={reason}
                  onChange={(event) => setReason(event.target.value)}
                  maxLength={500}
                  rows={3}
                />
                <Input.Password
                  aria-label={t('admin.passwordResetPassword')}
                  placeholder={t('admin.passwordResetPassword')}
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  maxLength={256}
                  autoComplete="new-password"
                />
                <Input.Password
                  aria-label={t('admin.passwordResetConfirm')}
                  placeholder={t('admin.passwordResetConfirm')}
                  value={confirm}
                  onChange={(event) => setConfirm(event.target.value)}
                  maxLength={256}
                  autoComplete="new-password"
                />
                <Typography.Text type="secondary">{t('admin.passwordResetDeliver')}</Typography.Text>
              </>
            )}
          </Space>
        </Modal>
      )}
    </section>
  )
}
