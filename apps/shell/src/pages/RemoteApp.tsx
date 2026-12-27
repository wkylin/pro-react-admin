import { Suspense, useEffect } from 'react'
import { Button, Result, Spin } from 'antd'
import { useNavigate } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import ErrorBoundary from '@platform/errors/ErrorBoundary'
import { remoteComponents, type RemoteName } from '../remote-components'
import { useShellStore } from '../model/ShellState'

function Mounted({ remote }: { remote: RemoteName }) {
  const setMounted = useShellStore((state) => state.setMounted)
  useEffect(() => {
    setMounted(remote, true)
    return () => setMounted(remote, false)
  }, [remote, setMounted])
  return null
}

export default function RemoteApp({ remote }: Readonly<{ remote: RemoteName }>) {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const Component = remoteComponents[remote]
  return (
    <ErrorBoundary
      showDetails={false}
      fallback={
        <Result
          status="warning"
          title={t('mfeShell.remoteUnavailable')}
          subTitle={t('mfeShell.remoteUnavailableDetail')}
          extra={[
            <Button key="retry" type="primary" onClick={() => window.location.reload()}>
              {t('mfeShell.retry')}
            </Button>,
            <Button key="back" onClick={() => navigate('/portal')}>
              {t('mfeShell.backPortal')}
            </Button>,
          ]}
        />
      }
    >
      <Suspense
        fallback={
          <div style={{ display: 'flex', justifyContent: 'center', padding: 32 }}>
            <Spin tip={t('mfeShell.loading')} />
          </div>
        }
      >
        <Mounted remote={remote} />
        <Component />
      </Suspense>
    </ErrorBoundary>
  )
}
