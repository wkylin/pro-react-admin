import { useEffect, useState } from 'react'
import { Alert, Button, Card, Form, Input, Typography } from 'antd'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { acceptInvitation, previewInvitation } from '@pro-react-admin/auth/browser'

export default function InviteAcceptPage() {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const tenantId = params.get('tenantId') ?? ''
  const token = params.get('token') ?? ''
  const [preview, setPreview] = useState<{ email: string; name: string; role: string; expiresAt: string }>()
  const [error, setError] = useState<string>()
  const [busy, setBusy] = useState(false)
  const [done, setDone] = useState(false)
  const [form] = Form.useForm<{ password: string }>()

  useEffect(() => {
    if (!tenantId || !token) {
      setError(t('admin.invitationInvalid'))
      return
    }
    void previewInvitation(tenantId, token).then(setPreview, () => setError(t('admin.invitationInvalid')))
  }, [tenantId, token, t])

  const submit = async () => {
    const input = await form.validateFields().catch(() => null)
    if (!input) return
    setBusy(true)
    try {
      await acceptInvitation({ tenantId, token, password: input.password })
      setDone(true)
    } catch {
      setError(t('admin.invitationAcceptFailed'))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div style={{ minHeight: '100vh', display: 'grid', placeItems: 'center', padding: 24 }}>
      <Card style={{ width: 'min(440px, 100%)' }} title={t('admin.invitationAcceptTitle')}>
        {error && <Alert type="error" showIcon title={error} style={{ marginBottom: 16 }} />}
        {done ? (
          <>
            <Alert type="success" showIcon title={t('admin.invitationAccepted')} style={{ marginBottom: 16 }} />
            <Button type="primary" onClick={() => navigate('/signin')}>
              {t('admin.invitationGoSignIn')}
            </Button>
          </>
        ) : (
          preview && (
            <>
              <Typography.Paragraph>
                {preview.name} · {preview.email} · {preview.role}
              </Typography.Paragraph>
              <Typography.Paragraph type="secondary">
                {t('admin.invitationExpires')} {preview.expiresAt}
              </Typography.Paragraph>
              <Form form={form} layout="vertical" onFinish={() => void submit()}>
                <Form.Item
                  name="password"
                  label={t('identity.password')}
                  rules={[{ required: true, min: 12, max: 256 }]}
                >
                  <Input.Password autoComplete="new-password" />
                </Form.Item>
                <Button type="primary" htmlType="submit" loading={busy} block>
                  {t('admin.invitationAccept')}
                </Button>
              </Form>
            </>
          )
        )}
      </Card>
    </div>
  )
}
