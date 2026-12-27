import { useEffect, useState } from 'react'
import { Alert, Button, Input, Modal } from 'antd'
import { useTranslation } from 'react-i18next'
import { readEnterpriseSession, SESSION_CHANGED_EVENT, unlockEnterpriseSession } from '@pro-react-admin/auth/browser'

const IDLE_MS = 15 * 60 * 1000

export default function IdleLock() {
  const { t } = useTranslation()
  const [locked, setLocked] = useState(false)
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string>()
  const [armed, setArmed] = useState(() => Boolean(readEnterpriseSession()))

  useEffect(() => {
    const sync = () => setArmed(Boolean(readEnterpriseSession()))
    window.addEventListener(SESSION_CHANGED_EVENT, sync)
    return () => window.removeEventListener(SESSION_CHANGED_EVENT, sync)
  }, [])

  useEffect(() => {
    if (!armed) {
      setLocked(false)
      return
    }
    let timer = window.setTimeout(() => setLocked(true), IDLE_MS)
    const bump = () => {
      if (locked) return
      window.clearTimeout(timer)
      timer = window.setTimeout(() => setLocked(true), IDLE_MS)
    }
    window.addEventListener('pointerdown', bump)
    window.addEventListener('keydown', bump)
    return () => {
      window.clearTimeout(timer)
      window.removeEventListener('pointerdown', bump)
      window.removeEventListener('keydown', bump)
    }
  }, [armed, locked])

  const unlock = async () => {
    setBusy(true)
    try {
      await unlockEnterpriseSession(password)
      setPassword('')
      setError(undefined)
      setLocked(false)
    } catch {
      setError(t('authenticator.errors.password'))
    } finally {
      setBusy(false)
    }
  }

  if (!locked) return null
  return (
    <Modal open title={t('admin.idleLockTitle')} footer={null} closable={false} mask={{ closable: false }}>
      <Alert type="info" showIcon title={t('admin.idleLockHelp')} style={{ marginBottom: 16 }} />
      {error && <Alert type="error" showIcon title={error} style={{ marginBottom: 16 }} />}
      <Input.Password
        aria-label={t('identity.password')}
        value={password}
        onChange={(event) => setPassword(event.target.value)}
        onPressEnter={() => void unlock()}
        style={{ marginBottom: 12 }}
      />
      <Button type="primary" loading={busy} disabled={!password} onClick={() => void unlock()} block>
        {t('admin.idleUnlock')}
      </Button>
    </Modal>
  )
}
