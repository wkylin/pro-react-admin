import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Alert, App, Button, Empty, Form, Input, Popconfirm, Select, Space, Table, TreeSelect, Typography } from 'antd'
import { ApartmentOutlined, BankOutlined, PlusOutlined, ReloadOutlined, UserOutlined } from '@ant-design/icons'
import { useTranslation } from 'react-i18next'
import { useCheckPermission } from '@pro-react-admin/auth/browser'
import { BusinessPage, ResourceFormModal } from '@pro-react-admin/business-ui'
import TreeList, { type TreeListRef } from '@wui/data-display/TreeList'
import OrgChart from '@wui/visualization/OrgChart'
import { useActivate } from '@platform/keep-alive'
import { useAdministration } from '../model/AdministrationProvider'
import {
  DEPARTMENT_NONE_ID,
  DEPARTMENT_ROOT_ID,
  departmentIdFromTreeKey,
  departmentOrgChart,
  departmentSelectTree,
  departmentTreeItems,
  departmentTreeKey,
  descendantDepartmentIds,
} from '../model/departments'
import { operations, type Department, type DepartmentMember } from '../api/operations'
import styles from './workspace.module.less'

const departmentErrorKeys: Record<string, string> = {
  invalid_department_parent: 'admin.departmentInvalidParent',
  department_has_children: 'admin.departmentHasChildren',
  department_has_members: 'admin.departmentHasMembers',
  duplicate_record: 'admin.departmentDuplicate',
}

function departmentErrorMessage(reason: unknown, fallback: string) {
  const code =
    reason && typeof reason === 'object' && 'response' in reason
      ? (reason as { response?: { data?: { error?: unknown } } }).response?.data?.error
      : undefined
  if (typeof code === 'string' && departmentErrorKeys[code]) return departmentErrorKeys[code]
  return reason instanceof Error ? reason.message : fallback
}

export default function DepartmentsPage() {
  const { t } = useTranslation()
  const { demo } = useAdministration()
  const { message } = App.useApp()
  const updateAllowed = useCheckPermission('user:update').hasPermission
  const [departments, setDepartments] = useState<Department[]>([])
  const [members, setMembers] = useState<DepartmentMember[]>([])
  const [unassigned, setUnassigned] = useState<DepartmentMember[]>([])
  const [selectedId, setSelectedId] = useState(DEPARTMENT_ROOT_ID)
  const [treeEpoch, setTreeEpoch] = useState(0)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string>()
  const [open, setOpen] = useState(false)
  const [editing, setEditing] = useState<Department>()
  const [busy, setBusy] = useState(false)
  const [assignId, setAssignId] = useState<string>()
  const [form] = Form.useForm<{ name: string; parentId?: string | null }>()
  const treeRef = useRef<TreeListRef>(null)
  const selected = departments.find((item) => item.id === selectedId)
  const memberLabel = useCallback((count: number) => t('admin.departmentMemberCount', { count }), [t])
  const treeItems = useMemo(
    () =>
      departmentTreeItems(departments, {
        root: t('admin.departmentRoot'),
        none: t('admin.departmentNone'),
      }),
    [departments, t]
  )
  const orgData = useMemo(
    () => departmentOrgChart(departments, { root: t('admin.departmentRoot'), members: memberLabel }),
    [departments, memberLabel, t]
  )
  const parentOptions = useMemo(
    () => departmentSelectTree(departments, editing ? descendantDepartmentIds(departments, editing.id) : new Set()),
    [departments, editing]
  )

  const load = useCallback(async () => {
    if (demo) return
    setLoading(true)
    try {
      const rows = await operations.listDepartments()
      setDepartments(rows)
      setTreeEpoch((value) => value + 1)
      setError(undefined)
    } catch (reason) {
      setError(t(departmentErrorMessage(reason, 'admin.saveFailed')))
    } finally {
      setLoading(false)
    }
  }, [demo, t])

  const loadMembers = useCallback(async () => {
    if (demo) return
    if (selectedId === DEPARTMENT_ROOT_ID) {
      setMembers([])
      setUnassigned([])
      return
    }
    try {
      const [current, free] = await Promise.all([
        operations.listDepartmentMembers(selectedId),
        selectedId === DEPARTMENT_NONE_ID ? Promise.resolve([]) : operations.listDepartmentMembers(DEPARTMENT_NONE_ID),
      ])
      setMembers(current)
      setUnassigned(free)
    } catch (reason) {
      setError(t(departmentErrorMessage(reason, 'admin.saveFailed')))
    }
  }, [demo, selectedId, t])

  useEffect(() => {
    void load()
  }, [load])
  useEffect(() => {
    void loadMembers()
  }, [loadMembers])
  useActivate(() => {
    void load()
    void loadMembers()
  })
  useEffect(() => {
    if (demo) return
    let cancelled = false
    let frames = 0
    const expand = () => {
      if (cancelled) return
      const data = treeRef.current?.treeData
      if (!data?.length) {
        if (frames++ < 60) requestAnimationFrame(expand)
        return
      }
      const keys: string[] = []
      const walk = (nodes: typeof data) => {
        for (const node of nodes) {
          keys.push(String(node.key))
          if (node.children?.length) walk(node.children)
        }
      }
      walk(data)
      treeRef.current?.setExpandedKeys(keys)
    }
    expand()
    return () => {
      cancelled = true
    }
  }, [demo, treeEpoch, departments])

  const save = async () => {
    const input = await form.validateFields().catch(() => null)
    if (!input) return
    setBusy(true)
    try {
      const parentId = input.parentId || null
      if (editing) await operations.updateDepartment(editing.id, { name: input.name, parentId })
      else await operations.createDepartment({ name: input.name, parentId })
      setOpen(false)
      setEditing(undefined)
      form.resetFields()
      await load()
      void message.success(t('admin.saved'))
    } catch (reason) {
      setError(t(departmentErrorMessage(reason, 'admin.saveFailed')))
    } finally {
      setBusy(false)
    }
  }

  const remove = async () => {
    if (!selected) return
    setBusy(true)
    try {
      await operations.deleteDepartment(selected.id)
      setSelectedId(DEPARTMENT_ROOT_ID)
      await load()
      void message.success(t('admin.deleted'))
    } catch (reason) {
      setError(t(departmentErrorMessage(reason, 'admin.saveFailed')))
    } finally {
      setBusy(false)
    }
  }

  const assign = async (userId: string, departmentId: string | null) => {
    setBusy(true)
    try {
      await operations.assignDepartment(userId, departmentId)
      setAssignId(undefined)
      await load()
      await loadMembers()
      void message.success(t('admin.saved'))
    } catch (reason) {
      setError(t(departmentErrorMessage(reason, 'admin.saveFailed')))
    } finally {
      setBusy(false)
    }
  }

  const openCreate = () => {
    setError(undefined)
    setEditing(undefined)
    form.setFieldsValue({
      name: '',
      parentId: selected && selectedId !== DEPARTMENT_NONE_ID ? selected.id : undefined,
    })
    setOpen(true)
  }

  const openEdit = () => {
    if (!selected) return
    setError(undefined)
    setEditing(selected)
    form.setFieldsValue({ name: selected.name, parentId: selected.parentId ?? undefined })
    setOpen(true)
  }

  return (
    <BusinessPage
      title={t('admin.departments')}
      description={t('admin.departmentsDescription')}
      notice={demo && <Alert type="info" showIcon title={t('admin.demo')} description={t('admin.operationsNeedApi')} />}
      actions={
        <Space wrap>
          <Button aria-label={t('admin.refresh')} icon={<ReloadOutlined />} onClick={() => void load()} />
          {updateAllowed && !demo && (
            <Button type="primary" icon={<PlusOutlined />} onClick={openCreate}>
              {t('admin.departmentCreate')}
            </Button>
          )}
        </Space>
      }
    >
      {error && <Alert type="error" showIcon title={error} style={{ marginBottom: 16 }} />}
      <div className={styles.departmentLayout}>
        <section className={styles.departmentTree} aria-label={t('admin.departmentTree')}>
          <Typography.Title level={5}>{t('admin.departmentTree')}</Typography.Title>
          {demo ? (
            <Empty description={t('admin.operationsNeedApi')} />
          ) : (
            <TreeList
              ref={treeRef}
              search
              selectable
              blockNode
              showLine
              expandAll
              className={styles.departmentTreeList}
              searchLabel={t('admin.departmentSearch')}
              queryKey={treeEpoch}
              selectedKeys={[departmentTreeKey(departments, selectedId)]}
              setSelectedKeys={(keys) => {
                setError(undefined)
                setSelectedId(departmentIdFromTreeKey(String(keys[0] ?? DEPARTMENT_ROOT_ID)))
              }}
              getTreeList={async () => ({ status: 1, data: treeItems })}
              titleRender={(node) => {
                const id = String(node.realId ?? node.id)
                const department = departments.find((item) => item.id === id)
                const Icon =
                  id === DEPARTMENT_ROOT_ID
                    ? BankOutlined
                    : id === DEPARTMENT_NONE_ID
                      ? UserOutlined
                      : ApartmentOutlined
                return (
                  <span className={styles.departmentTreeNode}>
                    <Icon aria-hidden />
                    <span className={styles.departmentTreeName}>{department?.name ?? node.name}</span>
                    {department ? <span className={styles.departmentTreeCount}>{department.memberCount}</span> : null}
                  </span>
                )
              }}
              onError={(reason) => setError(t(departmentErrorMessage(reason, 'admin.saveFailed')))}
            />
          )}
        </section>
        <section className={styles.departmentMain}>
          <Typography.Title level={5}>{t('admin.departmentOrgChart')}</Typography.Title>
          {departments.length ? (
            <div className={styles.departmentChart}>
              <OrgChart
                data={orgData}
                onNodeClick={(node) => {
                  setError(undefined)
                  setSelectedId(String(node.id))
                }}
                highlightOnHover
              />
            </div>
          ) : (
            <Empty description={loading ? t('admin.refresh') : t('admin.departmentSelectHint')} />
          )}
          <div className={styles.departmentDetail}>
            {selectedId === DEPARTMENT_ROOT_ID ? (
              <Typography.Paragraph type="secondary">{t('admin.departmentSelectHint')}</Typography.Paragraph>
            ) : (
              <>
                <Space wrap className={styles.departmentDetailHead}>
                  <Typography.Title level={5} style={{ margin: 0 }}>
                    {selectedId === DEPARTMENT_NONE_ID ? t('admin.departmentNone') : selected?.name}
                  </Typography.Title>
                  {updateAllowed && selected && (
                    <>
                      <Button onClick={openEdit}>{t('admin.departmentEdit')}</Button>
                      <Popconfirm
                        title={t('admin.departmentDeleteConfirm')}
                        okText={t('admin.delete')}
                        cancelText={t('admin.cancel')}
                        onConfirm={() => void remove()}
                      >
                        <Button danger>{t('admin.departmentDelete')}</Button>
                      </Popconfirm>
                    </>
                  )}
                </Space>
                {updateAllowed && selected && (
                  <Space wrap className={styles.departmentAssign}>
                    <Select
                      showSearch
                      optionFilterProp="label"
                      placeholder={t('admin.departmentAssign')}
                      value={assignId}
                      style={{ minWidth: 240 }}
                      options={unassigned.map((item) => ({ value: item.id, label: `${item.name} · ${item.email}` }))}
                      onChange={setAssignId}
                    />
                    <Button
                      type="primary"
                      disabled={!assignId}
                      loading={busy}
                      onClick={() => assignId && void assign(assignId, selected.id)}
                    >
                      {t('admin.departmentAssign')}
                    </Button>
                  </Space>
                )}
                <Table
                  rowKey="id"
                  size="small"
                  pagination={false}
                  loading={loading}
                  dataSource={members}
                  locale={{ emptyText: t('admin.departmentMembersEmpty') }}
                  columns={[
                    { title: t('admin.member'), dataIndex: 'name' },
                    { title: t('admin.email'), dataIndex: 'email' },
                    { title: t('admin.role'), dataIndex: 'role' },
                    ...(updateAllowed && selectedId !== DEPARTMENT_NONE_ID
                      ? [
                          {
                            title: t('admin.actions'),
                            key: 'actions',
                            render: (_: unknown, member: DepartmentMember) => (
                              <Button type="link" onClick={() => void assign(member.id, null)}>
                                {t('admin.departmentUnassign')}
                              </Button>
                            ),
                          },
                        ]
                      : []),
                  ]}
                />
              </>
            )}
          </div>
        </section>
      </div>
      <ResourceFormModal
        title={t(editing ? 'admin.departmentEdit' : 'admin.departmentCreate')}
        open={open}
        busy={busy}
        error={error}
        okText={t('admin.save')}
        cancelText={t('admin.cancel')}
        onCancel={() => {
          setOpen(false)
          setEditing(undefined)
        }}
        onOk={() => void save()}
      >
        <Form form={form} layout="vertical">
          <Form.Item name="name" label={t('admin.name')} rules={[{ required: true, whitespace: true, max: 80 }]}>
            <Input maxLength={80} />
          </Form.Item>
          <Form.Item name="parentId" label={t('admin.departmentParent')}>
            <TreeSelect
              allowClear
              treeDefaultExpandAll
              placeholder={t('admin.departmentAsRoot')}
              treeData={parentOptions}
            />
          </Form.Item>
        </Form>
      </ResourceFormModal>
    </BusinessPage>
  )
}
