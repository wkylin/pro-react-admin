import { Drawer, Grid } from 'antd'
import { useState, type CSSProperties } from 'react'
import { CommentOutlined } from '@ant-design/icons'
import AnimatedIcon from '@wui/AnimatedIcon'
import { useTranslation } from 'react-i18next'
import { AssistantWorkspace } from './AssistantWorkspace'

export function AssistantDrawer({ buttonStyle }: { buttonStyle?: CSSProperties }) {
  const { t } = useTranslation()
  const [open, setOpen] = useState(false)
  const mobile = !Grid.useBreakpoint().md
  return (
    <>
      <button
        type="button"
        aria-label={t('assistant.open')}
        aria-haspopup="dialog"
        onClick={() => setOpen(true)}
        style={{
          ...buttonStyle,
          display: 'inline-flex',
          alignItems: 'center',
          justifyContent: 'center',
          background: 'transparent',
          border: 0,
          cursor: 'pointer',
          color: 'inherit',
        }}
      >
        <AnimatedIcon variant="spin" mode="hover">
          <CommentOutlined style={{ fontSize: 16 }} aria-hidden />
        </AnimatedIcon>
      </button>
      <Drawer
        title={t('assistant.title')}
        open={open}
        onClose={() => setOpen(false)}
        size={mobile ? '100%' : 480}
        destroyOnHidden
        styles={{ body: { display: 'flex', flexDirection: 'column', overflow: 'hidden' } }}
      >
        <AssistantWorkspace compact />
      </Drawer>
    </>
  )
}
