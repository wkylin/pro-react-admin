import type { ReactNode } from 'react'
import { Alert, Button, Descriptions, Skeleton, Tabs, type DescriptionsProps, type TabsProps } from 'antd'
import BusinessPage from './BusinessPage/index.tsx'

export default function ResourceDetailPage({
  title,
  description,
  eyebrow,
  notice,
  actions,
  loading,
  error,
  onRetry,
  retryText,
  items,
  extra,
  tabs,
}: {
  title: string
  description?: string
  eyebrow?: ReactNode
  notice?: ReactNode
  actions?: ReactNode
  loading?: boolean
  error?: string
  onRetry?: () => void
  retryText?: string
  items?: DescriptionsProps['items']
  extra?: ReactNode
  tabs?: TabsProps['items']
}) {
  return (
    <BusinessPage title={title} description={description} eyebrow={eyebrow} notice={notice} actions={actions}>
      {error && (
        <Alert
          type="error"
          showIcon
          title={error}
          action={
            onRetry ? (
              <Button onClick={onRetry} size="small">
                {retryText}
              </Button>
            ) : undefined
          }
        />
      )}
      {loading ? (
        <Skeleton active paragraph={{ rows: 6 }} />
      ) : (
        <>
          {items && <Descriptions bordered column={{ xs: 1, sm: 2 }} items={items} />}
          {extra}
          {tabs && <Tabs items={tabs} />}
        </>
      )}
    </BusinessPage>
  )
}
