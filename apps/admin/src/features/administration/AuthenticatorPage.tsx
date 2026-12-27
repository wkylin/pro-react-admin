import { useCallback, useEffect, useState } from 'react'
import QRCode from 'qrcode'
import { Alert, Button, Input, Spin, Tag, Typography } from 'antd'
import { useTranslation } from 'react-i18next'
import { BusinessPage } from '@pro-react-admin/business-ui'
import {
  beginOidcBind,
  beginTotp,
  changeOwnPassword,
  confirmTotp,
  disableTotp,
  getOidcStatus,
  getTotpStatus,
  listEnterpriseSessions,
  listOidcBindings,
  revokeEnterpriseSession,
  rotateTotpRecoveryCodes,
  unbindOidc,
  type EnterpriseActiveSession,
  type OidcBinding,
  type TotpSetup,
  type TotpStatus,
} from '@pro-react-admin/auth/browser'
import styles from './AuthenticatorPage.module.less'

const errorKeys: Record<string, string> = {
  invalid_credentials: 'authenticator.errors.password',
  invalid_second_factor: 'authenticator.errors.code',
  totp_rate_limited: 'authenticator.errors.rateLimited',
  totp_setup_expired: 'authenticator.errors.expired',
  totp_setup_required: 'authenticator.errors.setupRequired',
  totp_already_enabled: 'authenticator.errors.alreadyEnabled',
  totp_unavailable: 'authenticator.unavailable',
}

export default function AuthenticatorPage() {
  const { t } = useTranslation()
  const [status, setStatus] = useState<TotpStatus>()
  const [setup, setSetup] = useState<TotpSetup>()
  const [qr, setQr] = useState<string>()
  const [recoveryCodes, setRecoveryCodes] = useState<string[]>([])
  const [password, setPassword] = useState('')
  const [code, setCode] = useState('')
  const [oidcPassword, setOidcPassword] = useState('')
  const [oidcCode, setOidcCode] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string>()
  const [message, setMessage] = useState<string>()
  const [sessions, setSessions] = useState<EnterpriseActiveSession[]>()
  const [sessionsError, setSessionsError] = useState<string>()
  const [oidcEnabled, setOidcEnabled] = useState(false)
  const [oidcBindings, setOidcBindings] = useState<OidcBinding[]>()
  const [currentPassword, setCurrentPassword] = useState('')
  const [nextPassword, setNextPassword] = useState('')

  const loadSessions = useCallback(async () => {
    try {
      setSessions(await listEnterpriseSessions())
      setSessionsError(undefined)
    } catch {
      setSessionsError(t('authenticator.sessionsFailed'))
    }
  }, [t])

  useEffect(() => {
    let active = true
    void loadSessions()
    void getOidcStatus().then(async (status) => {
      if (!active) return
      setOidcEnabled(status.enabled)
      if (!status.enabled) return
      try {
        setOidcBindings(await listOidcBindings())
      } catch {
        setOidcBindings([])
      }
    })
    if (new URLSearchParams(window.location.hash.split('?')[1] || '').get('oidc') === 'bound') {
      setMessage(t('authenticator.oidcBoundMessage'))
    }
    void getTotpStatus().then(
      (value) => {
        if (active) setStatus(value)
      },
      (reason) => {
        if (active)
          setError(
            reason instanceof Error ? t(errorKeys[reason.message] ?? 'authenticator.failed') : t('authenticator.failed')
          )
      }
    )
    return () => {
      active = false
    }
  }, [loadSessions, t])

  const run = async (work: () => Promise<void>) => {
    setBusy(true)
    setError(undefined)
    setMessage(undefined)
    try {
      await work()
    } catch (reason) {
      setError(
        reason instanceof Error ? t(errorKeys[reason.message] ?? 'authenticator.failed') : t('authenticator.failed')
      )
    } finally {
      setBusy(false)
    }
  }
  const start = () =>
    run(async () => {
      const value = await beginTotp(password)
      setSetup(value)
      setRecoveryCodes([])
      setCode('')
      setQr(await QRCode.toDataURL(value.uri, { width: 240, margin: 2 }))
      setMessage(t('authenticator.setupReady'))
    })
  const confirm = () =>
    run(async () => {
      const codes = await confirmTotp(code.trim())
      setRecoveryCodes(codes)
      setStatus(await getTotpStatus())
      setSetup(undefined)
      setQr(undefined)
      setPassword('')
      setCode('')
      setMessage(t('authenticator.enabledMessage'))
    })
  const factor = (value: string) =>
    /^\d{6}$/.test(value.trim()) ? { totpCode: value.trim() } : { recoveryCode: value.trim() }
  const rotate = () =>
    run(async () => {
      const codes = await rotateTotpRecoveryCodes({ password, ...factor(code) })
      setRecoveryCodes(codes)
      setStatus(await getTotpStatus())
      setPassword('')
      setCode('')
      setMessage(t('authenticator.rotatedMessage'))
    })
  const disable = () =>
    run(async () => {
      await disableTotp({ password, ...factor(code) })
      setStatus(await getTotpStatus())
      setRecoveryCodes([])
      setPassword('')
      setCode('')
      setMessage(t('authenticator.disabledMessage'))
    })

  const oidcValue = !oidcEnabled
    ? t('authenticator.overviewOidcOff')
    : oidcBindings?.length
      ? t('authenticator.oidcBound')
      : t('authenticator.oidcUnbound')

  return (
    <BusinessPage
      title={t('authenticator.title')}
      description={t('authenticator.description')}
      headingId="account-security-title"
    >
      {error && <Alert type="error" title={error} showIcon />}
      {message && <Alert type="success" title={message} showIcon />}
      <section className={styles.overview} aria-label={t('authenticator.overview')}>
        <div className={styles.overviewItem}>
          <span className={styles.overviewLabel}>{t('authenticator.overviewTotp')}</span>
          <div className={styles.overviewValue}>
            {!status && !error ? (
              <Spin size="small" aria-label={t('authenticator.loading')} />
            ) : (
              <Tag color={status?.enabled ? 'success' : 'default'}>
                {t(status?.enabled ? 'authenticator.on' : 'authenticator.off')}
              </Tag>
            )}
          </div>
        </div>
        <div className={styles.overviewItem}>
          <span className={styles.overviewLabel}>{t('authenticator.overviewOidc')}</span>
          <div className={styles.overviewValue}>{oidcValue}</div>
        </div>
        <div className={styles.overviewItem}>
          <span className={styles.overviewLabel}>{t('authenticator.overviewSessions')}</span>
          <div className={styles.overviewValue}>
            {sessions ? t('authenticator.overviewSessionsCount', { count: sessions.length }) : '—'}
          </div>
        </div>
      </section>
      <div className={styles.layout}>
        <div className={styles.column}>
          <section className={styles.panel} aria-labelledby="account-security-totp">
            <div className={styles.panelHead}>
              <h2 id="account-security-totp" className={styles.panelTitle}>
                {t('authenticator.status')}
              </h2>
              {status && (
                <Tag color={status.enabled ? 'success' : 'default'}>
                  {t(status.enabled ? 'authenticator.on' : 'authenticator.off')}
                </Tag>
              )}
            </div>
            {!status && !error && <Spin aria-label={t('authenticator.loading')} />}
            {status &&
              (!status.available ? (
                <Alert type="warning" showIcon title={t('authenticator.unavailable')} />
              ) : status.enabled ? (
                <>
                  <p className={styles.help}>{t('authenticator.protected')}</p>
                  <p className={styles.help}>
                    {t('authenticator.remaining', { count: status.recoveryCodesRemaining })}
                  </p>
                  <div className={styles.fields}>
                    <label className={styles.field}>
                      <span className={styles.fieldLabel}>{t('identity.password')}</span>
                      <Input.Password
                        aria-label={t('identity.password')}
                        placeholder={t('identity.password')}
                        value={password}
                        onChange={(event) => setPassword(event.target.value)}
                        disabled={busy}
                      />
                    </label>
                    <label className={styles.field}>
                      <span className={styles.fieldLabel}>{t('authenticator.currentFactor')}</span>
                      <Input
                        aria-label={t('authenticator.currentFactor')}
                        placeholder={t('authenticator.currentFactor')}
                        value={code}
                        onChange={(event) => setCode(event.target.value)}
                        disabled={busy}
                      />
                    </label>
                    <div className={styles.actions}>
                      <Button loading={busy} disabled={!password || !code.trim()} onClick={rotate}>
                        {t('authenticator.rotate')}
                      </Button>
                      <Button danger loading={busy} disabled={!password || !code.trim()} onClick={disable}>
                        {t('authenticator.disable')}
                      </Button>
                    </div>
                  </div>
                </>
              ) : (
                <>
                  <p className={styles.help}>{t('authenticator.startHelp')}</p>
                  <div className={styles.fields}>
                    <label className={styles.field}>
                      <span className={styles.fieldLabel}>{t('identity.password')}</span>
                      <Input.Password
                        aria-label={t('identity.password')}
                        placeholder={t('identity.password')}
                        value={password}
                        onChange={(event) => setPassword(event.target.value)}
                        disabled={busy}
                      />
                    </label>
                    <div className={styles.actions}>
                      <Button type="primary" loading={busy} disabled={!password} onClick={start}>
                        {t(setup ? 'authenticator.restart' : 'authenticator.start')}
                      </Button>
                    </div>
                  </div>
                </>
              ))}
          </section>
          {setup && !status?.enabled && (
            <section className={styles.panel} aria-labelledby="account-security-scan">
              <div className={styles.panelHead}>
                <h2 id="account-security-scan" className={styles.panelTitle}>
                  {t('authenticator.scanTitle')}
                </h2>
              </div>
              <p className={styles.help}>{t('authenticator.scanHelp')}</p>
              <div className={styles.setup}>
                {qr && <img className={styles.qr} src={qr} width={200} height={200} alt={t('authenticator.qrAlt')} />}
                <div className={styles.fields}>
                  <p className={styles.secret}>
                    {t('authenticator.manualSecret')}:{' '}
                    <Typography.Text code copyable>
                      {setup.secret}
                    </Typography.Text>
                  </p>
                  <p className={styles.help}>{t('authenticator.expires')}</p>
                  <label className={styles.field}>
                    <span className={styles.fieldLabel}>{t('identity.totpCode')}</span>
                    <Input
                      aria-label={t('identity.totpCode')}
                      placeholder={t('identity.totpCode')}
                      inputMode="numeric"
                      maxLength={6}
                      value={code}
                      onChange={(event) => setCode(event.target.value)}
                      disabled={busy}
                    />
                  </label>
                  <div className={styles.actions}>
                    <Button type="primary" loading={busy} disabled={!/^\d{6}$/.test(code)} onClick={confirm}>
                      {t('authenticator.confirm')}
                    </Button>
                  </div>
                </div>
              </div>
            </section>
          )}
          {!!recoveryCodes.length && (
            <section className={styles.panel} aria-labelledby="account-security-recovery">
              <div className={styles.panelHead}>
                <h2 id="account-security-recovery" className={styles.panelTitle}>
                  {t('authenticator.recoveryTitle')}
                </h2>
              </div>
              <Alert type="warning" showIcon title={t('authenticator.recoveryOnce')} style={{ marginBottom: 12 }} />
              <Typography.Paragraph copyable={{ text: recoveryCodes.join('\n') }} style={{ marginBottom: 0 }}>
                <pre className={styles.recovery}>{recoveryCodes.join('\n')}</pre>
              </Typography.Paragraph>
            </section>
          )}
          <section className={styles.panel} aria-labelledby="account-security-oidc">
            <div className={styles.panelHead}>
              <h2 id="account-security-oidc" className={styles.panelTitle}>
                {t('authenticator.oidcTitle')}
              </h2>
            </div>
            <p className={styles.help}>{t('authenticator.oidcHelp')}</p>
            {!oidcEnabled ? (
              <Alert type="info" showIcon title={t('authenticator.oidcDisabled')} />
            ) : (
              <>
                <p className={styles.help}>
                  {oidcBindings?.length ? t('authenticator.oidcBound') : t('authenticator.oidcUnbound')}
                </p>
                {oidcBindings?.map((binding) => (
                  <p key={`${binding.issuer}:${binding.subject}`} className={styles.help}>
                    {binding.issuer} · {binding.subject}
                  </p>
                ))}
                <div className={styles.fields}>
                  <label className={styles.field}>
                    <span className={styles.fieldLabel}>{t('identity.password')}</span>
                    <Input.Password
                      aria-label={t('identity.password')}
                      placeholder={t('identity.password')}
                      value={oidcPassword}
                      onChange={(event) => setOidcPassword(event.target.value)}
                      disabled={busy}
                    />
                  </label>
                  {status?.enabled && (
                    <label className={styles.field}>
                      <span className={styles.fieldLabel}>{t('authenticator.currentFactor')}</span>
                      <Input
                        aria-label={t('authenticator.currentFactor')}
                        placeholder={t('authenticator.currentFactor')}
                        value={oidcCode}
                        onChange={(event) => setOidcCode(event.target.value)}
                        disabled={busy}
                      />
                    </label>
                  )}
                  <div className={styles.actions}>
                    <Button
                      type="primary"
                      loading={busy}
                      disabled={!oidcPassword || Boolean(oidcBindings?.length) || (status?.enabled && !oidcCode.trim())}
                      onClick={() =>
                        run(async () => {
                          window.location.assign(
                            await beginOidcBind({
                              password: oidcPassword,
                              ...(status?.enabled ? factor(oidcCode) : {}),
                            })
                          )
                        })
                      }
                    >
                      {t('authenticator.oidcBind')}
                    </Button>
                    <Button
                      danger
                      loading={busy}
                      disabled={!oidcPassword || !oidcBindings?.length || (status?.enabled && !oidcCode.trim())}
                      onClick={() =>
                        run(async () => {
                          await unbindOidc({
                            password: oidcPassword,
                            ...(status?.enabled ? factor(oidcCode) : {}),
                          })
                          setOidcBindings(await listOidcBindings())
                          setOidcPassword('')
                          setOidcCode('')
                          setMessage(t('authenticator.oidcUnboundMessage'))
                        })
                      }
                    >
                      {t('authenticator.oidcUnbind')}
                    </Button>
                  </div>
                </div>
              </>
            )}
          </section>
        </div>
        <div className={styles.column}>
          <section className={styles.panel} aria-labelledby="account-security-password">
            <div className={styles.panelHead}>
              <h2 id="account-security-password" className={styles.panelTitle}>
                {t('authenticator.passwordTitle')}
              </h2>
            </div>
            <p className={styles.help}>{t('authenticator.passwordHelp')}</p>
            <div className={styles.fields}>
              <label className={styles.field}>
                <span className={styles.fieldLabel}>{t('authenticator.passwordCurrent')}</span>
                <Input.Password
                  aria-label={t('authenticator.passwordCurrent')}
                  placeholder={t('authenticator.passwordCurrent')}
                  value={currentPassword}
                  onChange={(event) => setCurrentPassword(event.target.value)}
                  disabled={busy}
                />
              </label>
              <label className={styles.field}>
                <span className={styles.fieldLabel}>{t('authenticator.passwordNext')}</span>
                <Input.Password
                  aria-label={t('authenticator.passwordNext')}
                  placeholder={t('authenticator.passwordNext')}
                  value={nextPassword}
                  onChange={(event) => setNextPassword(event.target.value)}
                  disabled={busy}
                />
              </label>
              <div className={styles.actions}>
                <Button
                  type="primary"
                  loading={busy}
                  disabled={!currentPassword || nextPassword.length < 12}
                  onClick={() =>
                    run(async () => {
                      await changeOwnPassword({ currentPassword, nextPassword })
                      setCurrentPassword('')
                      setNextPassword('')
                      setMessage(t('authenticator.passwordChanged'))
                      await loadSessions()
                    })
                  }
                >
                  {t('authenticator.passwordSubmit')}
                </Button>
              </div>
            </div>
          </section>
        </div>
      </div>
      <section className={styles.panel} aria-labelledby="account-security-sessions">
        <div className={styles.panelHead}>
          <h2 id="account-security-sessions" className={styles.panelTitle}>
            {t('authenticator.sessionsTitle')}
          </h2>
        </div>
        <p className={styles.help}>{t('authenticator.sessionsHelp')}</p>
        {sessionsError && <Alert type="error" showIcon title={sessionsError} style={{ marginBottom: 12 }} />}
        {!sessions && !sessionsError && <Spin aria-label={t('authenticator.sessionsLoading')} />}
        {sessions && !sessions.length && <p>{t('authenticator.sessionsEmpty')}</p>}
        {sessions && sessions.length > 0 && (
          <ul className={styles.sessionList}>
            {sessions.map((item) => (
              <li key={item.id} className={styles.sessionItem}>
                <div className={styles.sessionMeta}>
                  <div className={styles.sessionTitle}>
                    <span>{item.userAgent || t('authenticator.sessionsUnknownDevice')}</span>
                    {item.current && <Tag color="processing">{t('authenticator.sessionsCurrent')}</Tag>}
                  </div>
                  <p className={styles.sessionDetail}>
                    {item.ipAddress || '—'} ·{' '}
                    {t('authenticator.sessionsLastSeen', {
                      time: new Date(item.lastSeenAt).toLocaleString(),
                    })}
                  </p>
                </div>
                {!item.current && (
                  <Button
                    danger
                    disabled={busy}
                    onClick={() =>
                      run(async () => {
                        await revokeEnterpriseSession(item.id)
                        await loadSessions()
                        setMessage(t('authenticator.sessionsRevoked'))
                      })
                    }
                  >
                    {t('authenticator.sessionsRevoke')}
                  </Button>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>
    </BusinessPage>
  )
}
