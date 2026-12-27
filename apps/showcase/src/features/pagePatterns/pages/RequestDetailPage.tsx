import { useState } from 'react'
import { Alert, Button, Space, Steps, Tag } from 'antd'
import { useTranslation } from 'react-i18next'
import { useNavigate, useParams } from 'react-router-dom'
import { ResourceDetailPage } from '@pro-react-admin/business-ui'
import { useResourceDetail } from '@pro-react-admin/data/browser'
import { useExampleRequests } from '../model/ExampleRequestsProvider'
import type { RequestStatus } from '../model/requests'

export default function RequestDetailPage() {
  const { t, i18n } = useTranslation()
  const navigate = useNavigate()
  const { id = '' } = useParams()
  const provider = useExampleRequests()
  const detail = useResourceDetail(provider, 'requests', id)
  const [busy, setBusy] = useState(false)
  const [actionError, setActionError] = useState<string>()

  const changeStatus = async (status: RequestStatus) => {
    if (!detail.data) return
    setBusy(true)
    try {
      await provider.update('requests', detail.data.id, { status })
      setActionError(undefined)
    } catch (reason) {
      setActionError(reason instanceof Error ? reason.message : t('patterns.saveFailed'))
    } finally {
      setBusy(false)
    }
  }

  const request = detail.data
  return (
    <ResourceDetailPage
      title={t('patterns.detailTitle')}
      description={t('patterns.detailDescription')}
      eyebrow={<Tag>{t('patterns.eyebrow')}</Tag>}
      notice={
        <Alert type="info" showIcon title={t('patterns.demoNotice')} description={t('patterns.demoDescription')} />
      }
      actions={<Button onClick={() => navigate('/patterns/requests')}>{t('patterns.backToList')}</Button>}
      loading={detail.loading}
      error={detail.error || actionError}
      onRetry={detail.reload}
      retryText={t('patterns.retry')}
      extra={
        request && (
          <>
            <Steps
              size="small"
              current={['pending', 'active', 'done'].indexOf(request.status)}
              items={(['pending', 'active', 'done'] as const).map((status) => ({
                title: t(`patterns.status.${status}`),
              }))}
            />
            <Space style={{ marginTop: 24 }} wrap>
              {request.status === 'pending' && (
                <Button type="primary" loading={busy} onClick={() => void changeStatus('active')}>
                  {t('patterns.startWork')}
                </Button>
              )}
              {request.status === 'active' && (
                <Button type="primary" loading={busy} onClick={() => void changeStatus('done')}>
                  {t('patterns.completeWork')}
                </Button>
              )}
              <Button onClick={() => navigate('/patterns/requests')}>{t('patterns.backToList')}</Button>
            </Space>
          </>
        )
      }
      items={
        request
          ? [
              { key: 'id', label: t('patterns.requestId'), children: request.id },
              { key: 'title', label: t('patterns.title'), children: request.title },
              { key: 'owner', label: t('patterns.owner'), children: request.owner },
              {
                key: 'category',
                label: t('patterns.categoryLabel'),
                children: t(`patterns.category.${request.category}`),
              },
              {
                key: 'priority',
                label: t('patterns.priorityLabel'),
                children: t(`patterns.priority.${request.priority}`),
              },
              {
                key: 'status',
                label: t('patterns.statusLabel'),
                children: (
                  <Tag color={request.status === 'done' ? 'success' : 'processing'}>
                    {t(`patterns.status.${request.status}`)}
                  </Tag>
                ),
              },
              { key: 'dueDate', label: t('patterns.dueDate'), children: request.dueDate || t('patterns.notSet') },
              {
                key: 'createdAt',
                label: t('patterns.createdAt'),
                children: new Date(request.createdAt).toLocaleString(i18n.resolvedLanguage),
              },
              {
                key: 'description',
                label: t('patterns.description'),
                children: request.description || t('patterns.notSet'),
                span: 2,
              },
            ]
          : undefined
      }
    />
  )
}
