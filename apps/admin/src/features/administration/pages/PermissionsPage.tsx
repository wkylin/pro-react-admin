import { useMemo } from 'react'
import { Alert, Button, Grid, Space, Table, Tag, Typography, type TableProps } from 'antd'
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router-dom'
import { getEnv } from '@platform/config/env'
import { useApplicationModules } from '@platform/modules'
import { useCheckPermission } from '@pro-react-admin/auth/browser'
import { permits } from '@pro-react-admin/auth/browser'
import { useResourceList } from '../model/useResourceList'
import type { ManagedRole } from '../model/resources'
import { groupPermissionCodes, permissionMatrixGroupsForProject } from '../model/permissionCatalog'
import ResourceWorkspace from './ResourceWorkspace'
import styles from './workspace.module.less'

export default function PermissionsPage() {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const projectId = getEnv('PROJECT')
  const { routes } = useApplicationModules()
  const permissionGroups = useMemo(() => permissionMatrixGroupsForProject(projectId, routes), [projectId, routes])
  const screens = Grid.useBreakpoint()
  const list = useResourceList('roles')
  const canEdit = useCheckPermission('role:update').hasPermission
  const renderMobileSummary = (role: ManagedRole) => {
    const grantedGroups = groupPermissionCodes(role.permissions)
    const nonDefaultScopes = (['user', 'role', 'customer', 'opportunity'] as const).flatMap((resource) => {
      const mode = role.scopes?.[resource]?.mode
      return mode && mode !== 'global' ? [{ resource, mode }] : []
    })

    return (
      <div className={`${styles.mobileMeta} ${styles.mobilePermissionSummary}`}>
        {grantedGroups.length ? (
          grantedGroups.map(({ resource, permissions }) => (
            <div className={styles.mobilePermissionGroup} key={resource}>
              <Typography.Text type="secondary">
                {t(`admin.permissionResource.${resource}`, { defaultValue: resource })}
              </Typography.Text>
              <Space className={styles.permissionTags} wrap size={[6, 6]}>
                {permissions.map((permission) => {
                  const action = permission.split(':')[1]
                  return (
                    <Tag key={permission} color="success" title={permission}>
                      {t(`admin.permissionAction.${action}`, { defaultValue: action })}
                    </Tag>
                  )
                })}
              </Space>
            </div>
          ))
        ) : (
          <Typography.Text type="secondary">{t('admin.permissionNone')}</Typography.Text>
        )}
        {nonDefaultScopes.length > 0 && (
          <div className={styles.mobilePermissionGroup}>
            <Typography.Text type="secondary">{t('admin.resourceScope')}</Typography.Text>
            <Space className={styles.permissionTags} wrap size={[6, 6]}>
              {nonDefaultScopes.map(({ resource, mode }) => (
                <Tag key={resource}>
                  {t(`admin.scopeResource.${resource}`)}: {t(`admin.scopeMode.${mode}`)}
                </Tag>
              ))}
            </Space>
          </div>
        )}
      </div>
    )
  }
  const columns: TableProps<ManagedRole>['columns'] = [
    {
      title: t('admin.permissionRoleName'),
      key: 'role',
      fixed: 'left',
      width: 190,
      render: (_, role) => (
        <div className={styles.identity}>
          <Typography.Text strong>{role.name}</Typography.Text>
          <Typography.Text className={styles.code} type="secondary">
            {role.code}
          </Typography.Text>
          {renderMobileSummary(role)}
        </div>
      ),
    },
    ...permissionGroups.map(({ key, permissions }) => ({
      title: t(`admin.permissionResource.${key}`, { defaultValue: key }),
      key,
      responsive: ['md' as const],
      width: key === 'user' || key === 'role' || key === 'tenant' ? 180 : 140,
      render: (_: unknown, role: ManagedRole) => {
        const granted = permissions.filter((permission) => permits(role.permissions, permission))
        return granted.length ? (
          <Space className={styles.permissionTags} wrap size={[6, 6]}>
            {granted.map((permission) => (
              <Tag key={permission} color="success" title={permission}>
                {t(`admin.permissionAction.${permission.split(':')[1]}`, {
                  defaultValue: permission.split(':')[1],
                })}
              </Tag>
            ))}
          </Space>
        ) : (
          <Typography.Text type="secondary">{t('admin.permissionNone')}</Typography.Text>
        )
      },
    })),
    {
      title: t('admin.resourceScope'),
      key: 'scopes',
      responsive: ['md' as const],
      width: 190,
      render: (_, role) => (
        <Space orientation="vertical" size={0}>
          {(['user', 'role', 'customer', 'opportunity'] as const).map((resource) => (
            <Typography.Text key={resource} type="secondary">
              {t(`admin.scopeResource.${resource}`)}:{' '}
              {t(`admin.scopeMode.${role.scopes?.[resource]?.mode ?? 'global'}`)}
              {role.scopes?.[resource]?.owner === 'self'
                ? ` · ${t('admin.scopeOwnerSelf')}`
                : role.scopes?.[resource]?.owner === 'department'
                  ? ` · ${t('admin.scopeOwnerDepartment')}`
                  : ''}
            </Typography.Text>
          ))}
        </Space>
      ),
    },
  ]

  return (
    <ResourceWorkspace
      title={t('admin.permissionManagement')}
      description={t('admin.permissionManagementDescription')}
      onSearch={list.search}
      searchValue={list.query.search}
      onReload={list.reload}
      error={list.error}
      actions={
        canEdit ? <Button onClick={() => navigate('/administration/roles')}>{t('admin.editRoles')}</Button> : undefined
      }
    >
      <Alert type="info" showIcon title={t('admin.permissionMatrixNote')} />
      <Table
        className={styles.permissionTable}
        rowKey="id"
        aria-label={t('admin.permissionManagement')}
        columns={columns}
        dataSource={list.data.items}
        loading={list.loading}
        size={screens.md ? 'middle' : 'small'}
        scroll={screens.md ? { x: 1150 } : undefined}
        locale={{ emptyText: t('admin.noRoles') }}
        pagination={{
          current: list.query.page,
          pageSize: list.query.pageSize,
          total: list.data.total,
          size: screens.md ? 'medium' : 'small',
          showSizeChanger: list.data.total > 10,
          showTotal: (total) => t('admin.permissionRoleCount', { count: total }),
          onChange: (page, pageSize) => list.setQuery((current) => ({ ...current, page, pageSize })),
        }}
      />
    </ResourceWorkspace>
  )
}
