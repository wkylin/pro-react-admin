import {
  useState,
  useEffect,
  useRef,
  useMemo,
  useCallback,
  type CSSProperties,
  type Dispatch,
  type SetStateAction,
} from 'react'
import { useTranslation } from 'react-i18next'
import { Button, message, Form, Input, Steps, Card, Space } from 'antd'
import { FixTabPanel } from '@pro-react-admin/business-ui'
import styles from './index.module.less'
import mockApi from './mockApi'

type DeploymentConfig = {
  repo: string
  buildCmd: string
  distDir: string
  nginxPath: string
}

type LogType = 'log' | 'logCmd' | 'logError' | 'logInfo' | 'logSuccess' | 'logWarning'
type DeploymentStatus = 'success' | 'cancelled' | 'failed'

type DeploymentLog = {
  time: string
  message: string
  type: LogType
}

type DeploymentHistory = {
  jobId: string
  config: DeploymentConfig
  status: DeploymentStatus
  startedAt: number
  finishedAt: number
  logs: DeploymentLog[]
}

type DeploymentEvent =
  | { type: 'log'; payload: { message: string; type: LogType } }
  | { type: 'step'; payload: { step: number } }
  | { type: 'status'; payload: { status: DeploymentStatus } }

type Unsubscribe = () => void

type DeploymentApi = {
  createJob: (config: DeploymentConfig) => Promise<{ jobId: string }>
  subscribe: (jobId: string, callback: (event: DeploymentEvent) => void) => Unsubscribe
  cancelJob: (jobId: string) => Promise<{ ok: boolean }>
}

type SidebarProps = {
  config: DeploymentConfig
  setConfig: Dispatch<SetStateAction<DeploymentConfig>>
  isDeploying: boolean
  onStart: () => void
  onReset: () => void
  onCancel: () => void
  errors?: Partial<Record<keyof DeploymentConfig, string>>
  isConfigValid: boolean
}

const deploymentApi: DeploymentApi = mockApi
// 子组件：配置侧边栏
const Sidebar = ({
  config,
  setConfig,
  isDeploying,
  onStart,
  onReset,
  onCancel,
  errors = {},
  isConfigValid,
}: SidebarProps) => {
  const { t } = useTranslation()
  const [form] = Form.useForm<DeploymentConfig>()

  useEffect(() => {
    form.setFieldsValue(config)
  }, [config, form])

  return (
    <aside className={styles.sidebar}>
      <Form
        form={form}
        layout="vertical"
        initialValues={config}
        onValuesChange={(_changedValues, allValues) => setConfig({ ...config, ...allValues })}
        disabled={isDeploying}
      >
        <h2>{t('autoDeployPage.configTitle')}</h2>

        <Form.Item
          label={t('autoDeployPage.repoLabel')}
          name="repo"
          validateStatus={errors.repo ? 'error' : ''}
          help={errors.repo}
        >
          <Input placeholder="https://github.com/user/repo.git" />
        </Form.Item>

        <Form.Item
          label={t('autoDeployPage.buildCmdLabel')}
          name="buildCmd"
          validateStatus={errors.buildCmd ? 'error' : ''}
          help={errors.buildCmd}
        >
          <Input />
        </Form.Item>

        <Form.Item
          label={t('autoDeployPage.distDirLabel')}
          name="distDir"
          validateStatus={errors.distDir ? 'error' : ''}
          help={errors.distDir}
        >
          <Input />
        </Form.Item>

        <Form.Item
          label={t('autoDeployPage.nginxPathLabel')}
          name="nginxPath"
          validateStatus={errors.nginxPath ? 'error' : ''}
          help={errors.nginxPath}
        >
          <Input />
        </Form.Item>

        <div style={{ marginTop: 8 }}>
          <h2>{t('autoDeployPage.actionsTitle')}</h2>
          <div className={styles.actionsRow}>
            <Button
              type="primary"
              size="middle"
              onClick={onStart}
              disabled={isDeploying || !isConfigValid}
              style={{ minWidth: 100 }}
            >
              {isDeploying ? t('autoDeployPage.deploying') : t('autoDeployPage.start')}
            </Button>
            <Button size="middle" onClick={onReset} disabled={isDeploying}>
              {t('autoDeployPage.reset')}
            </Button>
            {isDeploying && (
              <Button size="middle" danger onClick={onCancel} disabled={!isDeploying}>
                {t('autoDeployPage.cancel')}
              </Button>
            )}
          </div>
        </div>
      </Form>
    </aside>
  )
}

// 子组件：进度条管道
const Pipeline = ({ activeStep }: { activeStep: number }) => {
  const { t } = useTranslation()
  const steps = [
    { title: t('autoDeployPage.stepPull') },
    { title: t('autoDeployPage.stepInstall') },
    { title: t('autoDeployPage.stepBuild') },
    { title: t('autoDeployPage.stepDeploy') },
  ]

  const items = steps.map((step, index) => ({
    key: String(index),
    title: step.title,
  }))

  return (
    <div className={styles.pipeline} style={{ marginBottom: 12 }}>
      <Steps items={items} current={activeStep >= 0 ? activeStep : undefined} size="small" />
    </div>
  )
}

// 子组件：终端日志
const Terminal = ({ logs }: { logs: DeploymentLog[] }) => {
  const terminalEndRef = useRef<HTMLDivElement | null>(null)

  // useEffect(() => {
  //   terminalEndRef.current?.scrollIntoView({ behavior: 'smooth' })
  // }, [logs])

  return (
    <Card size="small" className={styles.terminal} styles={{ body: { padding: 12 } }}>
      <div className={styles['terminal-header']}>
        <div className={`${styles.dot} ${styles.red}`}></div>
        <div className={`${styles.dot} ${styles.yellow}`}></div>
        <div className={`${styles.dot} ${styles.green}`}></div>
      </div>
      <div className={styles['terminal-body']}>
        <pre style={{ margin: 0, whiteSpace: 'pre-wrap', wordBreak: 'break-word', fontFamily: 'inherit' }}>
          {logs.map((log) => `[${log.time}] ${log.message}\n`)}
        </pre>
        <div ref={terminalEndRef} className={styles.cursor} />
      </div>
    </Card>
  )
}

// 主应用组件
export default function AutoDeploy() {
  const { t } = useTranslation()
  const [isDeploying, setIsDeploying] = useState(false)
  const [messageApi, contextHolder] = message.useMessage()
  const [activeStep, setActiveStep] = useState(-1)
  const [showResult, setShowResult] = useState(false)
  const [statusText, setStatusText] = useState(() => t('autoDeployPage.statusReady'))
  const [statusType, setStatusType] = useState<'idle' | 'warning' | 'success'>('idle')

  const [logs, setLogs] = useState<DeploymentLog[]>(() => {
    const base: DeploymentLog[] = [
      { time: new Date().toLocaleTimeString(), message: 'AutoDeploy CLI v1.0.0 initialized...', type: 'logInfo' },
      { time: new Date().toLocaleTimeString(), message: 'Waiting for configuration...', type: 'logInfo' },
    ]
    try {
      if (!sessionStorage.getItem('autodeploy_config_loaded')) {
        base.push({
          time: new Date().toLocaleTimeString(),
          message: 'Loaded saved configuration from localStorage',
          type: 'logInfo',
        })
        try {
          sessionStorage.setItem('autodeploy_config_loaded', '1')
        } catch {
          // Session storage may be unavailable in a private browser context.
        }
      }
    } catch {
      // Keep the default log when session storage is unavailable.
    }
    return base
  })

  const [config, setConfig] = useState<DeploymentConfig>(() => {
    const defaults: DeploymentConfig = {
      repo: 'https://github.com/wkylin/pro-react-admin.git',
      buildCmd: 'npm run build',
      distDir: 'dist',
      nginxPath: '/var/www/html/pro-react-admin',
    }
    try {
      const saved = localStorage.getItem('autodeploy_config')
      if (saved) {
        const parsed: unknown = JSON.parse(saved)
        if (parsed && typeof parsed === 'object') {
          const stored = parsed as Partial<DeploymentConfig>
          return {
            repo: typeof stored.repo === 'string' ? stored.repo : defaults.repo,
            buildCmd: typeof stored.buildCmd === 'string' ? stored.buildCmd : defaults.buildCmd,
            distDir: typeof stored.distDir === 'string' ? stored.distDir : defaults.distDir,
            nginxPath: typeof stored.nginxPath === 'string' ? stored.nginxPath : defaults.nginxPath,
          }
        }
      }
    } catch {
      // Invalid or unavailable local storage falls back to the defaults.
    }
    return defaults
  })
  const [currentJobId, setCurrentJobId] = useState<string | null>(null)
  const jobUnsubRef = useRef<Unsubscribe | null>(null)
  const runLogsRef = useRef<DeploymentLog[]>([])
  const runStartRef = useRef<number | null>(null)
  const [history, setHistory] = useState<DeploymentHistory[]>([])

  const addLog = (logMessage: string, type: LogType = 'logInfo') => {
    setLogs((prev) => [
      ...prev,
      {
        time: new Date().toLocaleTimeString(),
        message: logMessage,
        type,
      },
    ])
  }

  const validateConfig = useCallback(
    (deploymentConfig: DeploymentConfig): Partial<Record<keyof DeploymentConfig, string>> => {
      const errs: Partial<Record<keyof DeploymentConfig, string>> = {}
      if (!deploymentConfig.repo || deploymentConfig.repo.trim() === '') errs.repo = t('autoDeployPage.repoRequired')
      else if (!/^(git@|https?:\/\/)/.test(deploymentConfig.repo)) errs.repo = t('autoDeployPage.repoInvalid')
      if (!deploymentConfig.buildCmd || deploymentConfig.buildCmd.trim() === '')
        errs.buildCmd = t('autoDeployPage.buildCmdRequired')
      if (!deploymentConfig.distDir || deploymentConfig.distDir.trim() === '')
        errs.distDir = t('autoDeployPage.distDirRequired')
      if (!deploymentConfig.nginxPath || deploymentConfig.nginxPath.trim() === '')
        errs.nginxPath = t('autoDeployPage.nginxPathRequired')
      return errs
    },
    [t]
  )

  const errors = useMemo(() => validateConfig(config), [config, validateConfig])
  const isConfigValid = useMemo(() => Object.keys(errors).length === 0, [errors])

  useEffect(() => {
    try {
      localStorage.setItem('autodeploy_config', JSON.stringify(config))
    } catch {
      // The current form remains usable without local storage.
    }
  }, [config])

  useEffect(() => {
    try {
      localStorage.setItem('autodeploy_history', JSON.stringify(history))
    } catch {
      // Deployment history remains available for this session.
    }
  }, [history])

  const startDeployment = async () => {
    if (isDeploying) return

    const validation = validateConfig(config)
    if (Object.keys(validation).length > 0) {
      Object.values(validation).forEach((msg) => addLog(msg, 'logError'))
      messageApi.error(t('autoDeployPage.fixErrors'))
      return
    }

    try {
      setIsDeploying(true)
      setShowResult(false)
      setStatusText(t('autoDeployPage.statusDeploying'))
      setStatusType('warning')
      setLogs([])

      const res = await deploymentApi.createJob(config)
      const jobId = res.jobId
      setCurrentJobId(jobId)

      runStartRef.current = Date.now()
      runLogsRef.current = []

      if (jobUnsubRef.current) jobUnsubRef.current()

      jobUnsubRef.current = deploymentApi.subscribe(jobId, (evt) => {
        if (evt.type === 'log') {
          addLog(evt.payload.message, evt.payload.type)
          runLogsRef.current.push({
            time: new Date().toLocaleTimeString(),
            message: evt.payload.message,
            type: evt.payload.type,
          })
        }
        if (evt.type === 'step') {
          setActiveStep(evt.payload.step)
        }
        if (evt.type === 'status') {
          const st = evt.payload.status
          setIsDeploying(false)
          setCurrentJobId(null)
          setActiveStep(-1)

          if (st === 'success') {
            setStatusText(t('autoDeployPage.statusSuccess'))
            setStatusType('success')
            setShowResult(true)
            messageApi.success(t('autoDeployPage.statusSuccess'))
          } else {
            setStatusText(st === 'cancelled' ? t('autoDeployPage.statusCancelled') : t('autoDeployPage.statusFailed'))
            setStatusType('idle')
          }

          const finishedAt = Date.now()
          const entry = {
            jobId,
            config: { ...config },
            status: st,
            startedAt: runStartRef.current || finishedAt,
            finishedAt,
            logs: runLogsRef.current.slice(),
          }
          setHistory((prev) => [entry, ...prev])

          runLogsRef.current = []
          runStartRef.current = null

          if (jobUnsubRef.current) {
            jobUnsubRef.current()
            jobUnsubRef.current = null
          }
        }
      })
    } catch (error: unknown) {
      console.error(error)
      setIsDeploying(false)
      addLog(`Error: ${error instanceof Error ? error.message : String(error)}`, 'logError')
      messageApi.error(t('autoDeployPage.startFailed'))
    }
  }

  const cancelDeployment = async () => {
    if (!currentJobId) return
    await deploymentApi.cancelJob(currentJobId)
    addLog('User requested cancellation...', 'logWarning')
    if (jobUnsubRef.current) {
      jobUnsubRef.current()
      jobUnsubRef.current = null
    }
    setIsDeploying(false)
    setStatusText(t('autoDeployPage.statusCancelled'))
    setStatusType('idle')
    setHistory((prev) =>
      prev.map((h) => (h.jobId === currentJobId ? { ...h, status: 'cancelled', finishedAt: Date.now() } : h))
    )
    setCurrentJobId(null)
  }

  const viewHistoryLogs = (jobId: string) => {
    const h = history.find((x) => x.jobId === jobId)
    if (!h) return
    setLogs(h.logs || [])
    setStatusText(t('autoDeployPage.statusViewHistory', { jobId }))
    setStatusType('idle')
    setShowResult(false)
    setActiveStep(-1)
  }

  const retryDeployment = async (oldJobId: string) => {
    if (isDeploying) {
      messageApi.warning(t('autoDeployPage.retryInProgress'))
      return
    }
    const h = history.find((x) => x.jobId === oldJobId)
    if (!h) {
      messageApi.error(t('autoDeployPage.retryMissing'))
      return
    }

    try {
      setIsDeploying(true)
      setShowResult(false)
      setStatusText(t('autoDeployPage.statusRedeploying'))
      setStatusType('warning')
      setLogs([])

      const res = await deploymentApi.createJob(h.config)
      const jobId = res.jobId
      setCurrentJobId(jobId)
      runStartRef.current = Date.now()
      runLogsRef.current = []

      if (jobUnsubRef.current) jobUnsubRef.current()

      jobUnsubRef.current = deploymentApi.subscribe(jobId, (evt) => {
        if (evt.type === 'log') {
          addLog(evt.payload.message, evt.payload.type)
          runLogsRef.current.push({
            time: new Date().toLocaleTimeString(),
            message: evt.payload.message,
            type: evt.payload.type,
          })
        }
        if (evt.type === 'step') setActiveStep(evt.payload.step)
        if (evt.type === 'status') {
          const st = evt.payload.status
          setIsDeploying(false)
          setCurrentJobId(null)
          setActiveStep(-1)
          if (st === 'success') {
            setStatusText(t('autoDeployPage.statusSuccess'))
            setStatusType('success')
            setShowResult(true)
            messageApi.success(t('autoDeployPage.statusSuccess'))
          } else {
            setStatusText(st === 'cancelled' ? t('autoDeployPage.statusCancelled') : t('autoDeployPage.statusFailed'))
            setStatusType('idle')
          }

          const finishedAt = Date.now()
          const entry = {
            jobId,
            config: { ...h.config },
            status: st,
            startedAt: runStartRef.current || finishedAt,
            finishedAt,
            logs: runLogsRef.current.slice(),
          }
          setHistory((prev) => [entry, ...prev])

          runLogsRef.current = []
          runStartRef.current = null

          if (jobUnsubRef.current) {
            jobUnsubRef.current()
            jobUnsubRef.current = null
          }
        }
      })
    } catch {
      console.error(new Error('retry failed'))
      setIsDeploying(false)
      messageApi.error(t('autoDeployPage.retryFailed'))
    }
  }

  const resetDeployment = () => {
    if (isDeploying) return
    setActiveStep(-1)
    setShowResult(false)
    setLogs([{ time: new Date().toLocaleTimeString(), message: 'Ready to start new deployment.', type: 'logInfo' }])
    setStatusText(t('autoDeployPage.statusReady'))
    setStatusType('idle')
  }

  const openProject = () => {
    messageApi.info(t('autoDeployPage.opening'))
    setTimeout(() => {
      const win = window.open('', '_blank')
      if (win) {
        const isDark = document.documentElement.dataset.theme === 'dark'
        const pageBackground = isDark ? '#0f172a' : '#f0f9ff'
        const pageColor = isDark ? '#7dd3fc' : '#0284c7'
        const spinnerBorder = isDark ? '#334155' : '#bae6fd'
        const spinnerAccent = isDark ? '#0ea5e9' : '#0284c7'
        win.document.write(`
          <style>body{font-family:sans-serif;display:flex;justify-content:center;align-items:center;height:100vh;margin:0;background:${pageBackground};color:${pageColor};flex-direction:column}h1{font-size:2rem;margin-bottom:10px}.spinner{width:40px;height:40px;border:4px solid ${spinnerBorder};border-top:4px solid ${spinnerAccent};border-radius:50%;animation:spin 1s linear infinite}@keyframes spin{0%{transform:rotate(0deg)}100%{transform:rotate(360deg)}}</style>
          <div class="spinner"></div><h1>${t('autoDeployPage.appLoaded')}</h1><p>${t('autoDeployPage.servedAt', { path: config.nginxPath })}</p>
        `)
        win.document.close()
      }
    }, 1000)
  }

  const getStatusStyle = (): CSSProperties => {
    switch (statusType) {
      case 'warning':
        return { color: '#f59e0b', background: 'rgba(245, 158, 11, 0.1)', borderColor: 'rgba(245, 158, 11, 0.2)' }
      case 'success':
        return { color: '#10b981', background: 'rgba(16, 185, 129, 0.1)', borderColor: 'rgba(16, 185, 129, 0.2)' }
      default:
        return { borderColor: 'var(--wui-border)' }
    }
  }

  return (
    <FixTabPanel fill={true}>
      <div className={styles.app}>
        {contextHolder}
        <header className={styles.header}>
          <div className={styles.brand}>
            <div className={styles['brand-icon']}>D</div>
            <h1>{t('autoDeployPage.title')}</h1>
          </div>
          <div className={styles.statusBadge} style={getStatusStyle()}>
            {statusText}
          </div>
        </header>

        <section className={styles.main} aria-label={t('autoDeployPage.sectionLabel')}>
          <Sidebar
            config={config}
            setConfig={setConfig}
            isDeploying={isDeploying}
            onStart={startDeployment}
            onReset={resetDeployment}
            onCancel={cancelDeployment}
            errors={errors}
            isConfigValid={isConfigValid}
          />

          <div className={styles.deploymentArea}>
            <Pipeline activeStep={activeStep} />

            {showResult && (
              <div className={`${styles.resultCard}`}>
                <div className={styles.resultIcon}>🎉</div>
                <h3>{t('autoDeployPage.successTitle')}</h3>
                <p>{t('autoDeployPage.successDescription')}</p>
                <Button type="primary" onClick={openProject}>
                  {t('autoDeployPage.openProject')}
                </Button>
              </div>
            )}

            <div className={styles.splitArea}>
              <div className={styles.leftPane}>
                <Terminal logs={logs} />
              </div>
              <aside className={styles.historyPanel} aria-label={t('autoDeployPage.historyLabel')}>
                <h3>{t('autoDeployPage.historyTitle')}</h3>
                {history.length === 0 ? (
                  <div className={styles.hint}>{t('autoDeployPage.historyEmpty')}</div>
                ) : (
                  <div>
                    {history.map((h) => (
                      <Card
                        size="small"
                        key={h.jobId}
                        className={styles.historyCard}
                        title={<div className={styles.historyTitle}>{h.jobId}</div>}
                        extra={
                          <Space>
                            <Button size="small" onClick={() => viewHistoryLogs(h.jobId)}>
                              {t('autoDeployPage.viewLogs')}
                            </Button>
                            <Button size="small" onClick={() => retryDeployment(h.jobId)}>
                              {t('autoDeployPage.retry')}
                            </Button>
                          </Space>
                        }
                        style={{ marginBottom: 10 }}
                      >
                        <div className={styles.historyRow}>
                          <div className={styles.historyTime}>{new Date(h.startedAt).toLocaleString()}</div>
                          <div className={styles.historyNote}>
                            {t('autoDeployPage.historyStatus', {
                              status: t(`autoDeployPage.statusValues.${h.status}`),
                            })}
                          </div>
                        </div>
                      </Card>
                    ))}
                  </div>
                )}
              </aside>
            </div>
          </div>
        </section>
      </div>
    </FixTabPanel>
  )
}
