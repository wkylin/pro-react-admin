import { useEffect, useState } from 'react'
import { Alert, Button, Form, Input, Space, Typography } from 'antd'
import { useTranslation } from 'react-i18next'
import { useNavigate, useSearchParams } from 'react-router-dom'
import {
  completeOidcTotp,
  getOidcStatus,
  loginEnterprise,
  readUnconfirmedLogout,
  requestPasswordReset,
  startOidcLogin,
  subscribeSession,
} from '@pro-react-admin/auth/browser'
import { authService } from '@pro-react-admin/auth/browser'
import { useCredentialAutofillGuard } from '@pro-react-admin/auth/browser'
import { isRecord } from '@pro-react-admin/data/browser'
import demoAccount from '@platform/auth/mocks/enterpriseDemo'
import AuthShowcase, { AuthBackdrop } from './AuthShowcase'
import styles from './EnterpriseSignIn.module.less'

type Credentials = { tenantId: string; email: string; password: string; totpCode?: string; recoveryCode?: string }
type ResetRequest = { tenantId: string; email: string }
export default function EnterpriseSignIn() {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string>()
  const [unconfirmedLogout, setUnconfirmedLogout] = useState(() => Boolean(readUnconfirmedLogout()))
  const [needsTotp, setNeedsTotp] = useState(false)
  const [oidcTotp, setOidcTotp] = useState(false)
  const [oidcEnabled, setOidcEnabled] = useState(false)
  const [useRecovery, setUseRecovery] = useState(false)
  const [pendingCredentials, setPendingCredentials] = useState<Pick<Credentials, 'tenantId' | 'email' | 'password'>>()
  const [forgot, setForgot] = useState(false)
  const [resetAccepted, setResetAccepted] = useState(false)
  const [form] = Form.useForm<Credentials>()
  const [resetForm] = Form.useForm<ResetRequest>()
  const credentialGuard = useCredentialAutofillGuard<'tenantId' | 'email' | 'password'>()
  const localDemoCredentials = {
    tenantId: demoAccount.tenantId,
    email: demoAccount.email,
    password: demoAccount.password,
  }
  const showDemoAccount = Boolean(
    localDemoCredentials.tenantId && localDemoCredentials.email && localDemoCredentials.password
  )
  useEffect(() => subscribeSession(() => setUnconfirmedLogout(Boolean(readUnconfirmedLogout()))), [])
  useEffect(() => {
    let active = true
    void getOidcStatus().then((status) => {
      if (active) setOidcEnabled(status.enabled)
    })
    const oidcError = searchParams.get('oidc')
    const code = searchParams.get('code')
    if (searchParams.get('oidcTotp') === '1') {
      setOidcTotp(true)
      setNeedsTotp(true)
    } else if (oidcError === 'error') {
      setError(t(code === 'oidc_unbound' ? 'identity.oidcUnbound' : 'identity.oidcFailed'))
    }
    return () => {
      active = false
    }
  }, [searchParams, t])
  const startSso = async () => {
    const tenantId = String(form.getFieldValue('tenantId') || '').trim()
    if (!/^[a-z][a-z0-9_-]*$/.test(tenantId)) {
      setError(t('identity.invalidTenant'))
      return
    }
    setBusy(true)
    setError(undefined)
    try {
      window.location.assign(await startOidcLogin(tenantId))
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : t('identity.oidcFailed'))
      setBusy(false)
    }
  }
  const submitReset = async (values: ResetRequest) => {
    setBusy(true)
    setError(undefined)
    try {
      await requestPasswordReset({ tenantId: values.tenantId, email: values.email })
      setResetAccepted(true)
    } catch (reason) {
      setError(
        isRecord(reason) && reason.status === 429
          ? t('identity.tryLater')
          : reason instanceof Error
            ? reason.message
            : t('identity.resetRequestFailed')
      )
    } finally {
      setBusy(false)
    }
  }
  const submit = async (credentials: Credentials) => {
    setBusy(true)
    setError(undefined)
    try {
      if (oidcTotp) {
        const result = await completeOidcTotp(
          useRecovery ? { recoveryCode: credentials.recoveryCode?.trim() } : { totpCode: credentials.totpCode?.trim() }
        )
        await authService.setEnterpriseAuthenticated(result)
        navigate('/', { replace: true })
        return
      }
      const base = needsTotp && pendingCredentials ? pendingCredentials : credentials
      const result = await loginEnterprise({
        tenantId: base.tenantId,
        email: base.email,
        password: base.password,
        ...(needsTotp
          ? useRecovery
            ? { recoveryCode: credentials.recoveryCode?.trim() }
            : { totpCode: credentials.totpCode?.trim() }
          : {}),
      })
      if ('totpRequired' in result) {
        setPendingCredentials({ tenantId: base.tenantId, email: base.email, password: base.password })
        setNeedsTotp(true)
        return
      }
      await authService.setEnterpriseAuthenticated(result)
      navigate('/', { replace: true })
    } catch (reason) {
      setError(
        isRecord(reason) && reason.status === 401
          ? t(needsTotp ? 'identity.invalidSecondFactor' : 'identity.invalidCredentials')
          : isRecord(reason) && reason.status === 429
            ? t('identity.tryLater')
            : reason instanceof Error
              ? reason.message
              : t('identity.failed')
      )
    } finally {
      setBusy(false)
    }
  }
  return (
    <main className={styles.page} aria-labelledby="enterprise-sign-in-title">
      <AuthBackdrop variant="enterprise" />
      <div className={styles.showcaseSide}>
        <AuthShowcase variant="enterprise" />
      </div>
      <section className={styles.formSide}>
        <div className={styles.formWrap}>
          <div className={styles.formHeading}>
            <span className={styles.formKicker}>{t('identity.enterpriseBrand')}</span>
            <Typography.Title id="enterprise-sign-in-title" level={1} className={styles.title}>
              {t(forgot ? 'identity.forgotPasswordTitle' : 'identity.title')}
            </Typography.Title>
            <Typography.Paragraph type="secondary" className={styles.description}>
              {t(forgot ? 'identity.forgotPasswordNote' : 'identity.description')}
            </Typography.Paragraph>
          </div>
          {showDemoAccount && (
            <div className={styles.demoPanel}>
              <div className={styles.demoTop}>
                <span className={styles.demoTitle}>{t('identity.localDemoTitle')}</span>
                <Button
                  size="small"
                  onClick={() => form.setFieldsValue(localDemoCredentials)}
                  disabled={busy || needsTotp}
                >
                  {t('identity.fillLocalDemo')}
                </Button>
              </div>
              <div className={styles.demoCredentials}>
                <span>
                  {t('identity.tenant')} <code>{localDemoCredentials.tenantId}</code>
                </span>
                <span>
                  {t('admin.email')} <code>{localDemoCredentials.email}</code>
                </span>
                <span>
                  {t('identity.password')} <code>{localDemoCredentials.password}</code>
                </span>
              </div>
              <Typography.Text type="secondary" className={styles.demoNote}>
                {t('identity.localDemoNote')}
              </Typography.Text>
            </div>
          )}
          {unconfirmedLogout && (
            <Alert type="warning" title={t('identity.logoutUnconfirmed')} showIcon className={styles.error} />
          )}
          {error && <Alert type="error" title={error} showIcon className={styles.error} />}
          {forgot ? (
            <>
              {resetAccepted && (
                <Alert type="success" showIcon title={t('identity.forgotPasswordAccepted')} className={styles.error} />
              )}
              <Form<ResetRequest>
                form={resetForm}
                autoComplete="off"
                layout="vertical"
                size="large"
                noValidate
                onFinish={(values) => void submitReset(values)}
              >
                <Form.Item
                  name="tenantId"
                  label={t('identity.tenant')}
                  rules={[
                    { required: true, message: t('identity.enterTenant') },
                    { pattern: /^[a-z][a-z0-9_-]*$/, max: 64, message: t('identity.invalidTenant') },
                  ]}
                >
                  <Input autoComplete="off" disabled={busy || resetAccepted} />
                </Form.Item>
                <Form.Item
                  name="email"
                  label={t('admin.email')}
                  rules={[
                    { required: true, message: t('identity.enterEmail') },
                    { type: 'email', message: t('identity.invalidEmail') },
                    { max: 254, message: t('identity.emailTooLong') },
                  ]}
                >
                  <Input type="email" autoComplete="off" disabled={busy || resetAccepted} />
                </Form.Item>
                <Button
                  type="primary"
                  htmlType="submit"
                  loading={busy}
                  block
                  className={styles.submit}
                  disabled={resetAccepted}
                >
                  {t('identity.forgotPasswordSubmit')}
                </Button>
              </Form>
              <Button
                type="link"
                className={styles.forgotLink}
                disabled={busy}
                onClick={() => {
                  setForgot(false)
                  setResetAccepted(false)
                  setError(undefined)
                }}
              >
                {t('identity.backToSignIn')}
              </Button>
            </>
          ) : (
            <Form<Credentials>
              form={form}
              autoComplete="off"
              layout="vertical"
              size="large"
              noValidate
              initialValues={showDemoAccount ? localDemoCredentials : undefined}
              onFinish={(values) => void submit(values)}
            >
              {!oidcTotp && (
                <>
                  <Form.Item
                    name="tenantId"
                    label={t('identity.tenant')}
                    rules={[
                      { required: true, message: t('identity.enterTenant') },
                      { pattern: /^[a-z][a-z0-9_-]*$/, max: 64, message: t('identity.invalidTenant') },
                    ]}
                  >
                    <Input autoComplete="off" {...credentialGuard('tenantId')} disabled={busy || needsTotp} />
                  </Form.Item>
                  <Form.Item
                    name="email"
                    label={t('admin.email')}
                    rules={[
                      { required: true, message: t('identity.enterEmail') },
                      { type: 'email', message: t('identity.invalidEmail') },
                      { max: 254, message: t('identity.emailTooLong') },
                    ]}
                  >
                    <Input type="email" autoComplete="off" {...credentialGuard('email')} disabled={busy || needsTotp} />
                  </Form.Item>
                  <Form.Item
                    name="password"
                    label={t('identity.password')}
                    rules={[
                      { required: true, message: t('identity.enterPassword') },
                      { max: 256, message: t('identity.passwordTooLong') },
                    ]}
                  >
                    <Input.Password autoComplete="off" {...credentialGuard('password')} disabled={busy || needsTotp} />
                  </Form.Item>
                </>
              )}
              {needsTotp && (
                <>
                  <Alert
                    type="info"
                    showIcon
                    title={t(oidcTotp ? 'identity.oidcTotpRequired' : 'identity.secondFactorRequired')}
                    style={{ marginBottom: 16 }}
                  />
                  {useRecovery ? (
                    <Form.Item
                      name="recoveryCode"
                      label={t('identity.recoveryCode')}
                      rules={[{ required: true, message: t('identity.enterRecoveryCode') }]}
                    >
                      <Input maxLength={19} disabled={busy} />
                    </Form.Item>
                  ) : (
                    <Form.Item
                      name="totpCode"
                      label={t('identity.totpCode')}
                      rules={[{ required: true, pattern: /^\d{6}$/, message: t('identity.enterTotpCode') }]}
                    >
                      <Input inputMode="numeric" maxLength={6} disabled={busy} />
                    </Form.Item>
                  )}
                  <Space style={{ marginBottom: 16 }}>
                    <Button type="link" onClick={() => setUseRecovery((value) => !value)} disabled={busy}>
                      {t(useRecovery ? 'identity.useAuthenticatorCode' : 'identity.useRecoveryCode')}
                    </Button>
                    <Button
                      type="link"
                      onClick={() => {
                        setNeedsTotp(false)
                        setUseRecovery(false)
                        setPendingCredentials(undefined)
                        setError(undefined)
                      }}
                      disabled={busy}
                    >
                      {t('identity.changeAccount')}
                    </Button>
                  </Space>
                </>
              )}
              <Button type="primary" htmlType="submit" loading={busy} block className={styles.submit}>
                {t(needsTotp ? 'identity.verifyAndSignIn' : 'identity.signIn')}
              </Button>
            </Form>
          )}
          {oidcEnabled && !forgot && !needsTotp && (
            <Button block disabled={busy} onClick={() => void startSso()} style={{ marginTop: 12 }}>
              {t('identity.oidcSignIn')}
            </Button>
          )}
          {!forgot && !needsTotp && (
            <Button
              type="link"
              className={styles.forgotLink}
              disabled={busy}
              onClick={() => {
                setForgot(true)
                setError(undefined)
                resetForm.setFieldsValue({
                  tenantId: form.getFieldValue('tenantId'),
                  email: form.getFieldValue('email'),
                })
              }}
            >
              {t('identity.forgotPassword')}
            </Button>
          )}
          <p className={styles.accessNote}>{t('identity.accessNote')}</p>
        </div>
      </section>
    </main>
  )
}
