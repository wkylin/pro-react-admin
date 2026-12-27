import type { ReactNode } from 'react'
import { Alert, Button, Drawer, Space } from 'antd'

export default function ResourceFormDrawer({
  title,
  open,
  busy,
  error,
  okText,
  cancelText,
  onCancel,
  onOk,
  children,
  width = 480,
}: {
  title: string
  open: boolean
  busy?: boolean
  error?: string
  okText: string
  cancelText: string
  onCancel: () => void
  onOk: () => void
  children: ReactNode
  width?: number | string
}) {
  return (
    <Drawer
      title={title}
      open={open}
      onClose={() => {
        if (!busy) onCancel()
      }}
      width={width}
      destroyOnHidden
      extra={
        <Space>
          <Button onClick={onCancel} disabled={busy}>
            {cancelText}
          </Button>
          <Button type="primary" loading={busy} onClick={onOk}>
            {okText}
          </Button>
        </Space>
      }
    >
      {error && <Alert type="error" title={error} showIcon style={{ marginBottom: 16 }} />}
      {children}
    </Drawer>
  )
}
