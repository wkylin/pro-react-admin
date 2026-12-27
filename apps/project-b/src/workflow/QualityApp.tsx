import { useCallback, useEffect, useState, type ReactNode } from 'react'
import { Alert, Button, Card, Empty, Form, Input, List, Select, Space, Spin, Tag, Typography } from 'antd'
import { PlusOutlined } from '@ant-design/icons'
import { Link, NavLink, Navigate, Route, Routes, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { readEnterpriseSession, useSessionIdentity } from '@pro-react-admin/auth/browser'
import { patchMfeSharedState } from '@platform/mfe/bridge'
import { workflow } from '@platform/mfe/workflow-client'
import type { Requirement, TestTask } from '@platform/mfe/workflow-demo'
import ProjectBHome from '../pages/Home'
import ProjectBAbout from '../pages/About'
import ProjectBReuse from '../pages/Reuse'
import { QualityProvider, useQualityStore } from './QualityStore'
import styles from './quality.module.less'

const { Text } = Typography

type Snapshot = { tasks: TestTask[]; requirements: Requirement[] }

async function optionalRecord<T>(request: Promise<T | undefined>): Promise<T | undefined> {
  try {
    return await request
  } catch (error) {
    if (typeof error === 'object' && error !== null && 'status' in error && error.status === 404) return undefined
    throw error
  }
}

function useWorkflowData({ taskId, requirementId }: { taskId?: string; requirementId?: string } = {}) {
  const identity = useSessionIdentity()
  const signedIn = workflow.mode === 'demo' || Boolean(readEnterpriseSession())
  const [data, setData] = useState<Snapshot>({ tasks: [], requirements: [] })
  const [loading, setLoading] = useState(signedIn)
  const [error, setError] = useState(false)
  const [version, setVersion] = useState(0)
  const reload = useCallback(() => setVersion((current) => current + 1), [])
  useEffect(() => workflow.subscribe(reload), [reload])
  useEffect(() => {
    let active = true
    if (!signedIn) {
      setData({ tasks: [], requirements: [] })
      setLoading(false)
      return () => {
        active = false
      }
    }
    setLoading(true)
    setError(false)
    const load = async (): Promise<[TestTask[], Requirement[]]> => {
      if (taskId) {
        const task = await optionalRecord(workflow.getTestTask(taskId))
        if (!task) return [[], []]
        const requirement = await optionalRecord(workflow.getRequirement(task.requirementId))
        return [[task], requirement ? [requirement] : []]
      }
      const [tasks, requirements] = await Promise.all([workflow.listTestTasks(), workflow.listRequirements()])
      if (requirementId && !requirements.some((item) => item.id === requirementId)) {
        const requirement = await optionalRecord(workflow.getRequirement(requirementId))
        if (requirement) requirements.push(requirement)
      }
      return [tasks, requirements]
    }
    void load()
      .then(
        ([tasks, requirements]) => {
          if (active) setData({ tasks, requirements })
        },
        () => {
          if (active) setError(true)
        }
      )
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [identity, signedIn, version, taskId, requirementId])
  return { ...data, signedIn, loading, error, reload }
}

function Status({ status }: { status: TestTask['status'] }) {
  const { t } = useTranslation()
  return (
    <Tag color={status === 'passed' ? 'success' : status === 'failed' ? 'error' : 'processing'}>
      {t(`mfeB.${status}`)}
    </Tag>
  )
}

function Frame({ children }: { children: ReactNode }) {
  const { t } = useTranslation()
  return (
    <main className={styles.page}>
      <header className={styles.header}>
        <div>
          <h1 className={styles.title}>{t('mfeB.title')}</h1>
          <p className={styles.intro}>{t('mfeB.subtitle')}</p>
        </div>
        <nav className={styles.navigation} aria-label={t('mfeB.title')}>
          <NavLink to="/projectB/tasks">{t('mfeB.tasks')}</NavLink>
          <NavLink to="/projectB/about">{t('mfeB.about')}</NavLink>
          <NavLink to="/projectB/reuse">{t('mfeB.reuse')}</NavLink>
        </nav>
      </header>
      <Alert
        showIcon
        type={workflow.mode === 'demo' ? 'info' : 'success'}
        title={t(workflow.mode === 'demo' ? 'mfeB.demoNotice' : 'mfeB.enterpriseNotice')}
      />
      {children}
    </main>
  )
}

function DataGate({ data, children }: { data: ReturnType<typeof useWorkflowData>; children: ReactNode }) {
  const { t } = useTranslation()
  if (!data.signedIn)
    return (
      <Alert
        className={styles.panel}
        type="warning"
        showIcon
        title={t('mfeB.signinRequired')}
        action={<Link to="/signin">{t('mfeB.signIn')}</Link>}
      />
    )
  if (data.loading)
    return (
      <div className={styles.panel}>
        <Spin />
      </div>
    )
  if (data.error)
    return (
      <Alert
        className={styles.panel}
        type="error"
        showIcon
        title={t('mfeB.loadFailed')}
        action={<Button onClick={data.reload}>{t('admin.retry')}</Button>}
      />
    )
  return <>{children}</>
}

function TaskList() {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const data = useWorkflowData()
  const search = useQualityStore((state) => state.search)
  const status = useQualityStore((state) => state.status)
  const setSearch = useQualityStore((state) => state.setSearch)
  const setStatus = useQualityStore((state) => state.setStatus)
  const tasks = data.tasks.filter(
    (task) =>
      (status === 'all' || task.status === status) &&
      task.title.toLocaleLowerCase().includes(search.trim().toLocaleLowerCase())
  )
  return (
    <DataGate data={data}>
      <Card
        className={styles.panel}
        title={t('mfeB.tasks')}
        extra={
          <Button type="primary" icon={<PlusOutlined />} onClick={() => navigate('/projectB/tasks/new')}>
            {t('mfeB.newTask')}
          </Button>
        }
      >
        <div className={styles.toolbar}>
          <Input
            allowClear
            className={styles.search}
            aria-label={t('mfeB.search')}
            placeholder={t('mfeB.search')}
            value={search}
            onChange={(event) => setSearch(event.target.value)}
          />
          <Select
            className={styles.filter}
            aria-label={t('mfeB.status')}
            value={status}
            onChange={setStatus}
            options={(['all', 'pending', 'passed', 'failed'] as const).map((value) => ({
              value,
              label: t(`mfeB.${value}`),
            }))}
          />
        </div>
        <List
          dataSource={tasks}
          locale={{ emptyText: <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description={t('mfeB.noTasks')} /> }}
          renderItem={(task) => (
            <List.Item
              key={task.id}
              className={styles.taskRow}
              actions={[
                <Status key="status" status={task.status} />,
                <Link key="open" to={`/projectB/tasks/${encodeURIComponent(task.id)}`}>
                  {t('mfeB.details')}
                </Link>,
              ]}
            >
              <List.Item.Meta
                title={<Link to={`/projectB/tasks/${encodeURIComponent(task.id)}`}>{task.title}</Link>}
                description={
                  data.requirements.find((item) => item.id === task.requirementId)?.title ||
                  t('mfeB.unknownRequirement')
                }
              />
            </List.Item>
          )}
        />
      </Card>
    </DataGate>
  )
}

function CreateTask() {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const [query] = useSearchParams()
  const initialId = query.get('requirementId') || undefined
  const data = useWorkflowData({ requirementId: initialId })
  const draft = useQualityStore((state) => state.draft)
  const setDraft = useQualityStore((state) => state.setDraft)
  const clearDraft = useQualityStore((state) => state.clearDraft)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(false)
  const validInitialId = initialId && data.requirements.some((item) => item.id === initialId) ? initialId : undefined
  const save = async (values: { title: string; requirementId: string }) => {
    setBusy(true)
    setError(false)
    try {
      const task = await workflow.createTestTask(values)
      clearDraft()
      navigate(`/projectB/tasks/${encodeURIComponent(task.id)}`, { replace: true })
    } catch {
      setError(true)
    } finally {
      setBusy(false)
    }
  }
  return (
    <DataGate data={data}>
      <Card className={styles.panel} title={t('mfeB.newTask')}>
        <div className={styles.formContent}>
          {error && <Alert type="error" showIcon title={t('mfeB.saveFailed')} />}
          {initialId && !validInitialId && <Alert type="warning" showIcon title={t('mfeB.unknownRequirement')} />}
          <p className={styles.formIntro}>
            <Text type="secondary">{t('mfeB.independentNote')}</Text>
          </p>
          <Form
            className={styles.form}
            layout="vertical"
            onFinish={save}
            initialValues={{ ...draft, requirementId: initialId ? validInitialId : draft.requirementId }}
            onValuesChange={(_changed, values: Partial<{ title: string; requirementId: string }>) => setDraft(values)}
          >
            <Form.Item
              name="requirementId"
              label={t('mfeB.requirement')}
              rules={[{ required: true, message: t('mfeB.chooseRequirement') }]}
            >
              <Select
                showSearch
                optionFilterProp="label"
                placeholder={t('mfeB.chooseRequirement')}
                options={data.requirements.map((item) => ({ value: item.id, label: item.title }))}
              />
            </Form.Item>
            <Form.Item name="title" label={t('mfeB.taskTitle')} rules={[{ required: true, whitespace: true }]}>
              <Input maxLength={120} />
            </Form.Item>
            <Space>
              <Button type="primary" htmlType="submit" loading={busy}>
                {t('mfeB.create')}
              </Button>
              <Link to="/projectB/tasks">{t('mfeB.cancel')}</Link>
            </Space>
          </Form>
        </div>
      </Card>
    </DataGate>
  )
}

function TaskDetail({ remote }: { remote: boolean }) {
  const { t } = useTranslation()
  const { taskId } = useParams()
  const data = useWorkflowData({ taskId })
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(false)
  const task = data.tasks.find((item) => item.id === taskId)
  const requirement = data.requirements.find((item) => item.id === task?.requirementId)
  const save = async (values: { status: 'passed' | 'failed'; notes?: string }) => {
    if (!task) return
    setBusy(true)
    setError(false)
    try {
      const result = await workflow.completeTestTask(task.id, values.status, values.notes || '')
      patchMfeSharedState(
        {
          workflowEvent: {
            version: 1,
            id: `event-${Date.now()}-${Math.random().toString(36).slice(2)}`,
            type: 'test.completed',
            from: 'projectB',
            requirementId: result.requirementId,
            testId: result.id,
            at: Date.now(),
          },
        },
        'projectB'
      )
      data.reload()
    } catch {
      setError(true)
    } finally {
      setBusy(false)
    }
  }
  return (
    <DataGate data={data}>
      {!task ? (
        <Alert className={styles.panel} type="warning" showIcon title={t('mfeB.taskMissing')} />
      ) : (
        <Card className={styles.panel} title={task.title} extra={<Status status={task.status} />}>
          <Space orientation="vertical" size={16} style={{ width: '100%' }}>
            <Text>
              {t('mfeB.requirement')}: {requirement?.title || t('mfeB.unknownRequirement')}
            </Text>
            {remote && requirement && (
              <Link to={`/projectA/requirements/${encodeURIComponent(requirement.id)}`}>
                {t('mfeB.openRequirement')}
              </Link>
            )}
            {task.notes && (
              <Text>
                {t('mfeB.notes')}: {task.notes}
              </Text>
            )}
            {error && <Alert type="error" showIcon title={t('mfeB.saveFailed')} />}
            {task.status === 'pending' && (
              <Form className={styles.form} layout="vertical" onFinish={save}>
                <Form.Item
                  name="status"
                  label={t('mfeB.result')}
                  rules={[{ required: true, message: t('mfeB.selectResult') }]}
                >
                  <Select
                    options={(['passed', 'failed'] as const).map((value) => ({ value, label: t(`mfeB.${value}`) }))}
                  />
                </Form.Item>
                <Form.Item name="notes" label={t('mfeB.notes')}>
                  <Input.TextArea maxLength={1000} rows={3} />
                </Form.Item>
                <Text type="secondary">{t('mfeB.eventHint')}</Text>
                <div className={styles.resultActions}>
                  <Button type="primary" htmlType="submit" loading={busy}>
                    {t('mfeB.saveResult')}
                  </Button>
                </div>
              </Form>
            )}
            <Link to="/projectB/tasks">{t('mfeB.back')}</Link>
          </Space>
        </Card>
      )}
    </DataGate>
  )
}

export default function QualityApp({ remote = false }: { remote?: boolean }) {
  const identity = useSessionIdentity()
  const { t } = useTranslation()
  return (
    <QualityProvider key={identity}>
      <Frame>
        <Routes>
          <Route index element={<Navigate to="tasks" replace />} />
          <Route path="tasks" element={<TaskList />} />
          <Route path="tasks/new" element={<CreateTask />} />
          <Route path="tasks/:taskId" element={<TaskDetail remote={remote} />} />
          <Route path="home" element={<ProjectBHome />} />
          <Route path="about" element={<ProjectBAbout />} />
          <Route path="reuse" element={<ProjectBReuse />} />
          <Route
            path="*"
            element={
              <Alert
                className={styles.panel}
                type="warning"
                title={<Link to="/projectB/tasks">{t('mfeB.notFound')}</Link>}
              />
            }
          />
        </Routes>
      </Frame>
    </QualityProvider>
  )
}
