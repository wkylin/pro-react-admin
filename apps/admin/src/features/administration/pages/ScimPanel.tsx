import { useCallback, useEffect, useState } from 'react'
import { Alert, App, Button, Space, Typography } from 'antd'
import { useTranslation } from 'react-i18next'
import { useActivate } from '@platform/keep-alive'
import { operations } from '../api/operations'

export default function ScimPanel() {
  const { t } = useTranslation()
  const { message } = App.useApp()
  const [enabled, setEnabled] = useState(false)
  const [token, setToken] = useState<string>()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string>()

  const load = useCallback(() => {
    void operations.getScim().then(
      (status) => setEnabled(status.enabled),
      () => setEnabled(false)
    )
  }, [])

  useEffect(() => {
    load()
  }, [load])
  useActivate(load)

  const issue = async () => {
    setBusy(true)
    setError(undefined)
    try {
      const issued = await operations.issueScim()
      setToken(issued.token)
      setEnabled(true)
      void message.success(t('admin.scimIssued'))
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : t('admin.saveFailed'))
    } finally {
      setBusy(false)
    }
  }

  const revoke = async () => {
    setBusy(true)
    setError(undefined)
    try {
      await operations.revokeScim()
      setToken(undefined)
      setEnabled(false)
      void message.success(t('admin.scimRevoked'))
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : t('admin.saveFailed'))
    } finally {
      setBusy(false)
    }
  }

  return (
    <section aria-labelledby="scim-heading" style={{ marginBottom: 24 }}>
      <Typography.Title id="scim-heading" level={4}>
        {t('admin.scim')}
      </Typography.Title>
      <Typography.Paragraph type="secondary">{t('admin.scimDescription')}</Typography.Paragraph>
      {error && <Alert type="error" showIcon title={error} style={{ marginBottom: 16 }} />}
      {token && (
        <Alert
          type="warning"
          showIcon
          title={t('admin.scimTokenTitle')}
          description={token}
          style={{ marginBottom: 16 }}
        />
      )}
      <Space wrap>
        <Typography.Text>{enabled ? t('admin.scimEnabled') : t('admin.scimDisabled')}</Typography.Text>
        <Button loading={busy} onClick={() => void issue()}>
          {t('admin.scimIssue')}
        </Button>
        {enabled && (
          <Button danger loading={busy} onClick={() => void revoke()}>
            {t('admin.scimRevoke')}
          </Button>
        )}
      </Space>
    </section>
  )
}
