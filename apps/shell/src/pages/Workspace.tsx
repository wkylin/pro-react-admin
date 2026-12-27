import { useState } from 'react'
import { Alert, Button, Card, Space, Tag, Typography } from 'antd'
import {
  ApiOutlined,
  ApartmentOutlined,
  ArrowRightOutlined,
  DeploymentUnitOutlined,
  ReloadOutlined,
} from '@ant-design/icons'
import { Link, useNavigate } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { getEnv, getEnvBool } from '@platform/config/env'
import registry from '../../../../config/project-registry.json'
import { useShellStore } from '../model/ShellState'
import styles from './workspace.module.less'

const { Title, Paragraph, Text } = Typography
const keys = ['projectA', 'projectB'] as const
function entryFor(name: (typeof keys)[number]) {
  const remote = registry.remotes.find((item) => item.name === name)!
  return getEnv(remote.envKey) || (getEnv('NODE_ENV') === 'development' ? remote.devUrl : remote.prodPath)
}

function Frame({ children }: { children: React.ReactNode }) {
  return <div className={styles.page}>{children}</div>
}

function AppCard({ name }: { name: (typeof keys)[number] }) {
  const { t, i18n } = useTranslation()
  const navigate = useNavigate()
  const probe = useShellStore((state) => state.probes[name])
  const mounted = useShellStore((state) => state.mounted[name])
  const setProbe = useShellStore((state) => state.setProbe)
  const remote = registry.remotes.find((item) => item.name === name)!
  const entry = entryFor(name)
  const inspect = async () => {
    setProbe(name, { status: 'checking' })
    try {
      const url = new URL('remote-manifest.json', new URL(entry, window.location.href))
      const response = await fetch(url, { cache: 'no-store', credentials: 'omit', signal: AbortSignal.timeout(6000) })
      if (!response.ok) throw new Error('unavailable')
      const data: unknown = await response.json()
      if (!data || typeof data !== 'object' || !('name' in data) || data.name !== name)
        throw new Error('invalid_manifest')
      setProbe(name, { status: 'available', checkedAt: Date.now() })
    } catch {
      setProbe(name, { status: 'unavailable', checkedAt: Date.now() })
    }
  }
  return (
    <Card className={styles.appCard}>
      <div className={styles.cardHeader}>
        <span className={styles.cardIcon}>{name === 'projectA' ? <ApartmentOutlined /> : <ApiOutlined />}</span>
        <Tag>{t('mfeShell.registered')}</Tag>
      </div>
      <Title level={4}>{name === 'projectA' ? t('mfeShell.projectA') : t('mfeShell.projectB')}</Title>
      <Paragraph type="secondary">
        {name === 'projectA' ? t('mfeShell.projectADescription') : t('mfeShell.projectBDescription')}
      </Paragraph>
      <dl className={styles.details}>
        <div>
          <dt>{t('mfeShell.route')}</dt>
          <dd>
            <Text code>{remote.routePath}/*</Text>
          </dd>
        </div>
        <div>
          <dt>{t('mfeShell.entry')}</dt>
          <dd>
            <Text className={styles.entry}>{entry}</Text>
          </dd>
        </div>
        <div>
          <dt>{t('mfeShell.inspect')}</dt>
          <dd>
            <Tag
              color={probe.status === 'available' ? 'success' : probe.status === 'unavailable' ? 'error' : 'default'}
            >
              {t(`mfeShell.${probe.status}`)}
            </Tag>
            {probe.checkedAt && (
              <Text type="secondary">{new Date(probe.checkedAt).toLocaleTimeString(i18n.language)}</Text>
            )}
          </dd>
        </div>
        <div>
          <dt>{t('mfeShell.mountStatus')}</dt>
          <dd>{t(mounted ? 'mfeShell.mounted' : 'mfeShell.notMounted')}</dd>
        </div>
      </dl>
      <Space wrap className={styles.appActions}>
        <Button type="primary" icon={<ArrowRightOutlined />} onClick={() => navigate(remote.routePath)}>
          {t('mfeShell.openApp')}
        </Button>
        <Button icon={<ReloadOutlined />} loading={probe.status === 'checking'} onClick={() => void inspect()}>
          {t('mfeShell.inspect')}
        </Button>
      </Space>
    </Card>
  )
}

export function Portal() {
  const { t } = useTranslation()
  return (
    <Frame>
      <section className={styles.hero}>
        <div>
          <Text className={styles.eyebrow}>{t('mfeShell.eyebrow')}</Text>
          <Title level={2}>{t('mfeShell.title')}</Title>
          <Paragraph>{t('mfeShell.intro')}</Paragraph>
          <Space wrap>
            <Tag color="processing">
              {getEnvBool('REACT_APP_USE_MOCK', false) ? t('mfeShell.demoMode') : t('mfeShell.enterpriseMode')}
            </Tag>
            <Link to="/architecture">
              {t('mfeShell.architecture')} <ArrowRightOutlined />
            </Link>
          </Space>
        </div>
        <div className={styles.heroMark} aria-hidden="true">
          <DeploymentUnitOutlined />
        </div>
      </section>
      <div className={styles.sectionHeading}>
        <div>
          <Title level={3}>{t('mfeShell.apps')}</Title>
          <Paragraph type="secondary">{t('mfeShell.appsDescription')}</Paragraph>
        </div>
      </div>
      <div className={styles.grid}>
        {keys.map((name) => (
          <AppCard key={name} name={name} />
        ))}
      </div>
      <Alert type="info" showIcon title={t('mfeShell.statusReachableOnly')} />
    </Frame>
  )
}

export function Architecture() {
  const { t } = useTranslation()
  return (
    <Frame>
      <div className={styles.pageTitle}>
        <Text className={styles.eyebrow}>{t('mfeShell.hostRemoteLabel')}</Text>
        <Title level={2}>{t('mfeShell.architecture')}</Title>
        <Paragraph type="secondary">{t('mfeShell.flowBody')}</Paragraph>
      </div>
      <div className={styles.diagram} aria-label={t('mfeShell.flowTitle')}>
        <div>
          <strong>{t('mfeShell.hostLabel')}</strong>
          <span>{t('mfeShell.hostDetails')}</span>
        </div>
        <b>→</b>
        <div>
          <strong>{t('mfeShell.manifestLabel')}</strong>
          <span>{t('mfeShell.protocol')}</span>
        </div>
        <b>→</b>
        <div>
          <strong>{t('mfeShell.remotesLabel')}</strong>
          <span>{t('mfeShell.remoteDetails')}</span>
        </div>
      </div>
      <div className={styles.infoGrid}>
        {(['deployment', 'boundary', 'state', 'source'] as const).map((key) => (
          <Card key={key}>
            <Title level={4}>{t(`mfeShell.${key}Title`)}</Title>
            <Paragraph type="secondary">{t(`mfeShell.${key}Body`)}</Paragraph>
          </Card>
        ))}
      </div>
    </Frame>
  )
}

export function Communications() {
  const { t, i18n } = useTranslation()
  const events = useShellStore((state) => state.events)
  const pathname = useShellStore((state) => state.pathname)
  const clear = useShellStore((state) => state.clearEvents)
  const [expanded, setExpanded] = useState(false)
  return (
    <Frame>
      <div className={styles.pageTitle}>
        <Text className={styles.eyebrow}>{t('mfeShell.eventRouteLabel')}</Text>
        <Title level={2}>{t('mfeShell.communications')}</Title>
        <Paragraph type="secondary">{t('mfeShell.eventDescription')}</Paragraph>
      </div>
      <Card title={t('mfeShell.latestRoute')}>
        <Text code>{pathname}</Text>
      </Card>
      <Card
        title={t('mfeShell.eventTitle')}
        extra={
          <Space>
            <Button size="small" onClick={() => setExpanded(!expanded)}>
              {t(expanded ? 'mfeShell.collapse' : 'mfeShell.showDetails')}
            </Button>
            <Button size="small" onClick={clear} disabled={!events.length}>
              {t('mfeShell.clearEvents')}
            </Button>
          </Space>
        }
      >
        {!events.length ? (
          <Text type="secondary">{t('mfeShell.noEvents')}</Text>
        ) : (
          <div className={styles.eventList}>
            {events.map((event) => (
              <div className={styles.event} key={event.id}>
                <div>
                  <Tag color={event.from === 'projectA' ? 'blue' : 'purple'}>{event.from}</Tag>
                  <strong>
                    {t(event.type === 'requirement.submitted' ? 'mfeShell.eventSubmitted' : 'mfeShell.eventCompleted')}
                  </strong>
                </div>
                <Text type="secondary">{new Date(event.at).toLocaleString(i18n.language)}</Text>
                {expanded && (
                  <Text code>
                    {event.requirementId}
                    {event.testId ? ` / ${event.testId}` : ''}
                  </Text>
                )}
              </div>
            ))}
          </div>
        )}
      </Card>
    </Frame>
  )
}
