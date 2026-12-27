import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react'
import {
  Alert,
  Button,
  Card,
  Col,
  Empty,
  Form,
  Input,
  Row,
  Select,
  Space,
  Statistic,
  Table,
  Tag,
  Typography,
} from 'antd'
import { Link, NavLink, Navigate, Route, Routes, useNavigate, useParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { createStore, type StoreApi } from 'zustand/vanilla'
import { useStore } from 'zustand'
import { RemoteScope } from '@pro-react-admin/app-shell'
import { BusinessPage } from '@pro-react-admin/business-ui'
import { readEnterpriseSession, useSessionIdentity } from '@pro-react-admin/auth/browser'
import { emitMfeEvent, patchMfeSharedState } from '@platform/mfe/bridge'
import { workflow } from '@platform/mfe/workflow-client'
import type { Requirement, RequirementPriority } from '@platform/mfe/workflow-demo'
import styles from './requirements.module.less'

type Draft = { title: string; description: string; priority: RequirementPriority }
type State = {
  search: string
  status: string
  draft: Draft
  setSearch: (value: string) => void
  setStatus: (value: string) => void
  setDraft: (value: Partial<Draft>) => void
  resetDraft: () => void
}
const emptyDraft = (): Draft => ({ title: '', description: '', priority: 'medium' })
const StoreContext = createContext<StoreApi<State> | null>(null)
function RequirementStore({ children }: { children: ReactNode }) {
  const [store] = useState(() =>
    createStore<State>((set) => ({
      search: '',
      status: 'all',
      draft: emptyDraft(),
      setSearch: (search) => set({ search }),
      setStatus: (status) => set({ status }),
      setDraft: (value) => set((state) => ({ draft: { ...state.draft, ...value } })),
      resetDraft: () => set({ draft: emptyDraft() }),
    }))
  )
  return <StoreContext.Provider value={store}>{children}</StoreContext.Provider>
}
function useRequirementStore<T>(selector: (state: State) => T): T {
  const store = useContext(StoreContext)
  if (!store) throw new Error('RequirementStore is missing')
  return useStore(store, selector)
}
function useCopy() {
  const { t } = useTranslation()
  return (key: string, fallback: string) => t(`mfeA.${key}`, { defaultValue: fallback })
}
const statusNames: Record<Requirement['status'], string> = {
  draft: '草稿',
  ready: '待测试',
  in_test: '测试中',
  passed: '已通过',
  failed: '未通过',
}
const priorityNames: Record<RequirementPriority, string> = { low: '低', medium: '中', high: '高' }
const statusKeys: Record<Requirement['status'], string> = {
  draft: 'statusDraft',
  ready: 'statusReady',
  in_test: 'statusInTest',
  passed: 'statusPassed',
  failed: 'statusFailed',
}
const priorityKeys: Record<RequirementPriority, string> = {
  low: 'priorityLow',
  medium: 'priorityMedium',
  high: 'priorityHigh',
}
function Status({ value }: { value: Requirement['status'] }) {
  const copy = useCopy()
  const color = { draft: 'default', ready: 'blue', in_test: 'processing', passed: 'success', failed: 'error' }[value]
  return <Tag color={color}>{copy(statusKeys[value], statusNames[value])}</Tag>
}
function AccessGate({ children }: { children: ReactNode }) {
  const copy = useCopy()
  if (workflow.mode === 'enterprise' && !readEnterpriseSession())
    return (
      <div className={styles.access}>
        <Alert
          type="info"
          showIcon
          title={copy('signInRequired', '请先登录企业账号')}
          description={<Link to="/signin">{copy('signIn', '前往登录')}</Link>}
        />
      </div>
    )
  return children
}
function useRequirements() {
  const [rows, setRows] = useState<Requirement[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(false)
  const load = useCallback(async () => {
    try {
      setRows(await workflow.listRequirements())
      setError(false)
    } catch {
      setError(true)
    } finally {
      setLoading(false)
    }
  }, [])
  useEffect(() => {
    void load()
    return workflow.subscribe(() => void load())
  }, [load])
  return { rows, loading, error, reload: load }
}
function Navigation() {
  const copy = useCopy()
  return (
    <nav className={styles.navigation} aria-label={copy('requirements', '需求列表')}>
      <NavLink end to="/projectA/requirements" className={({ isActive }) => (isActive ? styles.navActive : '')}>
        {copy('requirements', '需求列表')}
      </NavLink>
      <NavLink to="/projectA/requirements/new" className={({ isActive }) => (isActive ? styles.navActive : '')}>
        {copy('newRequirement', '新建需求')}
      </NavLink>
    </nav>
  )
}
function DataNotice() {
  const copy = useCopy()
  return (
    <Alert
      showIcon
      type={workflow.mode === 'demo' ? 'info' : 'success'}
      title={
        workflow.mode === 'demo'
          ? copy('demoNotice', '演示模式：数据保存在当前浏览器，同源页面共享。')
          : copy('enterpriseNotice', '企业模式：数据保存在当前租户的服务端。')
      }
    />
  )
}
function RequirementList() {
  const copy = useCopy()
  const { rows, loading, error, reload } = useRequirements()
  const search = useRequirementStore((state) => state.search)
  const setSearch = useRequirementStore((state) => state.setSearch)
  const status = useRequirementStore((state) => state.status)
  const setStatus = useRequirementStore((state) => state.setStatus)
  const visible = rows.filter(
    (row) =>
      (status === 'all' || row.status === status) &&
      `${row.title} ${row.description}`.toLowerCase().includes(search.trim().toLowerCase())
  )
  return (
    <BusinessPage
      title={copy('title', '研发需求中心')}
      description={copy('listDescription', '管理需求，从研发工作流将需求交给测试质量中心。')}
      eyebrow={<Navigation />}
      actions={
        <Link to="/projectA/requirements/new">
          <Button type="primary">{copy('newRequirement', '新建需求')}</Button>
        </Link>
      }
    >
      <DataNotice />
      <Row gutter={[12, 12]} className={styles.metrics}>
        <Col xs={8}>
          <Card size="small" className={styles.metricCard}>
            <Statistic title={copy('total', '需求总数')} value={rows.length} />
          </Card>
        </Col>
        <Col xs={8}>
          <Card size="small" className={styles.metricCard}>
            <Statistic title={copy('awaiting', '待测试')} value={rows.filter((row) => row.status === 'ready').length} />
          </Card>
        </Col>
        <Col xs={8}>
          <Card size="small" className={styles.metricCard}>
            <Statistic
              title={copy('testing', '测试中')}
              value={rows.filter((row) => row.status === 'in_test').length}
            />
          </Card>
        </Col>
      </Row>
      <Card className={styles.listCard} title={copy('requirements', '需求列表')}>
        <div className={styles.filters}>
          <Input.Search
            allowClear
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder={copy('search', '搜索需求标题或描述')}
            aria-label={copy('search', '搜索需求标题或描述')}
          />
          <Select
            value={status}
            onChange={setStatus}
            aria-label={copy('filterStatus', '筛选状态')}
            options={[
              { value: 'all', label: copy('allStatuses', '全部状态') },
              ...Object.entries(statusNames).map(([value, label]) => ({
                value,
                label: copy(statusKeys[value as Requirement['status']], label),
              })),
            ]}
          />
        </div>
        {error ? (
          <Alert
            type="error"
            showIcon
            title={copy('loadFailed', '需求加载失败，请重试。')}
            action={<Button onClick={() => void reload()}>{copy('retry', '重试')}</Button>}
          />
        ) : (
          <Table<Requirement>
            rowKey="id"
            loading={loading}
            dataSource={visible}
            scroll={{ x: 580 }}
            pagination={{ pageSize: 8, hideOnSinglePage: true }}
            columns={[
              {
                title: copy('requirement', '需求'),
                dataIndex: 'title',
                render: (title: string, row) => (
                  <Link to={`/projectA/requirements/${encodeURIComponent(row.id)}`}>{title}</Link>
                ),
              },
              {
                title: copy('priority', '优先级'),
                dataIndex: 'priority',
                render: (value: RequirementPriority) => copy(priorityKeys[value], priorityNames[value]),
              },
              {
                title: copy('statusLabel', '状态'),
                dataIndex: 'status',
                render: (value: Requirement['status']) => <Status value={value} />,
              },
              {
                title: copy('updatedAt', '更新时间'),
                dataIndex: 'updatedAt',
                render: (value: string) => new Date(value).toLocaleString(),
              },
            ]}
          />
        )}
      </Card>
    </BusinessPage>
  )
}
function NewRequirement() {
  const copy = useCopy()
  const navigate = useNavigate()
  const draft = useRequirementStore((state) => state.draft)
  const setDraft = useRequirementStore((state) => state.setDraft)
  const resetDraft = useRequirementStore((state) => state.resetDraft)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(false)
  const submit = async () => {
    if (!draft.title.trim()) {
      setError(true)
      return
    }
    setBusy(true)
    setError(false)
    try {
      const item = await workflow.createRequirement({ ...draft, title: draft.title.trim() })
      resetDraft()
      navigate(`/projectA/requirements/${encodeURIComponent(item.id)}`)
    } catch {
      setError(true)
    } finally {
      setBusy(false)
    }
  }
  return (
    <BusinessPage
      title={copy('newRequirement', '新建需求')}
      description={copy('draftHint', '草稿只保存在当前项目状态中，提交后进入需求列表。')}
      eyebrow={<Navigation />}
    >
      <DataNotice />
      <Card className={styles.formCard}>
        {error && (
          <Alert
            type="error"
            showIcon
            title={copy('saveFailed', '请输入需求标题，或稍后重试。')}
            className={styles.alert}
          />
        )}
        <Form className={styles.form} layout="vertical" onFinish={() => void submit()}>
          <div className={styles.formFields}>
            <Form.Item label={copy('requirementTitle', '需求标题')} htmlFor="requirement-title" required>
              <Input
                id="requirement-title"
                value={draft.title}
                maxLength={120}
                onChange={(event) => setDraft({ title: event.target.value })}
              />
            </Form.Item>
            <Form.Item label={copy('priority', '优先级')} htmlFor="requirement-priority">
              <Select
                id="requirement-priority"
                value={draft.priority}
                onChange={(priority: RequirementPriority) => setDraft({ priority })}
                options={Object.entries(priorityNames).map(([value, label]) => ({
                  value,
                  label: copy(priorityKeys[value as RequirementPriority], label),
                }))}
              />
            </Form.Item>
          </div>
          <Form.Item label={copy('description', '需求描述')} htmlFor="requirement-description">
            <Input.TextArea
              id="requirement-description"
              value={draft.description}
              maxLength={2000}
              rows={5}
              onChange={(event) => setDraft({ description: event.target.value })}
            />
          </Form.Item>
          <Space className={styles.formActions} wrap>
            <Button type="primary" htmlType="submit" loading={busy}>
              {copy('create', '创建需求')}
            </Button>
            <Link to="/projectA/requirements">
              <Button>{copy('cancel', '返回列表')}</Button>
            </Link>
          </Space>
        </Form>
      </Card>
    </BusinessPage>
  )
}
function RequirementDetail({ embedded }: { embedded: boolean }) {
  const copy = useCopy()
  const { id = '' } = useParams()
  const [item, setItem] = useState<Requirement>()
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(false)
  const [notice, setNotice] = useState(false)
  const [submitError, setSubmitError] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const latestRequest = useRef(0)
  const load = useCallback(async () => {
    const request = ++latestRequest.current
    try {
      const result = await workflow.getRequirement(id)
      if (request === latestRequest.current) {
        setItem(result)
        setError(false)
      }
    } catch {
      if (request === latestRequest.current) {
        setItem(undefined)
        setError(true)
      }
    } finally {
      if (request === latestRequest.current) setLoading(false)
    }
  }, [id])
  useEffect(() => {
    const requestRef = latestRequest
    setItem(undefined)
    setLoading(true)
    void load()
    const unsubscribe = workflow.subscribe(() => void load())
    return () => {
      requestRef.current++
      unsubscribe()
    }
  }, [load])
  const submitTest = async () => {
    if (!item || item.id !== id) return
    setSubmitting(true)
    setSubmitError(false)
    try {
      // New requirements already start ready. A saved draft must be submitted
      // before navigating; never reset a result or an active test to ready.
      if (item.status === 'draft') setItem(await workflow.setRequirementStatus(item.id, 'ready'))
      if (!embedded) {
        setNotice(true)
        return
      }
      const event = {
        version: 1,
        id: globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random()}`,
        type: 'requirement.submitted',
        from: 'projectA',
        requirementId: item.id,
        at: Date.now(),
      }
      patchMfeSharedState({ workflowEvent: event }, 'projectA')
      emitMfeEvent('mfe:navigate', {
        to: `/projectB/tasks/new?requirementId=${encodeURIComponent(item.id)}`,
        from: 'projectA',
      })
    } catch {
      setSubmitError(true)
    } finally {
      setSubmitting(false)
    }
  }
  return (
    <BusinessPage
      title={(item?.id === id && item.title) || copy('detail', '需求详情')}
      eyebrow={<Navigation />}
      actions={
        item?.id === id &&
        !error && (
          <Button type="primary" loading={submitting} onClick={() => void submitTest()}>
            {copy('sendToTest', '提交测试')}
          </Button>
        )
      }
    >
      <DataNotice />
      {submitError && <Alert showIcon type="error" title={copy('submitFailed', '提交失败，请检查权限后重试。')} />}
      {notice && (
        <Alert
          showIcon
          type="info"
          title={copy(
            'standaloneNotice',
            '独立运行时请通过 Shell 打开测试质量中心，或在同源演示环境中手动选择此需求。'
          )}
        />
      )}
      {loading ? (
        <Card loading />
      ) : error ? (
        <Alert
          type="error"
          showIcon
          title={copy('loadFailed', '需求加载失败，请重试。')}
          action={<Button onClick={() => void load()}>{copy('retry', '重试')}</Button>}
        />
      ) : !item || item.id !== id ? (
        <Empty description={copy('notFound', '需求不存在或无法访问')} />
      ) : (
        <Card className={styles.detailCard}>
          <Space orientation="vertical" size={16} className={styles.detail}>
            <Space wrap>
              <Status value={item.status} />
              <Tag>
                {copy('priority', '优先级')} · {copy(priorityKeys[item.priority], priorityNames[item.priority])}
              </Tag>
            </Space>
            <div>
              <Typography.Text type="secondary">{copy('description', '需求描述')}</Typography.Text>
              <Typography.Paragraph className={styles.description}>{item.description || '—'}</Typography.Paragraph>
            </div>
            <Typography.Text type="secondary">
              {copy('updatedAt', '更新时间')} · {new Date(item.updatedAt).toLocaleString()}
            </Typography.Text>
          </Space>
        </Card>
      )}
    </BusinessPage>
  )
}
function UnknownRoute() {
  const copy = useCopy()
  return (
    <BusinessPage title={copy('notFound', '需求不存在或无法访问')} eyebrow={<Navigation />}>
      <Empty description={copy('notFound', '需求不存在或无法访问')} />
    </BusinessPage>
  )
}
function RequirementRoutes({ embedded }: { embedded: boolean }) {
  const identity = useSessionIdentity()
  return (
    <RequirementStore key={identity}>
      <AccessGate>
        <Routes>
          <Route index element={<Navigate to="requirements" replace />} />
          <Route path="requirements" element={<RequirementList />} />
          <Route path="requirements/new" element={<NewRequirement />} />
          <Route path="requirements/:id" element={<RequirementDetail embedded={embedded} />} />
          <Route path="*" element={<UnknownRoute />} />
        </Routes>
      </AccessGate>
    </RequirementStore>
  )
}
export function ProjectAStandaloneApp() {
  return (
    <RemoteScope projectId="projectA">
      <RequirementRoutes embedded={false} />
    </RemoteScope>
  )
}
export default function ProjectARemoteApp() {
  return (
    <RemoteScope projectId="projectA">
      <RequirementRoutes embedded />
    </RemoteScope>
  )
}
