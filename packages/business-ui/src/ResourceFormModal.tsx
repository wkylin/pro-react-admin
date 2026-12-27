import type { ReactNode } from 'react'
import { Alert, Modal } from 'antd'

export default function ResourceFormModal({
  title,
  open,
  busy,
  error,
  okText,
  cancelText,
  onCancel,
  onOk,
  children,
  width,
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
  width?: number
}) {
  return (
    <Modal
      title={title}
      open={open}
      onCancel={() => {
        if (!busy) onCancel()
      }}
      onOk={onOk}
      confirmLoading={busy}
      okText={okText}
      cancelText={cancelText}
      destroyOnHidden
      width={width}
      styles={{ body: { maxHeight: '65vh', overflowY: 'auto' } }}
    >
      {error && <Alert type="error" title={error} showIcon style={{ marginBottom: 16 }} />}
      {children}
    </Modal>
  )
}
