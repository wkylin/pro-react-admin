import { useMemo, useState } from 'react'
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
  Typography,
  type TableProps,
} from 'antd'
import { PlusOutlined } from '@ant-design/icons'
import { useTranslation } from 'react-i18next'
import { getEnv } from '@platform/config/env'
import { useApplicationModules } from '@platform/modules'
import { useCheckPermission } from '@pro-react-admin/auth/browser'
import { ResourceFormModal, ResourceListPage, useDirtyFormGuard } from '@pro-react-admin/business-ui'
import { useAdministration } from '../model/AdministrationProvider'
import { useResourceList } from '../model/useResourceList'
import type { ManagedRole } from '../model/resources'
import { assignablePermissionCodes, groupPermissionCodes } from '../model/permissionCatalog'
import styles from './workspace.module.less'
import { permissionService } from '@pro-react-admin/auth/browser'
import type { ResourceScopes, ScopedResource } from '@pro-react-admin/auth/browser'
import AccessProposalModal, { type PendingProposal } from './AccessProposalModal'
import DirectorySelect from './DirectorySelect'

type RoleInput = Omit<ManagedRole, 'id'>
const scopedResources = ['user', 'role', 'customer', 'opportunity'] as const satisfies readonly ScopedResource[]
const normalizeScopes = (scopes: ResourceScopes | undefined): ResourceScopes =>
  Object.fromEntries(
    scopedResources.map((resource) => {
      const mode = scopes?.[resource]?.mode ?? 'global'
      return [
        resource,
        {
          mode,
          ids: mode === 'restricted' ? (scopes?.[resource]?.ids ?? []) : [],
          ...(scopes?.[resource]?.owner === 'self' || scopes?.[resource]?.owner === 'department'
            ? { owner: scopes[resource].owner }
            : {}),
        },
      ]
    })
  ) as ResourceScopes
const protectedRole = (role: ManagedRole) => role.code === 'tenant-admin' || role.code === 'super_admin'
export default function RolesPage() {
  const { t } = useTranslation()
  const projectId = getEnv('PROJECT')
  const { routes } = useApplicationModules()
  const permissionLabel = (code: string) => {
    const [resource, action] = code.split(':')
    return `${t(`admin.permissionResource.${resource}`, { defaultValue: resource })} · ${t(`admin.permissionAction.${action}`, { defaultValue: action })}`
  }
  const screens = Grid.useBreakpoint()
  const { provider, access, demo } = useAdministration()
  const { message } = App.useApp()
  const list = useResourceList('roles')
  const createAllowed = useCheckPermission('role:create').hasPermission
  const updateAllowed = useCheckPermission('role:update').hasPermission
  const deleteAllowed = useCheckPermission('role:delete').hasPermission
  const [form] = Form.useForm<RoleInput>()
  const [editing, setEditing] = useState<ManagedRole | 'new' | null>(null)
  const [dirty, setDirty] = useState(false)
  const [selected, setSelected] = useState<ManagedRole[]>([])
  useDirtyFormGuard(editing !== null && dirty, t('admin.unsavedChanges'))
  const permissionOptions = useMemo(() => {
    const existing = editing && editing !== 'new' ? editing.permissions : []
    return groupPermissionCodes(assignablePermissionCodes(projectId, existing, routes)).map(
      ({ resource, permissions }) => ({
        label: t(`admin.permissionResource.${resource}`, { defaultValue: resource }),
        options: permissions.map((value) => ({
          value,
          label: `${t(`admin.permissionAction.${value.split(':')[1]}`, { defaultValue: value.split(':')[1] })} · ${value}`,
        })),
      })
    )
  }, [editing, projectId, routes, t])
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string>()
  const [pending, setPending] = useState<PendingProposal | null>(null)
  const userScopeMode = Form.useWatch(['scopes', 'user', 'mode'], form)
  const roleScopeMode = Form.useWatch(['scopes', 'role', 'mode'], form)
  const customerScopeMode = Form.useWatch(['scopes', 'customer', 'mode'], form)
  const opportunityScopeMode = Form.useWatch(['scopes', 'opportunity', 'mode'], form)
  const scopeMode = {
    user: userScopeMode,
    role: roleScopeMode,
    customer: customerScopeMode,
    opportunity: opportunityScopeMode,
  }
  const open = (role: ManagedRole | 'new') => {
    setError(undefined)
    setDirty(false)
    setEditing(role)
  }
  const save = async () => {
    if (busy || !editing || (editing === 'new' ? !createAllowed : !updateAllowed)) return
    const input = await form.validateFields().catch(() => null)
    if (!input) return
    const scopes = normalizeScopes(input.scopes)
    const next = { ...input, permissions: input.permissions ?? [], scopes }
    const changed =
      editing === 'new'
        ? next.permissions.length > 0
        : JSON.stringify({ permissions: editing.permissions, scopes: normalizeScopes(editing.scopes) }) !==
          JSON.stringify({ permissions: next.permissions, scopes: next.scopes })
    setBusy(true)
    try {
      const governed = changed && (await access.governance()).requiresApproval
      if (governed) {
        const target =
          editing === 'new'
            ? await provider.create('roles', { ...next, permissions: [], scopes: {} })
            : await provider.update('roles', editing.id, { name: next.name, code: next.code })
        const change = { kind: 'role' as const, targetId: target.id, change: { permissions: next.permissions, scopes } }
        setPending({ change, target: target.name, created: editing === 'new' })
      } else if (editing === 'new') await provider.create('roles', next)
      else await provider.update('roles', editing.id, next)
      setEditing(null)
      setDirty(false)
      list.reload()
      if (!demo) void permissionService.getPermissions(true)
      if (!governed) void message.success(t('admin.saved'))
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : t('admin.saveFailed'))
    } finally {
      setBusy(false)
    }
  }
  const remove = async (role: ManagedRole) => {
    if (!deleteAllowed || protectedRole(role)) return
    try {
      await provider.remove('roles', role.id)
      list.reload()
      void message.success(t('admin.deleted'))
    } catch (reason) {
      void message.error(reason instanceof Error ? reason.message : t('admin.saveFailed'))
    }
  }
  const columns: TableProps<ManagedRole>['columns'] = [
    {
      title: t('admin.role'),
      dataIndex: 'name',
      render: (_, role) => (
        <div className={styles.identity}>
          <Typography.Text strong>{role.name}</Typography.Text>
          <div className={styles.mobileMeta}>
            <span className={styles.code}>{role.code}</span>
            {role.permissions.map((permission) => (
              <Tag key={permission} title={permission}>
                {permissionLabel(permission)}
              </Tag>
            ))}
          </div>
        </div>
      ),
    },
    {
      title: t('admin.code'),
      dataIndex: 'code',
      responsive: ['md'],
      render: (code: string) => <span className={styles.code}>{code}</span>,
    },
    {
      title: t('admin.permissions'),
      dataIndex: 'permissions',
      responsive: ['md'],
      render: (permissions: string[]) => (
        <Space wrap>
          {permissions.map((permission) => (
            <Tag key={permission} title={permission}>
              {permissionLabel(permission)}
            </Tag>
          ))}
        </Space>
      ),
    },
    {
      title: t('admin.resourceScope'),
      key: 'scopes',
      responsive: ['lg'],
      render: (_, role) => (
        <Space wrap>
          {scopedResources.map((resource) =>
            role.scopes?.[resource]?.mode && role.scopes[resource].mode !== 'global' ? (
              <Tag key={resource}>
                {t(`admin.scopeResource.${resource}`)}: {t(`admin.scopeMode.${role.scopes[resource].mode}`)}
              </Tag>
            ) : role.scopes?.[resource]?.owner === 'self' || role.scopes?.[resource]?.owner === 'department' ? (
              <Tag key={resource}>
                {t(`admin.scopeResource.${resource}`)}:{' '}
                {t(
                  role.scopes[resource].owner === 'department' ? 'admin.scopeOwnerDepartment' : 'admin.scopeOwnerSelf'
                )}
              </Tag>
            ) : null
          )}
        </Space>
      ),
    },
    {
      title: t('admin.actions'),
      key: 'actions',
      render: (_, role) => (
        <Space>
          {updateAllowed && !protectedRole(role) && (
            <Button type="link" onClick={() => open(role)}>
              {t('admin.edit')}
            </Button>
          )}
          {deleteAllowed && !protectedRole(role) && (
            <Popconfirm
              title={t('admin.deleteRole')}
              onConfirm={() => remove(role)}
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
      title={t('admin.roles')}
      description={t('admin.rolesDescription')}
      notice={demo && <Alert type="info" showIcon title={t('admin.demo')} description={t('admin.demoDescription')} />}
      onSearch={list.search}
      searchValue={list.query.search}
      searchPlaceholder={t('admin.searchPlaceholder')}
      searchLabel={t('admin.search')}
      onReload={list.reload}
      error={list.error}
      retryText={t('admin.retry')}
      refreshText={t('admin.refresh')}
      columnSettings={{
        storageKey: 'admin.roles',
        settingsText: t('patterns.table.columnSettings'),
        allText: t('patterns.table.allColumns'),
        firstText: t('patterns.table.firstColumns'),
        densityText: t('patterns.table.columnSettings'),
      }}
      exportFilename="roles"
      exportColumns={['id', 'name', 'code']}
      exportCsvText={t('admin.exportCsv')}
      exportJsonText={t('admin.exportJson')}
      selectedText={(count) => t('admin.selectedCount', { count })}
      onSelectedRowKeysChange={(_, rows) => setSelected(rows)}
      batchActions={
        deleteAllowed && (
          <Button
            danger
            onClick={() => {
              void Promise.all(selected.filter((role) => !protectedRole(role)).map((role) => remove(role))).then(() =>
                setSelected([])
              )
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
      onTableChange={(pagination) => {
        list.setQuery((current) => ({
          ...current,
          page: pagination.current ?? 1,
          pageSize: pagination.pageSize ?? 10,
        }))
      }}
      actions={
        createAllowed && (
          <Button type="primary" icon={<PlusOutlined aria-hidden />} onClick={() => open('new')}>
            {t('admin.addRole')}
          </Button>
        )
      }
    >
      <ResourceFormModal
        title={t(editing === 'new' ? 'admin.addRole' : 'admin.editRole')}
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
              ? {
                  permissions: [],
                  scopes: Object.fromEntries(
                    scopedResources.map((resource) => [resource, { mode: 'global', ids: [] }])
                  ),
                }
              : editing
                ? {
                    name: editing.name,
                    code: editing.code,
                    permissions: editing.permissions,
                    scopes: Object.fromEntries(
                      scopedResources.map((resource) => [
                        resource,
                        editing.scopes?.[resource] ?? { mode: 'global', ids: [] },
                      ])
                    ),
                  }
                : undefined
          }
        >
          <Form.Item name="name" label={t('admin.name')} rules={[{ required: true, whitespace: true, max: 80 }]}>
            <Input maxLength={80} />
          </Form.Item>
          <Form.Item name="code" label={t('admin.code')} rules={[{ required: true, pattern: /^[a-z][a-z0-9_-]*$/ }]}>
            <Input />
          </Form.Item>
          <Form.Item name="permissions" label={t('admin.permissions')} extra={t('admin.permissionSelectionHelp')}>
            <Select mode="multiple" options={permissionOptions} optionFilterProp="label" showSearch />
          </Form.Item>
          <Typography.Title level={5}>{t('admin.resourceScope')}</Typography.Title>
          <Typography.Paragraph type="secondary">{t('admin.resourceScopeHelp')}</Typography.Paragraph>
          {scopedResources.map((resource) => (
            <div key={resource}>
              <Form.Item name={['scopes', resource, 'mode']} label={t(`admin.scopeResource.${resource}`)}>
                <Select
                  options={(['global', 'restricted', 'deny'] as const).map((mode) => ({
                    value: mode,
                    label: t(`admin.scopeMode.${mode}`),
                  }))}
                />
              </Form.Item>
              {scopeMode[resource] === 'restricted' && (
                <Form.Item
                  name={['scopes', resource, 'ids']}
                  label={t('admin.scopeIds')}
                  rules={[{ required: true, type: 'array', min: 1, message: t('admin.scopeIdsRequired') }]}
                >
                  {resource === 'user' || resource === 'role' ? (
                    <DirectorySelect
                      directory={resource === 'user' ? 'users' : 'roles'}
                      placeholder={t('admin.scopeIdsPlaceholder')}
                    />
                  ) : (
                    <Select mode="tags" placeholder={t('admin.scopeIdsPlaceholder')} tokenSeparators={[',']} />
                  )}
                </Form.Item>
              )}
              {(resource === 'customer' || resource === 'opportunity') && (
                <Form.Item name={['scopes', resource, 'owner']} label={t('admin.scopeOwner')}>
                  <Select
                    allowClear
                    options={[
                      { value: 'self', label: t('admin.scopeOwnerSelf') },
                      { value: 'department', label: t('admin.scopeOwnerDepartment') },
                    ]}
                    placeholder={t('admin.scopeOwnerAny')}
                  />
                </Form.Item>
              )}
            </div>
          ))}
        </Form>
      </ResourceFormModal>
      {pending && <AccessProposalModal pending={pending} onClose={() => setPending(null)} />}
    </ResourceListPage>
  )
}
