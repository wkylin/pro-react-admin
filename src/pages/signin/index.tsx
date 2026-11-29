import AnimatedIcon from '@wui/AnimatedIcon'
import SliderCaptcha from '@wui/SliderCaptcha'
import { useEffect, useState, useRef } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import useSafeNavigate from '@platform/navigation/useSafeNavigate'
import { Form, Input, Button, Typography, Layout, App, Popover, Modal, type FormProps } from 'antd'
import { selectIsMobile, useAppStore, useApplicationScope } from '@app/model'
import { UserOutlined, LockOutlined, GithubOutlined } from '@ant-design/icons'
import { setLocalStorage } from '@shared/lib/publicFn'
import { useAuth } from '@platform/auth/hooks/useAuth'
import { authService } from '@platform/auth/services/authService'
import { permissionService } from '@platform/auth/services/permissionService'
import { testAccounts } from '@platform/auth/mocks/permission'
import { createDemoPasswords, type DemoPasswords } from '@platform/auth/mocks/demoPasswords'
import { isDemoPermissionMode } from '@platform/auth/api/permission'
import EnterpriseSignIn from '@platform/auth/components/EnterpriseSignIn'
import { useCredentialAutofillGuard } from '@platform/auth/hooks/useCredentialAutofillGuard'
import AuthShowcase, { AuthBackdrop } from '@platform/auth/components/AuthShowcase'
import { chooseDemoLandingRoute } from './landingRoute'

import styles from './index.module.less'

const { Title, Text } = Typography
const { Content } = Layout

const TEST_ACCOUNT_EMAILS = Object.keys(testAccounts)

interface SignInFormValues {
  email: string
  password: string
}

const getErrorMessage = (error: unknown) => (error instanceof Error && error.message ? error.message : '未知错误')

const DemoSignIn = () => {
  const { t } = useTranslation()
  const { projectId } = useApplicationScope()
  const { search } = useLocation()
  const requestedRoute = new URLSearchParams(search).get('next')
  const { redirectTo } = useSafeNavigate()
  const { message } = App.useApp()
  const { isAuthenticated } = useAuth()
  const [form] = Form.useForm<SignInFormValues>()
  const credentialGuard = useCredentialAutofillGuard<keyof SignInFormValues>()
  const isMobile = useAppStore(selectIsMobile)
  const [demoPasswords, setDemoPasswords] = useState<DemoPasswords | null>(null)
  const [passwordError, setPasswordError] = useState('')
  const [captchaOpen, setCaptchaOpen] = useState(false)
  const [captchaKey, setCaptchaKey] = useState(() => Date.now())
  const [submitting, setSubmitting] = useState(false)
  const [githubAvailable, setGithubAvailable] = useState(false)
  const captchaVerifiedRef = useRef(false)

  const isLikelyEmail = (value: unknown): value is string => {
    if (typeof value !== 'string') return false
    if (value.length > 320) return false
    if (value.includes(' ')) return false

    const at = value.indexOf('@')
    if (at <= 0 || at !== value.lastIndexOf('@')) return false

    const dot = value.indexOf('.', at + 2)
    if (dot === -1 || dot >= value.length - 1) return false

    return true
  }

  useEffect(() => {
    let active = true
    void fetch('/api/demo/github/config', { credentials: 'same-origin', cache: 'no-store' })
      .then(async (response) => (response.ok ? response.json() : null))
      .then((config: unknown) => {
        if (
          active &&
          config &&
          typeof config === 'object' &&
          'enabled' in config &&
          config.enabled === true &&
          'appUrl' in config &&
          typeof config.appUrl === 'string'
        ) {
          const app = new URL(config.appUrl)
          if (app.origin === window.location.origin && window.location.pathname.startsWith(app.pathname))
            setGithubAvailable(true)
        }
      })
      .catch(() => {})
    return () => {
      active = false
    }
  }, [])

  useEffect(() => {
    let active = true
    void Promise.resolve()
      .then(() => (active ? createDemoPasswords(TEST_ACCOUNT_EMAILS) : null))
      .then((passwords) => {
        if (active && passwords) setDemoPasswords(passwords)
      })
      .catch((error: unknown) => {
        if (active) setPasswordError(getErrorMessage(error))
      })
    return () => {
      active = false
    }
  }, [])

  useEffect(() => {
    const redirectIfLoggedIn = async () => {
      if (!isAuthenticated) return
      try {
        const routes = await permissionService.getAccessibleRoutes()
        const target = chooseDemoLandingRoute(Array.isArray(routes) ? routes : [], requestedRoute)
        redirectTo(target, { replace: true })
      } catch {
        redirectTo('/', { replace: true })
      }
    }
    redirectIfLoggedIn()
  }, [isAuthenticated, redirectTo, requestedRoute])

  useEffect(() => {
    try {
      const raw = localStorage.getItem('token')
      if (raw) {
        let email = ''
        try {
          const obj = JSON.parse(raw)
          email = obj.token || ''
        } catch {
          email = raw
        }
        if (!isLikelyEmail(email)) {
          localStorage.removeItem('token')
        }
      }
    } catch {
      // 无操作
    }
    form.resetFields()
  }, [form])

  const onFinish = async (values: SignInFormValues) => {
    if (!demoPasswords || submitting) return
    const { email, password } = values

    if (!captchaVerifiedRef.current) {
      captchaVerifiedRef.current = false
      setCaptchaKey(Date.now())
      setCaptchaOpen(true)
      message.info('请完成滑块验证')
      return
    }

    let hideLoading: (() => void) | undefined
    try {
      setSubmitting(true)
      hideLoading = message.loading('正在登录...', 0)

      if (!Object.hasOwn(testAccounts, email)) {
        message.error('账号不存在')
        return
      }
      if (!(await demoPasswords.verify(email, password))) {
        message.error('密码错误')
        return
      }

      setLocalStorage('token', { token: email })
      try {
        localStorage.removeItem('user_role')
      } catch {
        // Storage access may be unavailable in restricted browser contexts.
      }

      await authService.setTestAccountAuthenticated(email)
      const routes = await permissionService.getAccessibleRoutes(true)

      captchaVerifiedRef.current = false
      setCaptchaKey(Date.now())

      if (routes && routes.length > 0) {
        const safeRoutes = Array.isArray(routes) ? routes : []
        const targetRoute = chooseDemoLandingRoute(safeRoutes, requestedRoute)
        redirectTo(targetRoute)
      } else {
        redirectTo('/403')
      }
    } catch (error) {
      // A successful identity switch remounts AntdApp, invalidating this page's message instance.
      if (!authService.isAuthenticated()) {
        message.error(`登录失败：${getErrorMessage(error)}`)
        return
      }
      redirectTo('/')
    } finally {
      setSubmitting(false)
      try {
        if (typeof hideLoading === 'function') hideLoading()
      } catch {
        // The Ant Design message disposer is best effort during navigation.
      }
    }
  }

  const onFinishFailed: NonNullable<FormProps<SignInFormValues>['onFinishFailed']> = () => {}

  const fillAccount = (email: string) => {
    if (!demoPasswords || submitting) return
    form.setFieldsValue({
      email,
      password: demoPasswords.passwords[email],
    })
    captchaVerifiedRef.current = false
    setCaptchaKey(Date.now())
  }

  const handleLoginClick = async () => {
    if (!demoPasswords || submitting) return
    try {
      await form.validateFields()
      captchaVerifiedRef.current = false
      setCaptchaKey(Date.now())
      setCaptchaOpen(true)
    } catch {
      // AntD会显示校验错误
    }
  }

  return (
    <Layout style={{ minHeight: '100vh' }}>
      <Content className={styles.root}>
        <AuthBackdrop variant="demo" />

        <div className={styles.grid}>
          <div className={styles.hero}>
            <AuthShowcase variant="demo" headingLevel={1} />
          </div>

          <section className={styles.panel}>
            <div className={styles.card}>
              <div className={styles.titleBox}>
                <Title level={2} className={styles.title}>
                  登录
                </Title>
                <Text type="secondary">选择测试账号快速填充，或输入凭据登录</Text>
              </div>

              <div className={styles.quickBox}>
                <div className={styles.quickHeader}>
                  <Text strong>测试账号</Text>
                  <Text type="secondary">（点击填充）</Text>
                </div>
                {passwordError && (
                  <Text type="danger" role="alert">
                    {passwordError}
                  </Text>
                )}
                <div className={styles.quickList}>
                  {Object.entries(testAccounts).map(([email, account]) => (
                    <button
                      key={email}
                      type="button"
                      className={styles.quickItem}
                      disabled={!demoPasswords || submitting}
                      onClick={() => fillAccount(email)}
                    >
                      <div className={styles.quickLeft}>
                        <span className={styles.quickTag}>{account.name}</span>
                        <span className={styles.quickMeta}>{email}</span>
                      </div>
                      <span className={styles.quickPwd}>
                        {demoPasswords?.passwords[email] || (passwordError ? '' : '生成中…')}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
              <Form
                form={form}
                name="signin"
                onFinish={onFinish}
                onFinishFailed={onFinishFailed}
                autoComplete="off"
                layout="vertical"
                size="large"
              >
                <Form.Item
                  name="email"
                  rules={[
                    { required: true, message: '请输入邮箱!' },
                    { type: 'email', message: '请输入有效的邮箱格式!' },
                  ]}
                >
                  <Input
                    autoComplete="off"
                    {...credentialGuard('email')}
                    prefix={
                      <AnimatedIcon variant="spin" mode="hover">
                        <UserOutlined />
                      </AnimatedIcon>
                    }
                    placeholder="邮箱"
                  />
                </Form.Item>

                <Form.Item name="password" rules={[{ required: true, message: '请输入密码!' }]}>
                  <Input.Password
                    autoComplete="new-password"
                    {...credentialGuard('password')}
                    prefix={
                      <AnimatedIcon variant="spin" mode="hover">
                        <LockOutlined />
                      </AnimatedIcon>
                    }
                    placeholder="密码"
                  />
                </Form.Item>

                <Form.Item style={{ marginBottom: 8 }}>
                  {isMobile ? (
                    <>
                      <Button
                        type="primary"
                        block
                        onClick={handleLoginClick}
                        disabled={!demoPasswords || captchaOpen || submitting}
                      >
                        登录
                      </Button>
                      <Modal
                        centered
                        open={captchaOpen}
                        footer={null}
                        mask={{ closable: false }}
                        onCancel={() => setCaptchaOpen(false)}
                        afterClose={() => {
                          setCaptchaKey(Date.now())
                          captchaVerifiedRef.current = false
                        }}
                        width={'90vw'}
                        style={{ maxWidth: 420 }}
                        styles={{ body: { padding: 8 } }}
                      >
                        <SliderCaptcha
                          key={captchaKey}
                          onSuccess={() => {
                            captchaVerifiedRef.current = true
                            setCaptchaOpen(false)
                            form.submit()
                          }}
                          onFail={() => {
                            captchaVerifiedRef.current = false
                          }}
                          onRefresh={() => {
                            captchaVerifiedRef.current = false
                          }}
                        />
                      </Modal>
                    </>
                  ) : (
                    <Popover
                      open={captchaOpen}
                      placement="top"
                      trigger="click"
                      arrow
                      onOpenChange={(open) => {
                        if (!open) {
                          setCaptchaOpen(false)
                          setCaptchaKey(Date.now())
                          captchaVerifiedRef.current = false
                        }
                      }}
                      content={
                        <div style={{ padding: 4 }}>
                          <SliderCaptcha
                            key={captchaKey}
                            onSuccess={() => {
                              captchaVerifiedRef.current = true
                              setCaptchaOpen(false)
                              form.submit()
                            }}
                            onFail={() => {
                              captchaVerifiedRef.current = false
                            }}
                            onRefresh={() => {
                              captchaVerifiedRef.current = false
                            }}
                          />
                        </div>
                      }
                    >
                      <Button
                        type="primary"
                        block
                        onClick={handleLoginClick}
                        disabled={!demoPasswords || captchaOpen || submitting}
                      >
                        登录
                      </Button>
                    </Popover>
                  )}
                </Form.Item>
              </Form>

              {githubAvailable && (
                <Button
                  block
                  className={styles.githubButton}
                  icon={<GithubOutlined />}
                  onClick={() => authService.login()}
                >
                  使用 GitHub 登录
                </Button>
              )}

              <div className={styles.footerRow}>
                <Text type="secondary">想体验表单校验？</Text>
                <Button type="link" className={styles.registerBtn} onClick={() => redirectTo('/signup')}>
                  查看注册演示
                </Button>
              </div>
              {(projectId === 'default' || projectId === 'projectA') && (
                <div className={styles.footerRow}>
                  <Text type="secondary">{t('identity.exploreProject')}</Text>
                  <Link to="/overview">{t('identity.viewOverview')}</Link>
                </div>
              )}
            </div>
          </section>
        </div>
      </Content>
    </Layout>
  )
}

export default function SignIn() {
  return isDemoPermissionMode() ? <DemoSignIn /> : <EnterpriseSignIn />
}
