import { useEffect, useState } from 'react'
import {
  Alert,
  App,
  Button,
  Descriptions,
  Input,
  InputNumber,
  Modal,
  Select,
  Skeleton,
  Space,
  Tag,
  Typography,
} from 'antd'
import { useTranslation } from 'react-i18next'
import type { AccessChange, AccessPreview, OpportunitySnapshot, WorkflowMode } from '../api/accessRequests'
import { accessTargetLabel } from '../api/accessRequests'
import { useAdministration } from '../model/AdministrationProvider'
import type { ManagedRole, ManagedUser } from '../model/resources'

export interface PendingProposal {
  change: AccessChange
  target: string
  created: boolean
}

export default function AccessProposalModal({ pending, onClose }: { pending: PendingProposal; onClose: () => void }) {
  const { t } = useTranslation()
  const { message } = App.useApp()
  const { access } = useAdministration()
  const [reason, setReason] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string>()
  const [preview, setPreview] = useState<AccessPreview>()
  const [attempt, setAttempt] = useState(0)
  const [workflowMode, setWorkflowMode] = useState<WorkflowMode>('single')
  const [required, setRequired] = useState(2)
  const [steps, setSteps] = useState(2)
  useEffect(() => {
    let active = true
    setPreview(undefined)
    setError(undefined)
    void access.preview(pending.change).then(
      (result) => {
        if (active) setPreview(result)
      },
      (cause) => {
        if (active) setError(cause instanceof Error ? cause.message : t('admin.loadFailed'))
      }
    )
    return () => {
      active = false
    }
  }, [access, pending, attempt, t])
  const submit = async () => {
    if (!preview || busy || !reason.trim()) return
    setBusy(true)
    try {
      await access.propose(pending.change, reason.trim(), preview.fingerprint, {
        workflow: {
          mode: workflowMode,
          ...(workflowMode === 'n_of_m' ? { required } : {}),
          ...(workflowMode === 'serial' ? { steps } : {}),
        },
      })
      onClose()
      void message.success(t('admin.accessSubmitted'))
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : t('admin.saveFailed'))
    } finally {
      setBusy(false)
    }
  }
  const role = pending.change.kind === 'role'
  const opportunity = pending.change.kind === 'opportunity'
  const before = preview?.before
  const after = preview?.after
  const saved = pending.created
    ? role
      ? 'admin.roleCreated'
      : 'admin.memberCreated'
    : opportunity
      ? 'crm.submitApproval'
      : 'admin.profileSaved'
  return (
    <Modal
      open
      title={t('admin.accessPreview')}
      okText={t('admin.accessSubmit')}
      okButtonProps={{ disabled: !preview || !reason.trim() }}
      cancelButtonProps={{ disabled: busy }}
      closable={!busy}
      keyboard={!busy}
      onOk={() => void submit()}
      onCancel={() => {
        if (!busy) onClose()
      }}
      confirmLoading={busy}
      destroyOnHidden
      style={{ top: 24 }}
      styles={{ body: { maxHeight: 'min(65vh, calc(100dvh - 168px))', overflowY: 'auto', paddingBottom: 32 } }}
    >
      <Space orientation="vertical" style={{ width: '100%' }} size="middle">
        <Alert
          type="info"
          showIcon
          title={t(saved, { target: pending.target })}
          description={t('admin.accessApprovalNotice')}
        />
        {error && (
          <Alert
            type="error"
            showIcon
            title={error}
            action={
              <Button disabled={busy} onClick={() => setAttempt((value) => value + 1)}>
                {t('admin.retryPreview')}
              </Button>
            }
          />
        )}
        {!preview && !error && <Skeleton active paragraph={{ rows: 3 }} />}
        {preview && (
          <>
            <Descriptions column={1} size="small" bordered>
              <Descriptions.Item label={t('admin.accessTarget')}>
                {preview ? accessTargetLabel(preview) : pending.target}
              </Descriptions.Item>
              <Descriptions.Item label={t('admin.accessBefore')}>
                {role ? (
                  <Space wrap>
                    {(before as ManagedRole)?.permissions.map((code) => (
                      <Tag key={code}>{code}</Tag>
                    ))}
                  </Space>
                ) : opportunity ? (
                  t(`crm.stages.${(before as OpportunitySnapshot)?.stage}`, {
                    defaultValue: (before as OpportunitySnapshot)?.stage,
                  })
                ) : (
                  `${(before as ManagedUser)?.role} · ${t(`admin.${(before as ManagedUser)?.status}`)}`
                )}
              </Descriptions.Item>
              <Descriptions.Item label={t('admin.accessAfter')}>
                {role ? (
                  <Space wrap>
                    {(after as ManagedRole)?.permissions.map((code) => (
                      <Tag color="blue" key={code}>
                        {code}
                      </Tag>
                    ))}
                  </Space>
                ) : opportunity ? (
                  t(`crm.stages.${(after as OpportunitySnapshot)?.stage}`, {
                    defaultValue: (after as OpportunitySnapshot)?.stage,
                  })
                ) : (
                  `${(after as ManagedUser)?.role} · ${t(`admin.${(after as ManagedUser)?.status}`)}`
                )}
              </Descriptions.Item>
              {role && (
                <Descriptions.Item label={t('admin.resourceScope')}>
                  {(['user', 'role', 'customer', 'opportunity'] as const).map((resource) => (
                    <div key={resource}>
                      {t(`admin.scopeResource.${resource}`)}:{' '}
                      {t(`admin.scopeMode.${(before as ManagedRole)?.scopes?.[resource]?.mode ?? 'global'}`)}
                      {(before as ManagedRole)?.scopes?.[resource]?.ids.length
                        ? ` (${(before as ManagedRole).scopes?.[resource]?.ids.join(', ')})`
                        : ''}
                      {' → '}
                      {t(`admin.scopeMode.${(after as ManagedRole)?.scopes?.[resource]?.mode ?? 'global'}`)}
                      {(after as ManagedRole)?.scopes?.[resource]?.ids.length
                        ? ` (${(after as ManagedRole).scopes?.[resource]?.ids.join(', ')})`
                        : ''}
                    </div>
                  ))}
                </Descriptions.Item>
              )}
              <Descriptions.Item label={t('admin.affectedUsers')}>{preview.affected.count}</Descriptions.Item>
            </Descriptions>
            {!!preview.affected.sample.length && (
              <Typography.Text type="secondary">
                {preview.affected.sample.map((user) => user.name).join('、')}
              </Typography.Text>
            )}
            <Select
              aria-label={t('admin.accessWorkflow')}
              value={workflowMode}
              disabled={busy}
              onChange={setWorkflowMode}
              options={(['single', 'serial', 'n_of_m'] as const).map((mode) => ({
                value: mode,
                label: t(`admin.workflowMode.${mode}`),
              }))}
            />
            {workflowMode === 'n_of_m' && (
              <InputNumber
                aria-label={t('admin.workflowRequired')}
                min={2}
                max={20}
                value={required}
                disabled={busy}
                onChange={(value) => setRequired(Number(value) || 2)}
              />
            )}
            {workflowMode === 'serial' && (
              <InputNumber
                aria-label={t('admin.workflowSteps')}
                min={2}
                max={10}
                value={steps}
                disabled={busy}
                onChange={(value) => setSteps(Number(value) || 2)}
              />
            )}
            <Input.TextArea
              aria-label={t('admin.accessReason')}
              placeholder={t('admin.accessReason')}
              value={reason}
              disabled={busy}
              maxLength={500}
              showCount
              rows={3}
              onChange={(event) => setReason(event.target.value)}
            />
          </>
        )}
      </Space>
    </Modal>
  )
}
