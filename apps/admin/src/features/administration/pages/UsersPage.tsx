import { useCallback, useEffect, useState } from 'react'
import {
  Alert,
  App,
  Button,
  Form,
  Grid,
  Input,
  Popconfirm,
  Select,
  Space,
  Tag,
  TreeSelect,
  Typography,
  type TableProps,
} from 'antd'
import { PlusOutlined } from '@ant-design/icons'
import { useTranslation } from 'react-i18next'
import { useActivate, useActiveSearchParams } from '@platform/keep-alive'
import { readEnterpriseSession, useCheckPermission } from '@pro-react-admin/auth/browser'
import { ResourceFormModal, ResourceListPage, useDirtyFormGuard } from '@pro-react-admin/business-ui'
import { useResourceList } from '../model/useResourceList'
import { useAdministration } from '../model/AdministrationProvider'
import type { ManagedRole, ManagedUser } from '../model/resources'
import { operations, type Department } from '../api/operations'
import { departmentSelectTree } from '../model/departments'
import styles from './workspace.module.less'
import AccessProposalModal, { type PendingProposal } from './AccessProposalModal'
import DirectorySelect from './DirectorySelect'
import ScimPanel from './ScimPanel'

type UserInput = Omit<ManagedUser, 'id'> & { password?: string; departmentId?: string | null }
export default function UsersPage() {
  const { t } = useTranslation()
  const screens = Grid.useBreakpoint()
  const { provider, access, demo } = useAdministration()
  const { message } = App.useApp()
  const list = useResourceList('users')
  const { hasPermission: createAllowed, loading: checkingPermission } = useCheckPermission('user:create')
  const [params, setParams] = useActiveSearchParams()
  const updateAllowed = useCheckPermission('user:update').hasPermission
  const deleteAllowed = useCheckPermission('user:delete').hasPermission
  const [form] = Form.useForm<UserInput>()
  const [editing, setEditing] = useState<ManagedUser | 'new' | null>(null)
  const [selectedRole, setSelectedRole] = useState<ManagedRole>()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string>()
  const [pending, setPending] = useState<PendingProposal | null>(null)
  const [dirty, setDirty] = useState(false)
  const [selected, setSelected] = useState<ManagedUser[]>([])
  const [departments, setDepartments] = useState<Department[]>([])
  const [offboarding, setOffboarding] = useState<ManagedUser>()
  const [reassignTo, setReassignTo] = useState<string>()
  const currentUserId = readEnterpriseSession()?.user.id
  useDirtyFormGuard(editing !== null && dirty, t('admin.unsavedChanges'))
  const loadDepartments = useCallback(() => {
    if (demo) return
    void operations.listDepartments().then(setDepartments, () => setDepartments([]))
  }, [demo])
  useEffect(() => {
    loadDepartments()
  }, [loadDepartments])
  useActivate(loadDepartments)
  const open = (user: ManagedUser | 'new') => {
    setError(undefined)
    setSelectedRole(undefined)
    setDirty(false)
    setEditing(user)
  }
  useEffect(() => {
    if (checkingPermission || params.get('create') !== '1') return
    const next = new URLSearchParams(params)
    next.delete('create')
    setParams(next, { replace: true })
    if (createAllowed) open('new')
  }, [checkingPermission, createAllowed, params, setParams])
  const save = async () => {
    if (busy || !editing || (editing === 'new' ? !createAllowed : !updateAllowed)) return
    const input = await form.validateFields().catch(() => null)
    if (!input) return
    if (input.password === '') delete input.password
    const departmentId = input.departmentId ?? null
    delete input.departmentId
    setBusy(true)
    try {
      const accessChanged =
        editing === 'new'
          ? input.status === 'active' && !!selectedRole?.permissions.length
          : input.role !== editing.role || input.status !== editing.status
      const governed = accessChanged && (await access.governance()).requiresApproval
      let savedId = editing === 'new' ? undefined : editing.id
      if (governed) {
        const target =
          editing === 'new'
            ? await provider.create('users', { ...input, status: 'disabled' })
            : await provider.update('users', editing.id, {
                name: input.name,
                email: input.email,
                ...(input.password ? { password: input.password } : {}),
              })
        savedId = target.id
        const change = {
          kind: 'user' as const,
          targetId: target.id,
          change: { role: input.role, status: input.status },
        }
        setPending({ change, target: target.email, created: editing === 'new' })
      } else if (editing === 'new') savedId = (await provider.create('users', input)).id
      else await provider.update('users', editing.id, input)
      if (!demo && savedId && (editing === 'new' || departmentId !== (editing.departmentId ?? null)))
        await operations.assignDepartment(savedId, departmentId)
      setEditing(null)
      setDirty(false)
      list.reload()
      if (!governed) void message.success(t('admin.saved'))
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : t('admin.saveFailed'))
    } finally {
      setBusy(false)
    }
  }
  const remove = async (user: ManagedUser) => {
    if (!deleteAllowed) return
    try {
      await provider.remove('users', user.id)
      list.reload()
      void message.success(t('admin.deleted'))
    } catch (reason) {
      void message.error(reason instanceof Error ? reason.message : t('admin.saveFailed'))
    }
  }
  const columns: TableProps<ManagedUser>['columns'] = [
    {
      title: t('admin.member'),
      dataIndex: 'name',
      sorter: true,
      sortOrder: list.query.sort === 'name' ? (list.query.order === 'desc' ? 'descend' : 'ascend') : null,
      render: (_, user) => (
        <div className={styles.identity}>
          <Typography.Text strong>{user.name}</Typography.Text>
          <Typography.Text type="secondary">{user.email}</Typography.Text>
          <div className={styles.mobileMeta}>
            <Tag>
              <span className={styles.code}>{user.role}</span>
            </Tag>
            <Tag color={user.status === 'active' ? 'success' : 'default'}>{t(`admin.${user.status}`)}</Tag>
          </div>
        </div>
      ),
    },
    {
      title: t('admin.role'),
      dataIndex: 'role',
      responsive: ['md'],
      render: (role: string) => (
        <Tag>
          <span className={styles.code}>{role}</span>
        </Tag>
      ),
    },
    {
      title: t('admin.status'),
      dataIndex: 'status',
      responsive: ['md'],
      render: (status: ManagedUser['status']) => (
        <Tag color={status === 'active' ? 'success' : 'default'}>{t(`admin.${status}`)}</Tag>
      ),
    },
    {
      title: t('admin.department'),
      dataIndex: 'departmentId',
      responsive: ['lg'],
      render: (departmentId: string | null | undefined) =>
        departments.find((item) => item.id === departmentId)?.name || t('admin.departmentNone'),
    },
    {
      title: t('admin.actions'),
      key: 'actions',
      render: (_, user) => (
        <Space wrap>
          {updateAllowed && (
            <Button type="link" onClick={() => open(user)}>
              {t('admin.edit')}
            </Button>
          )}
          {updateAllowed && !demo && user.id !== currentUserId && user.status === 'active' && (
            <Button
              type="link"
              onClick={() => {
                setReassignTo(undefined)
                setOffboarding(user)
              }}
            >
              {t('admin.offboard')}
            </Button>
          )}
          {updateAllowed && !demo && user.id !== currentUserId && (
            <Popconfirm
              title={t('admin.totpResetConfirm')}
              onConfirm={() =>
                void operations.resetMemberTotp(user.id).then(
                  () => message.success(t('admin.totpResetDone')),
                  (reason) => message.error(reason instanceof Error ? reason.message : t('admin.saveFailed'))
                )
              }
            >
              <Button type="link">{t('admin.totpReset')}</Button>
            </Popconfirm>
          )}
          {deleteAllowed && (
            <Popconfirm
              title={t('admin.deleteUser')}
              onConfirm={() => remove(user)}
              okText={t('admin.delete')}
              cancelText={t('admin.cancel')}
            >
              <Button type="link" danger>
                {t('admin.delete')}
              </Button>
            </Popconfirm>
          )}
        </Space>
      ),
    },
  ]
  return (
    <ResourceListPage
      title={t('admin.users')}
      description={t('admin.usersDescription')}
      notice={
        demo ? (
          <Alert type="info" showIcon title={t('admin.demo')} description={t('admin.demoDescription')} />
        ) : updateAllowed ? (
          <ScimPanel />
        ) : undefined
      }
      onSearch={list.search}
      searchValue={list.query.search}
      searchPlaceholder={t('admin.searchPlaceholder')}
      searchLabel={t('admin.search')}
      onReload={list.reload}
      error={list.error}
      retryText={t('admin.retry')}
      refreshText={t('admin.refresh')}
      columnSettings={{
        storageKey: 'admin.users',
        settingsText: t('patterns.table.columnSettings'),
        allText: t('patterns.table.allColumns'),
        firstText: t('patterns.table.firstColumns'),
        densityText: t('patterns.table.columnSettings'),
      }}
      exportFilename="users"
      exportColumns={['id', 'name', 'email', 'role', 'status']}
      exportCsvText={t('admin.exportCsv')}
      exportJsonText={t('admin.exportJson')}
      selectedText={(count) => t('admin.selectedCount', { count })}
      onSelectedRowKeysChange={(_, rows) => setSelected(rows)}
      batchActions={
        deleteAllowed && (
          <Button
            danger
            onClick={() => {
              void Promise.all(selected.map((user) => remove(user))).then(() => setSelected([]))
            }}
          >
            {t('admin.batchDelete')}
          </Button>
        )
      }
      columns={columns}
      dataSource={list.data.items}
      loading={list.loading}
      size={screens.md ? 'middle' : 'small'}
      scroll={screens.md ? { x: 650 } : undefined}
      pagination={{
        current: list.query.page,
        pageSize: list.query.pageSize,
        total: list.data.total,
        showSizeChanger: true,
      }}
      onTableChange={(pagination, _, sorter) => {
        const sort = Array.isArray(sorter) ? sorter[0] : sorter
        list.setQuery((current) => ({
          ...current,
          page: pagination.current ?? 1,
          pageSize: pagination.pageSize ?? 10,
          sort: sort.order ? String(sort.field) : undefined,
          order: sort.order === 'descend' ? 'desc' : 'asc',
        }))
      }}
      actions={
        createAllowed && (
          <Button type="primary" icon={<PlusOutlined aria-hidden />} onClick={() => open('new')}>
            {t('admin.addUser')}
          </Button>
        )
      }
    >
      <ResourceFormModal
        title={t(editing === 'new' ? 'admin.addUser' : 'admin.editUser')}
        open={editing !== null}
        busy={busy}
        error={error}
        okText={t('admin.save')}
        cancelText={t('admin.cancel')}
        onCancel={() => {
          setDirty(false)
          setEditing(null)
        }}
        onOk={() => void save()}
      >
        <Form
          key={editing === 'new' ? 'new' : (editing?.id ?? 'closed')}
          form={form}
          layout="vertical"
          preserve={false}
          onValuesChange={() => setDirty(true)}
          initialValues={
            editing === 'new'
              ? { status: 'active' }
              : editing
                ? {
                    name: editing.name,
                    email: editing.email,
                    role: editing.role,
                    status: editing.status,
                    departmentId: editing.departmentId ?? undefined,
                  }
                : undefined
          }
        >
          <Form.Item name="name" label={t('admin.name')} rules={[{ required: true, whitespace: true, max: 80 }]}>
            <Input maxLength={80} />
          </Form.Item>
          <Form.Item name="email" label={t('admin.email')} rules={[{ required: true, type: 'email' }]}>
            <Input type="email" />
          </Form.Item>
          {!demo && (
            <Form.Item
              name="password"
              label={t(editing === 'new' ? 'identity.password' : 'identity.resetPassword')}
              rules={[{ required: editing === 'new', min: 12, max: 256 }]}
            >
              <Input.Password autoComplete="new-password" />
            </Form.Item>
          )}
          <Form.Item name="role" label={t('admin.role')} rules={[{ required: true }]}>
            <DirectorySelect
              directory="roleCode"
              onRoleSelected={setSelectedRole}
              placeholder={t('admin.chooseRole')}
            />
          </Form.Item>
          <Form.Item name="status" label={t('admin.status')} rules={[{ required: true }]}>
            <Select options={['active', 'disabled'].map((value) => ({ value, label: t(`admin.${value}`) }))} />
          </Form.Item>
          {!demo && (
            <Form.Item name="departmentId" label={t('admin.department')}>
              <TreeSelect
                allowClear
                treeDefaultExpandAll
                placeholder={t('admin.departmentNone')}
                treeData={departmentSelectTree(departments)}
              />
            </Form.Item>
          )}
        </Form>
      </ResourceFormModal>
      <ResourceFormModal
        title={t('admin.offboard')}
        open={Boolean(offboarding)}
        busy={busy}
        error={error}
        okText={t('admin.offboard')}
        cancelText={t('admin.cancel')}
        onCancel={() => setOffboarding(undefined)}
        onOk={() => {
          if (!offboarding) return
          setBusy(true)
          void operations
            .offboardUser(offboarding.id, reassignTo)
            .then(() => {
              setOffboarding(undefined)
              list.reload()
              void message.success(t('admin.offboarded'))
            })
            .catch((reason) => setError(reason instanceof Error ? reason.message : t('admin.saveFailed')))
            .finally(() => setBusy(false))
        }}
      >
        <Typography.Paragraph>{t('admin.offboardConfirm')}</Typography.Paragraph>
        <DirectorySelect
          directory="users"
          value={reassignTo}
          onChange={(value) => setReassignTo(typeof value === 'string' ? value : undefined)}
          placeholder={t('admin.offboardReassign')}
        />
      </ResourceFormModal>
      {pending && <AccessProposalModal pending={pending} onClose={() => setPending(null)} />}
    </ResourceListPage>
  )
}
