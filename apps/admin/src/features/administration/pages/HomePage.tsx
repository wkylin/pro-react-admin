import { useEffect, useState, type ReactNode } from 'react'
import { Alert, Button, Empty, Skeleton, Space, Tooltip } from 'antd'
import {
  ArrowRightOutlined,
  ReloadOutlined,
  SafetyCertificateOutlined,
  TeamOutlined,
  UserAddOutlined,
} from '@ant-design/icons'
import AccessReviewDialog from './AccessReviewDialog'
import type { AccessRequest } from '../api/accessRequests'
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router-dom'
import { hasEffectivePermission } from '@pro-react-admin/auth/browser'
import type { PermissionCode } from '@pro-react-admin/auth/browser'
import { usePermission } from '@pro-react-admin/auth/browser'
import { BusinessPage } from '@pro-react-admin/business-ui'
import { useAdministration } from '../model/AdministrationProvider'
import type { AuditEntry, ManagedRole, ManagedUser } from '../model/resources'
import styles from './workspace.module.less'

type Feed<T> = { loading: boolean; data: T; error?: string }

function ResourceTotal({ resource, revision }: { resource: 'users' | 'roles'; revision: number }) {
  const { t, i18n } = useTranslation()
  const navigate = useNavigate()
  const { provider } = useAdministration()
  const [attempt, setAttempt] = useState(0)
  const [total, setTotal] = useState<Feed<number>>({ loading: true, data: 0 })
  useEffect(() => provider.subscribe?.(resource, () => setAttempt((value) => value + 1)), [provider, resource])
  useEffect(() => {
    const controller = new AbortController()
    setTotal((previous) => ({ ...previous, loading: true, error: undefined }))
    void provider.list(resource, { page: 1, pageSize: 1 }, { signal: controller.signal, showError: false }).then(
      (result) => {
        if (!controller.signal.aborted) setTotal({ loading: false, data: result.total })
      },
      (reason) => {
        if (!controller.signal.aborted)
          setTotal((previous) => ({
            ...previous,
            loading: false,
            error: reason instanceof Error ? reason.message : t('admin.loadFailed'),
          }))
      }
    )
    return () => controller.abort()
  }, [provider, resource, revision, attempt, t])
  const title = t(`adminOverview.${resource}`)
  return (
    <section className={styles.metric} aria-label={title} aria-busy={total.loading}>
      {resource === 'users' ? <TeamOutlined /> : <SafetyCertificateOutlined />}
      <div>
        <h2>{title}</h2>
        {total.loading ? (
          <Skeleton.Input active size="small" />
        ) : total.error ? (
          <Alert
            type="error"
            showIcon
            title={total.error}
            action={<Button onClick={() => setAttempt((value) => value + 1)}>{t('admin.retry')}</Button>}
          />
        ) : (
          <strong aria-live="polite">{new Intl.NumberFormat(i18n.resolvedLanguage).format(total.data)}</strong>
        )}
      </div>
      <Button
        type="link"
        icon={<ArrowRightOutlined />}
        iconPlacement="end"
        onClick={() => navigate('/administration/' + resource)}
      >
        {t(resource === 'users' ? 'adminOverview.openUsers' : 'adminOverview.openRoles')}
      </Button>
    </section>
  )
}

export default function AdministrationHome({
  overview,
  onRefresh,
}: { overview?: ReactNode; onRefresh?: () => void } = {}) {
  const { t, i18n } = useTranslation()
  const navigate = useNavigate()
  const { current } = usePermission()
  const { provider, access, accessRevision, demo } = useAdministration()
  const can = (permission: PermissionCode) => !!current && hasEffectivePermission(current, permission)
  const canReadUsers = can('user:read')
  const canReadRoles = can('role:read')
  const canReadAccess = can('access:read')
  const [selected, setSelected] = useState<AccessRequest | null>(null)
  const canReadAudit = can('audit:read')
  const canReadGovernance = canReadAccess || can('user:update') || can('role:update')
  const [revision, setRevision] = useState(0)
  const [pending, setPending] = useState<Feed<{ items: AccessRequest[]; total: number }>>({
    loading: true,
    data: { items: [], total: 0 },
  })
  const [recent, setRecent] = useState<Feed<AuditEntry[]>>({ loading: true, data: [] })
  const [governance, setGovernance] = useState<
    Feed<{ requiresApproval: boolean; independentReviewers: number } | null>
  >({
    loading: true,
    data: null,
  })
  const [stale, setStale] = useState<Feed<number>>({ loading: true, data: 0 })

  useEffect(() => {
    if (!canReadGovernance) return
    let active = true
    setGovernance({ loading: true, data: null })
    void access.governance().then(
      (data) => {
        if (active) setGovernance({ loading: false, data })
      },
      () => {
        if (active) setGovernance({ loading: false, data: null, error: t('adminOverview.governanceLoadFailed') })
      }
    )
    return () => {
      active = false
    }
  }, [access, accessRevision, canReadGovernance, revision, t])

  useEffect(() => {
    if (!canReadAccess) return
    let active = true
    setStale({ loading: true, data: 0 })
    void access.list({ page: 1, pageSize: 1, status: 'stale' }).then(
      (result) => {
        if (active) setStale({ loading: false, data: result.total })
      },
      () => {
        if (active) setStale({ loading: false, data: 0, error: t('adminOverview.staleLoadFailed') })
      }
    )
    return () => {
      active = false
    }
  }, [access, accessRevision, canReadAccess, revision, t])

  useEffect(() => provider.subscribe?.('audit', () => setRevision((value) => value + 1)), [provider])
  useEffect(() => {
    if (!canReadAccess) return
    let active = true
    setPending((previous) => ({ ...previous, loading: true, error: undefined }))
    void access.list({ page: 1, pageSize: 5, status: 'pending' }).then(
      (result) => {
        if (active) setPending({ loading: false, data: result })
      },
      (reason) => {
        if (active)
          setPending((previous) => ({
            ...previous,
            loading: false,
            error: reason instanceof Error ? reason.message : t('admin.loadFailed'),
          }))
      }
    )
    return () => {
      active = false
    }
  }, [access, accessRevision, canReadAccess, revision, t])
  useEffect(() => {
    if (!canReadAudit) return
    const controller = new AbortController()
    setRecent((previous) => ({ ...previous, loading: true, error: undefined }))
    void provider
      .list(
        'audit',
        { page: 1, pageSize: 5, sort: 'at', order: 'desc' },
        { signal: controller.signal, showError: false }
      )
      .then(
        (result) => {
          if (!controller.signal.aborted) setRecent({ loading: false, data: result.items })
        },
        (reason) => {
          if (!controller.signal.aborted)
            setRecent((previous) => ({
              ...previous,
              loading: false,
              error: reason instanceof Error ? reason.message : t('admin.loadFailed'),
            }))
        }
      )
    return () => controller.abort()
  }, [provider, canReadAudit, revision, t])

  const refresh = () => {
    onRefresh?.()
    provider.invalidate?.()
    setRevision((value) => value + 1)
  }
  const formatTime = (value: string) =>
    new Date(value).toLocaleString(i18n.resolvedLanguage, {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    })
  const hasWork = !!overview || canReadUsers || canReadRoles || canReadAccess || canReadAudit || canReadGovernance
  return (
    <BusinessPage
      title={t('admin.workspace')}
      headingId="administration-home-title"
      actions={
        hasWork && (
          <Space wrap>
            <Tooltip title={t('admin.refresh')}>
              <Button aria-label={t('admin.refresh')} icon={<ReloadOutlined />} onClick={refresh} />
            </Tooltip>
            {canReadRoles && (
              <Button onClick={() => navigate('/administration/permissions')}>{t('admin.permissionManagement')}</Button>
            )}
            {canReadUsers && can('user:create') && (
              <Button
                type="primary"
                icon={<UserAddOutlined />}
                onClick={() => navigate('/administration/users?create=1')}
              >
                {t('admin.addUser')}
              </Button>
            )}
          </Space>
        )
      }
      notice={demo && <Alert type="info" showIcon title={t('admin.demo')} description={t('admin.demoDescription')} />}
    >
      {overview}
      {(canReadGovernance || canReadAccess || canReadAudit || canReadUsers || canReadRoles) && (
        <section className={styles.governance} aria-labelledby="governance-title">
          <div className={styles.governanceHeading}>
            <div>
              <h2 id="governance-title">{t('adminOverview.governanceTitle')}</h2>
              <p>{t('adminOverview.governanceDescription')}</p>
            </div>
            <Space wrap>
              {canReadRoles && can('role:update') && (
                <Button onClick={() => navigate('/administration/roles')}>{t('adminOverview.changeAccess')}</Button>
              )}
              {canReadAccess && (
                <Button type="primary" onClick={() => navigate('/administration/access-requests?status=pending')}>
                  {t('adminOverview.reviewRequests')}
                </Button>
              )}
            </Space>
          </div>
          {canReadGovernance &&
            (governance.loading ? (
              <Skeleton.Input active size="small" />
            ) : governance.error ? (
              <Alert
                type="error"
                showIcon
                title={governance.error}
                action={<Button onClick={refresh}>{t('admin.retry')}</Button>}
              />
            ) : (
              governance.data && (
                <Alert
                  type={governance.data.requiresApproval ? 'info' : 'warning'}
                  showIcon
                  title={t(
                    governance.data.requiresApproval ? 'adminOverview.reviewersAvailable' : 'adminOverview.noReviewers'
                  )}
                  description={t(
                    governance.data.requiresApproval
                      ? 'adminOverview.reviewersDescription'
                      : 'adminOverview.noReviewersDescription',
                    { count: governance.data.independentReviewers }
                  )}
                />
              )
            ))}
          {canReadAccess && (
            <div className={styles.governanceLinks}>
              <Button onClick={() => navigate('/administration/access-requests?status=pending')}>
                {t('adminOverview.pendingRequests')}
                {!pending.loading && !pending.error && ` (${pending.data.total})`}
              </Button>
              <Button onClick={() => navigate('/administration/access-requests?status=stale')}>
                {t('adminOverview.staleRequests')}
                {!stale.loading && !stale.error && ` (${stale.data})`}
              </Button>
              {stale.error && (
                <span role="status">
                  {stale.error}{' '}
                  <Button type="link" onClick={refresh}>
                    {t('admin.retry')}
                  </Button>
                </span>
              )}
              {canReadAudit && (
                <Button onClick={() => navigate('/administration/audit')}>{t('adminOverview.openAudit')}</Button>
              )}
            </div>
          )}
        </section>
      )}
      {!hasWork && <Alert type="info" showIcon title={t('admin.noWorkspaceActions')} />}
      {(canReadUsers || canReadRoles) && (
        <div className={styles.totals}>
          {canReadUsers && <ResourceTotal resource="users" revision={revision} />}
          {canReadRoles && <ResourceTotal resource="roles" revision={revision} />}
        </div>
      )}
      <div className={canReadAccess && canReadAudit ? styles.overviewGrid : undefined}>
        {canReadAccess && (
          <section className={styles.queue} aria-labelledby="pending-title" aria-busy={pending.loading}>
            <header>
              <h2 id="pending-title">
                {t('admin.pendingWork')} {!pending.loading && !pending.error && <span>{pending.data.total}</span>}
              </h2>
              <Button type="link" onClick={() => navigate('/administration/access-requests?status=pending')}>
                {t('admin.viewAll')}
              </Button>
            </header>
            {pending.loading ? (
              <Skeleton active />
            ) : pending.error ? (
              <Alert
                type="error"
                showIcon
                title={pending.error}
                action={<Button onClick={refresh}>{t('admin.retry')}</Button>}
              />
            ) : pending.data.items.length ? (
              <ul>
                {pending.data.items.map((request) => {
                  const target =
                    request.kind === 'role'
                      ? (request.before as ManagedRole).name
                      : (request.before as ManagedUser).email
                  return (
                    <li key={request.id}>
                      <div className={styles.line}>
                        <strong>{target}</strong>
                        <time dateTime={request.createdAt}>{formatTime(request.createdAt)}</time>
                      </div>
                      <div className={styles.line}>
                        <span>
                          {t('admin.accessKind.' + request.kind)} · {request.actor}
                        </span>
                        <Button type="link" size="small" onClick={() => setSelected(request)}>
                          {t('admin.accessDetails')}
                        </Button>
                      </div>
                      <p>{request.reason}</p>
                    </li>
                  )
                })}
              </ul>
            ) : (
              <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description={t('admin.pendingEmpty')} />
            )}
            {selected && (
              <AccessReviewDialog
                selected={selected}
                onClose={() => setSelected(null)}
                onDecided={() => setRevision((value) => value + 1)}
              />
            )}
          </section>
        )}
        {canReadAudit && (
          <section className={styles.queue} aria-labelledby="audit-title" aria-busy={recent.loading}>
            <header>
              <h2 id="audit-title">{t('admin.recentChanges')}</h2>
              <Button type="link" onClick={() => navigate('/administration/audit')}>
                {t('admin.viewAll')}
              </Button>
            </header>
            {recent.loading ? (
              <Skeleton active />
            ) : recent.error ? (
              <Alert
                type="error"
                showIcon
                title={recent.error}
                action={<Button onClick={refresh}>{t('admin.retry')}</Button>}
              />
            ) : recent.data.length ? (
              <ul>
                {recent.data.map((entry) => (
                  <li key={entry.id}>
                    <div className={styles.line}>
                      <strong>{entry.actor}</strong>
                      <time dateTime={entry.at}>{formatTime(entry.at)}</time>
                    </div>
                    <div className={styles.line}>
                      <span>
                        {t('admin.' + entry.action, { defaultValue: entry.action })} ·{' '}
                        {t('adminOverview.resources.' + entry.resource, { defaultValue: entry.resource })}
                      </span>
                      <Button
                        size="small"
                        type="link"
                        onClick={() => navigate('/administration/audit?search=' + encodeURIComponent(entry.recordId))}
                      >
                        {t('adminOverview.trace')}
                      </Button>
                    </div>
                  </li>
                ))}
              </ul>
            ) : (
              <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description={t('admin.recentEmpty')} />
            )}
          </section>
        )}
      </div>
    </BusinessPage>
  )
}
