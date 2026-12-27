import { useEffect, useState } from 'react'
import { Alert, App, Button, Descriptions, Input, Modal, Space, Typography } from 'antd'
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router-dom'
import { usePermission } from '@pro-react-admin/auth/browser'
import { hasEffectivePermission } from '@pro-react-admin/auth/browser'
import { permissionService } from '@pro-react-admin/auth/browser'
import type { AccessRequest, OpportunitySnapshot } from '../api/accessRequests'
import { accessTargetLabel } from '../api/accessRequests'
import { operations } from '../api/operations'
import { useAdministration } from '../model/AdministrationProvider'
import type { ManagedRole, ManagedUser } from '../model/resources'
import DirectorySelect from './DirectorySelect'

const scopedResources = ['user', 'role', 'customer', 'opportunity'] as const

export default function AccessReviewDialog({
  selected,
  onClose,
  onDecided,
  onUpdated,
}: {
  selected: AccessRequest
  onClose: () => void
  onDecided: () => void
  onUpdated?: (request: AccessRequest) => void
}) {
  const { t } = useTranslation()
  const { message } = App.useApp()
  const navigate = useNavigate()
  const { access, provider, demo } = useAdministration()
  const { current } = usePermission()
  const canApprove = !!current && hasEffectivePermission(current, 'access:approve')
  const canTrace = !demo && current && hasEffectivePermission(current, 'audit:read')
  const [detail, setDetail] = useState(selected)
  const [reason, setReason] = useState('')
  const [comment, setComment] = useState('')
  const [attachmentName, setAttachmentName] = useState('')
  const [attachmentContent, setAttachmentContent] = useState('')
  const [delegatedTo, setDelegatedTo] = useState<string>()
  const [delegatedName, setDelegatedName] = useState<string>()
  const [busy, setBusy] = useState(false)
  useEffect(() => {
    let active = true
    setDetail(selected)
    if (!access.get) return
    void access.get(selected.id).then(
      (result) => {
        if (active) setDetail(result)
      },
      () => undefined
    )
    return () => {
      active = false
    }
  }, [access, selected])
  useEffect(() => {
    const reviewerId = detail.workflow?.delegatedTo
    if (!reviewerId) {
      setDelegatedName(undefined)
      return
    }
    let active = true
    void provider.getOne('users', reviewerId).then(
      (user) => {
        if (active) setDelegatedName((user as ManagedUser).name || reviewerId)
      },
      () => {
        if (active) setDelegatedName(reviewerId)
      }
    )
    return () => {
      active = false
    }
  }, [detail.workflow?.delegatedTo, provider])
  const refreshDetail = async () => {
    const next = access.get ? await access.get(detail.id) : detail
    setDetail(next)
    onUpdated?.(next)
    onDecided()
  }
  const cancelRequest = async () => {
    if (busy) return
    setBusy(true)
    try {
      const result = await access.cancel(detail.id)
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
  const decide = async (decision: 'approve' | 'reject') => {
    if (busy || !reason.trim()) return
    setBusy(true)
    try {
      const result = await access.decide(detail.id, decision, reason.trim())
      if (result.status === 'approved') {
        provider.invalidate?.(result.kind === 'role' ? 'roles' : result.kind === 'user' ? 'users' : undefined)
        if (!demo) void permissionService.getPermissions(true)
      }
      void message.success(t(`admin.accessStatus.${result.status}`))
      provider.invalidate?.('audit')
      onDecided()
      if (result.status === 'pending') {
        const next = access.get ? await access.get(result.id) : result
        setDetail(next)
        onUpdated?.(next)
        setReason('')
      } else onClose()
    } catch (cause) {
      void message.error(cause instanceof Error ? cause.message : t('admin.saveFailed'))
    } finally {
      setBusy(false)
    }
  }
  const role = detail.kind === 'role'
  const opportunity = detail.kind === 'opportunity'
  const independent =
    !!current &&
    detail.actorId !== current.userId &&
    !(detail.kind === 'user' && detail.targetId === current.userId) &&
    !(detail.kind === 'role' && current.roles.some((item) => item.code === (detail.before as ManagedRole).code))
  const beforeText = role
    ? (detail.before as ManagedRole).permissions.join(', ') || '—'
    : opportunity
      ? t(`crm.stages.${(detail.before as OpportunitySnapshot).stage}`, {
          defaultValue: (detail.before as OpportunitySnapshot).stage,
        })
      : `${(detail.before as ManagedUser).role} · ${t(`admin.${(detail.before as ManagedUser).status}`)}`
  const afterText = role
    ? (detail.after as ManagedRole).permissions.join(', ') || '—'
    : opportunity
      ? t(`crm.stages.${(detail.after as OpportunitySnapshot).stage}`, {
          defaultValue: (detail.after as OpportunitySnapshot).stage,
        })
      : `${(detail.after as ManagedUser).role} · ${t(`admin.${(detail.after as ManagedUser).status}`)}`
  return (
    <Modal
      open
      title={t('admin.accessDetails')}
      onCancel={() => {
        if (!busy) onClose()
      }}
      footer={
        detail.status === 'pending' && current?.userId === detail.actorId ? (
          <Space>
            <Button disabled={busy} onClick={onClose}>
              {t('admin.cancel')}
            </Button>
            <Button danger loading={busy} onClick={() => void cancelRequest()}>
              {t('admin.accessCancel')}
            </Button>
          </Space>
        ) : detail.status === 'pending' && canApprove && independent ? (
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
        {detail.status === 'stale' && <Alert type="warning" showIcon title={t('admin.accessStale')} />}
        {detail.status === 'expired' && <Alert type="warning" showIcon title={t('admin.accessExpired')} />}
        {detail.status === 'cancelled' && <Alert type="info" showIcon title={t('admin.accessCancelled')} />}
        {detail.status === 'pending' && canApprove && !independent && (
          <Alert type="info" showIcon title={t('admin.accessCannotReview')} />
        )}
        <Descriptions column={1} size="small" bordered>
          <Descriptions.Item label={t('admin.accessTarget')}>{accessTargetLabel(detail)}</Descriptions.Item>
          <Descriptions.Item label={t('admin.time')}>{new Date(detail.createdAt).toLocaleString()}</Descriptions.Item>
          {detail.expiresAt && (
            <Descriptions.Item label={t('admin.accessExpiresAt')}>
              {new Date(detail.expiresAt).toLocaleString()}
            </Descriptions.Item>
          )}
          <Descriptions.Item label={t('admin.actor')}>{detail.actor}</Descriptions.Item>
          <Descriptions.Item label={t('admin.accessReason')}>{detail.reason}</Descriptions.Item>
          {detail.workflow && (
            <Descriptions.Item label={t('admin.accessWorkflow')}>
              {t(`admin.workflowMode.${detail.workflow.mode}`)}
              {detail.workflow.mode === 'n_of_m'
                ? ` · ${detail.workflow.approvals.length}/${detail.workflow.required}`
                : detail.workflow.mode === 'serial'
                  ? ` · ${detail.workflow.step + 1}/${detail.workflow.steps}`
                  : ''}
              {detail.workflow.delegatedTo
                ? ` · ${t('admin.accessDelegated')}: ${delegatedName || detail.workflow.delegatedTo}`
                : ''}
            </Descriptions.Item>
          )}
          <Descriptions.Item label={t('admin.accessBefore')}>{beforeText}</Descriptions.Item>
          <Descriptions.Item label={t('admin.accessAfter')}>{afterText}</Descriptions.Item>
          {role && (
            <Descriptions.Item label={t('admin.resourceScope')}>
              {scopedResources.map((resource) => (
                <div key={resource}>
                  {t(`admin.scopeResource.${resource}`)}:{' '}
                  {t(`admin.scopeMode.${(detail.before as ManagedRole).scopes?.[resource]?.mode ?? 'global'}`)}
                  {(detail.before as ManagedRole).scopes?.[resource]?.ids.length
                    ? ` (${(detail.before as ManagedRole).scopes?.[resource]?.ids.join(', ')})`
                    : ''}
                  {(detail.before as ManagedRole).scopes?.[resource]?.owner === 'self'
                    ? ` · ${t('admin.scopeOwnerSelf')}`
                    : (detail.before as ManagedRole).scopes?.[resource]?.owner === 'department'
                      ? ` · ${t('admin.scopeOwnerDepartment')}`
                      : ''}
                  {' → '}
                  {t(`admin.scopeMode.${(detail.after as ManagedRole).scopes?.[resource]?.mode ?? 'global'}`)}
                  {(detail.after as ManagedRole).scopes?.[resource]?.ids.length
                    ? ` (${(detail.after as ManagedRole).scopes?.[resource]?.ids.join(', ')})`
                    : ''}
                  {(detail.after as ManagedRole).scopes?.[resource]?.owner === 'self'
                    ? ` · ${t('admin.scopeOwnerSelf')}`
                    : (detail.after as ManagedRole).scopes?.[resource]?.owner === 'department'
                      ? ` · ${t('admin.scopeOwnerDepartment')}`
                      : ''}
                </div>
              ))}
            </Descriptions.Item>
          )}
          <Descriptions.Item label={t('admin.affectedUsers')}>{detail.affected.count}</Descriptions.Item>
          <Descriptions.Item label={t('admin.status')}>{t(`admin.accessStatus.${detail.status}`)}</Descriptions.Item>
          {detail.decisionReason && (
            <Descriptions.Item label={t('admin.accessDecisionReason')}>{detail.decisionReason}</Descriptions.Item>
          )}
        </Descriptions>
        {!!detail.comments?.length && (
          <Space orientation="vertical" style={{ width: '100%' }}>
            <Typography.Text strong>{t('admin.accessComments')}</Typography.Text>
            {detail.comments.map((item) => (
              <Typography.Paragraph key={item.id} style={{ marginBottom: 0 }}>
                {item.actor}: {item.body}
              </Typography.Paragraph>
            ))}
          </Space>
        )}
        {!!detail.attachments?.length && (
          <Space orientation="vertical" style={{ width: '100%' }}>
            <Typography.Text strong>{t('admin.accessAttachments')}</Typography.Text>
            {detail.attachments.map((item) => (
              <Space key={item.id}>
                <Typography.Text>
                  {item.name} · {item.contentType} · {item.sizeBytes}
                </Typography.Text>
                {!demo && (
                  <Button
                    type="link"
                    onClick={() =>
                      void operations.downloadAttachment(detail.id, item.id).then(
                        (file) => {
                          const blob = new Blob([file.content], { type: file.contentType || 'text/plain' })
                          const url = URL.createObjectURL(blob)
                          const link = document.createElement('a')
                          link.href = url
                          link.download = file.name
                          link.click()
                          URL.revokeObjectURL(url)
                          void message.success(t('admin.accessAttachmentDownloaded'))
                        },
                        (reason) => void message.error(reason instanceof Error ? reason.message : t('admin.loadFailed'))
                      )
                    }
                  >
                    {t('admin.accessDownloadAttachment')}
                  </Button>
                )}
              </Space>
            ))}
          </Space>
        )}
        {canTrace && (
          <Button
            type="link"
            disabled={busy}
            onClick={() => {
              onClose()
              navigate('/administration/audit?search=' + encodeURIComponent(detail.id))
            }}
          >
            {t('adminOverview.traceRequest')}
          </Button>
        )}
        {!!detail.affected.sample.length && (
          <Typography.Text type="secondary">
            {detail.affected.sample.map((user) => user.name).join('、')}
          </Typography.Text>
        )}
        {access.comment && (
          <Space.Compact style={{ width: '100%' }}>
            <Input
              aria-label={t('admin.accessComment')}
              placeholder={t('admin.accessComment')}
              value={comment}
              onChange={(event) => setComment(event.target.value)}
              maxLength={500}
            />
            <Button
              disabled={busy || !comment.trim()}
              onClick={() => {
                void access.comment?.(detail.id, comment.trim()).then(async () => {
                  setComment('')
                  await refreshDetail()
                })
              }}
            >
              {t('admin.accessAddComment')}
            </Button>
          </Space.Compact>
        )}
        {access.attach && (
          <Space orientation="vertical" style={{ width: '100%' }}>
            <Space.Compact style={{ width: '100%' }}>
              <Input
                aria-label={t('admin.accessAttachmentName')}
                placeholder={t('admin.accessAttachmentName')}
                value={attachmentName}
                onChange={(event) => setAttachmentName(event.target.value)}
                maxLength={200}
              />
              <Button
                disabled={busy || !attachmentName.trim()}
                onClick={() => {
                  if (attachmentContent.length > 256 * 1024) {
                    void message.error(t('admin.accessAttachmentTooLarge'))
                    return
                  }
                  void access
                    .attach?.(detail.id, {
                      name: attachmentName.trim(),
                      contentType: 'text/plain',
                      sizeBytes: attachmentContent.length,
                      ...(attachmentContent ? { content: attachmentContent } : {}),
                    })
                    .then(async () => {
                      setAttachmentName('')
                      setAttachmentContent('')
                      await refreshDetail()
                    })
                }}
              >
                {t('admin.accessAddAttachment')}
              </Button>
            </Space.Compact>
            <Input.TextArea
              aria-label={t('admin.accessAttachmentContent')}
              placeholder={t('admin.accessAttachmentContent')}
              value={attachmentContent}
              onChange={(event) => setAttachmentContent(event.target.value)}
              rows={3}
            />
          </Space>
        )}
        {detail.status === 'pending' && canApprove && independent && access.transfer && (
          <Space.Compact style={{ width: '100%' }}>
            <DirectorySelect
              directory="users"
              placeholder={t('admin.accessTransfer')}
              value={delegatedTo}
              onChange={(value) => setDelegatedTo(Array.isArray(value) ? value[0] : value)}
            />
            <Button
              disabled={busy || !delegatedTo}
              onClick={() => {
                if (!delegatedTo) return
                void access.transfer?.(detail.id, delegatedTo).then(async () => {
                  setDelegatedTo(undefined)
                  await refreshDetail()
                })
              }}
            >
              {t('admin.accessTransfer')}
            </Button>
          </Space.Compact>
        )}
        {detail.status === 'pending' && canApprove && independent && (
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
