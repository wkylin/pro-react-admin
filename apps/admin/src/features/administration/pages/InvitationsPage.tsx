import { useCallback, useEffect, useState } from 'react'
import { Alert, App, Button, Form, Input, Popconfirm, Tag, Typography } from 'antd'
import { PlusOutlined } from '@ant-design/icons'
import { useTranslation } from 'react-i18next'
import { useCheckPermission } from '@pro-react-admin/auth/browser'
import { ResourceFormModal, ResourceListPage } from '@pro-react-admin/business-ui'
import { readEnterpriseSession } from '@pro-react-admin/auth/browser'
import { useActivate } from '@platform/keep-alive'
import { useAdministration } from '../model/AdministrationProvider'
import { operations, type Invitation } from '../api/operations'
import DirectorySelect from './DirectorySelect'

const invitationLink = (token: string) => {
  const tenantId = readEnterpriseSession()?.tenantId ?? ''
  return `${window.location.origin}${window.location.pathname}#/invite?tenantId=${encodeURIComponent(tenantId)}&token=${encodeURIComponent(token)}`
}

export default function InvitationsPage() {
  const { t } = useTranslation()
  const { demo } = useAdministration()
  const { message } = App.useApp()
  const createAllowed = useCheckPermission('user:create').hasPermission
  const updateAllowed = useCheckPermission('user:update').hasPermission
  const [items, setItems] = useState<Invitation[]>([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string>()
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const [issued, setIssued] = useState<Invitation>()
  const [form] = Form.useForm<{ email: string; name: string; role: string }>()

  const load = useCallback(async () => {
    if (demo) return
    setLoading(true)
    try {
      setItems(await operations.listInvitations())
      setError(undefined)
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : t('admin.saveFailed'))
    } finally {
      setLoading(false)
    }
  }, [demo, t])

  useEffect(() => {
    void load()
  }, [load])
  useActivate(() => {
    void load()
  })

  const save = async () => {
    const input = await form.validateFields().catch(() => null)
    if (!input) return
    setBusy(true)
    try {
      const created = await operations.createInvitation(input)
      setIssued(created)
      setOpen(false)
      form.resetFields()
      await load()
      void message.success(t('admin.invitationCreated'))
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : t('admin.saveFailed'))
    } finally {
      setBusy(false)
    }
  }

  return (
    <ResourceListPage
      title={t('admin.invitations')}
      description={t('admin.invitationsDescription')}
      notice={
        demo ? (
          <Alert type="info" showIcon title={t('admin.demo')} description={t('admin.operationsNeedApi')} />
        ) : issued?.token ? (
          <Alert
            type="success"
            showIcon
            title={t('admin.invitationTokenTitle')}
            description={
              <Typography.Paragraph copyable={{ text: invitationLink(issued.token) }} style={{ marginBottom: 0 }}>
                {t('admin.invitationLink')}: {invitationLink(issued.token)}
              </Typography.Paragraph>
            }
          />
        ) : undefined
      }
      onReload={() => void load()}
      error={error}
      retryText={t('admin.retry')}
      refreshText={t('admin.refresh')}
      columns={[
        { title: t('admin.email'), dataIndex: 'email' },
        { title: t('admin.name'), dataIndex: 'name' },
        { title: t('admin.role'), dataIndex: 'role', render: (role: string) => <Tag>{role}</Tag> },
        {
          title: t('admin.status'),
          dataIndex: 'status',
          render: (status: string) => <Tag>{t(`admin.invitationStatus.${status}`, { defaultValue: status })}</Tag>,
        },
        { title: t('admin.invitationExpires'), dataIndex: 'expiresAt' },
        {
          title: t('admin.actions'),
          key: 'actions',
          render: (_, item) =>
            updateAllowed && item.status === 'pending' ? (
              <Popconfirm
                title={t('admin.invitationRevokeConfirm')}
                onConfirm={() =>
                  void operations.revokeInvitation(item.id).then(() => {
                    void message.success(t('admin.invitationRevoked'))
                    return load()
                  })
                }
              >
                <Button type="link" danger>
                  {t('admin.invitationRevoke')}
                </Button>
              </Popconfirm>
            ) : null,
        },
      ]}
      dataSource={items}
      loading={loading}
      pagination={false}
      actions={
        createAllowed &&
        !demo && (
          <Button type="primary" icon={<PlusOutlined />} onClick={() => setOpen(true)}>
            {t('admin.invitationCreate')}
          </Button>
        )
      }
    >
      <ResourceFormModal
        title={t('admin.invitationCreate')}
        open={open}
        busy={busy}
        error={error}
        okText={t('admin.save')}
        cancelText={t('admin.cancel')}
        onCancel={() => setOpen(false)}
        onOk={() => void save()}
      >
        <Form form={form} layout="vertical">
          <Form.Item name="name" label={t('admin.name')} rules={[{ required: true, whitespace: true, max: 80 }]}>
            <Input maxLength={80} />
          </Form.Item>
          <Form.Item name="email" label={t('admin.email')} rules={[{ required: true, type: 'email' }]}>
            <Input type="email" />
          </Form.Item>
          <Form.Item name="role" label={t('admin.role')} rules={[{ required: true }]}>
            <DirectorySelect directory="roleCode" placeholder={t('admin.chooseRole')} />
          </Form.Item>
        </Form>
      </ResourceFormModal>
    </ResourceListPage>
  )
}
