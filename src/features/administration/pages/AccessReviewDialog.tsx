import { useState } from 'react'
import { Alert, App, Button, Descriptions, Input, Modal, Space, Typography } from 'antd'
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router-dom'
import { usePermission } from '@platform/auth/hooks/usePermission'
import { hasEffectivePermission } from '@platform/auth/model/policy'
import { permissionService } from '@platform/auth/services/permissionService'
import type { AccessRequest } from '../api/accessRequests'
import { useAdministration } from '../model/AdministrationProvider'
import type { ManagedRole, ManagedUser } from '../model/resources'

export default function AccessReviewDialog({
  selected,
  onClose,
  onDecided,
}: {
  selected: AccessRequest
  onClose: () => void
  onDecided: () => void
}) {
  const { t } = useTranslation()
  const { message } = App.useApp()
  const navigate = useNavigate()
  const { access, provider, demo } = useAdministration()
  const { current } = usePermission()
  const canApprove = !!current && hasEffectivePermission(current, 'access:approve')
  const canTrace = !demo && current && hasEffectivePermission(current, 'audit:read')
  const [reason, setReason] = useState('')
  const [busy, setBusy] = useState(false)
  const decide = async (decision: 'approve' | 'reject') => {
    if (busy || !reason.trim()) return
    setBusy(true)
    try {
      const result = await access.decide(selected.id, decision, reason.trim())
      if (result.status === 'approved') {
        provider.invalidate?.(result.kind === 'role' ? 'roles' : 'users')
        if (!demo) void permissionService.getPermissions(true)
      }
      void message.success(t(`admin.accessStatus.${result.status}`))
      provider.invalidate?.('audit')
      onDecided()
      onClose()
    } catch (cause) {
      void message.error(cause instanceof Error ? cause.message : t('admin.saveFailed'))
    } finally {
      setBusy(false)
    }
  }
  const role = selected.kind === 'role'
  const independent =
    !!current &&
    selected.actorId !== current.userId &&
    !(selected.kind === 'user' && selected.targetId === current.userId) &&
    !(selected.kind === 'role' && current.roles.some((item) => item.code === (selected.before as ManagedRole).code))
  return (
    <Modal
      open
      title={t('admin.accessDetails')}
      onCancel={() => {
        if (!busy) onClose()
      }}
      footer={
        selected.status === 'pending' && canApprove && independent ? (
          <Space>
            <Button disabled={busy} onClick={onClose}>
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
          <Button onClick={onClose}>{t('admin.cancel')}</Button>
        )
      }
      destroyOnHidden
    >
      <Space orientation="vertical" style={{ width: '100%' }} size="middle">
        {selected.status === 'stale' && <Alert type="warning" showIcon title={t('admin.accessStale')} />}
        {selected.status === 'pending' && canApprove && !independent && (
          <Alert type="info" showIcon title={t('admin.accessCannotReview')} />
        )}
        <Descriptions column={1} size="small" bordered>
          <Descriptions.Item label={t('admin.accessTarget')}>
            {role ? (selected.before as ManagedRole).name : (selected.before as ManagedUser).email}
          </Descriptions.Item>
          <Descriptions.Item label={t('admin.time')}>{new Date(selected.createdAt).toLocaleString()}</Descriptions.Item>
          <Descriptions.Item label={t('admin.actor')}>{selected.actor}</Descriptions.Item>
          <Descriptions.Item label={t('admin.accessReason')}>{selected.reason}</Descriptions.Item>
          <Descriptions.Item label={t('admin.accessBefore')}>
            {role
              ? (selected.before as ManagedRole).permissions.join(', ') || '—'
              : `${(selected.before as ManagedUser).role} · ${t(`admin.${(selected.before as ManagedUser).status}`)}`}
          </Descriptions.Item>
          <Descriptions.Item label={t('admin.accessAfter')}>
            {role
              ? (selected.after as ManagedRole).permissions.join(', ') || '—'
              : `${(selected.after as ManagedUser).role} · ${t(`admin.${(selected.after as ManagedUser).status}`)}`}
          </Descriptions.Item>
          {role && (
            <Descriptions.Item label={t('admin.resourceScope')}>
              {(['user', 'role'] as const).map((resource) => (
                <div key={resource}>
                  {t(`admin.scopeResource.${resource}`)}:{' '}
                  {t(`admin.scopeMode.${(selected.before as ManagedRole).scopes?.[resource]?.mode ?? 'global'}`)}
                  {(selected.before as ManagedRole).scopes?.[resource]?.ids.length
                    ? ` (${(selected.before as ManagedRole).scopes?.[resource]?.ids.join(', ')})`
                    : ''}
                  {' → '}
                  {t(`admin.scopeMode.${(selected.after as ManagedRole).scopes?.[resource]?.mode ?? 'global'}`)}
                  {(selected.after as ManagedRole).scopes?.[resource]?.ids.length
                    ? ` (${(selected.after as ManagedRole).scopes?.[resource]?.ids.join(', ')})`
                    : ''}
                </div>
              ))}
            </Descriptions.Item>
          )}
          <Descriptions.Item label={t('admin.affectedUsers')}>{selected.affected.count}</Descriptions.Item>
          <Descriptions.Item label={t('admin.status')}>{t(`admin.accessStatus.${selected.status}`)}</Descriptions.Item>
          {selected.decisionReason && (
            <Descriptions.Item label={t('admin.accessDecisionReason')}>{selected.decisionReason}</Descriptions.Item>
          )}
        </Descriptions>
        {canTrace && (
          <Button
            type="link"
            disabled={busy}
            onClick={() => {
              onClose()
              navigate('/administration/audit?search=' + encodeURIComponent(selected.id))
            }}
          >
            {t('adminOverview.traceRequest')}
          </Button>
        )}
        {!!selected.affected.sample.length && (
          <Typography.Text type="secondary">
            {selected.affected.sample.map((user) => user.name).join('、')}
          </Typography.Text>
        )}
        {selected.status === 'pending' && canApprove && independent && (
          <Input.TextArea
            aria-label={t('admin.accessDecisionReason')}
            placeholder={t('admin.accessDecisionReason')}
            value={reason}
            onChange={(event) => setReason(event.target.value)}
            maxLength={500}
            showCount
            rows={3}
          />
        )}
      </Space>
    </Modal>
  )
}
