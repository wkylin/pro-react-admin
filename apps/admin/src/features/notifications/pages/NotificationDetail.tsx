import { useEffect } from 'react'
import { Button, Empty, Tag, Typography } from 'antd'
import { useLocation, useNavigate, useParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { BusinessPage } from '@pro-react-admin/business-ui'
import { useActivate } from '@platform/keep-alive'
import { useNotificationsStore } from '../model/notificationsStore'
import { localizeNotification } from '../model/localizeNotification'
import { formatNotificationTime } from '../model/notificationList'
import styles from './notifications.module.less'

export default function NotificationDetail() {
  const { id = '' } = useParams<{ id: string }>()
  const { search } = useLocation()
  const { t, i18n } = useTranslation()
  const navigate = useNavigate()
  const notificationId = id
  const stored = useNotificationsStore((state) =>
    state.notifications.find((item) => String(item.id) === notificationId)
  )
  const notification = stored ? localizeNotification(stored, t) : undefined
  const markRead = useNotificationsStore((state) => state.markRead)

  // Layouts without cached tabs still need the initial read transition.
  useEffect(() => {
    if (notificationId) markRead(notificationId)
  }, [markRead, notificationId])

  // Cached details must mark read again only when they become visible.
  useActivate(() => {
    if (notificationId) markRead(notificationId)
  })

  return (
    <BusinessPage
      title={notification?.title ?? t('notificationCenter.detailTitle')}
      description={
        notification
          ? formatNotificationTime(notification.time, i18n.resolvedLanguage === 'zh' ? 'zh-CN' : 'en-US')
          : undefined
      }
      eyebrow={<Tag>{t('notificationCenter.detailTitle')}</Tag>}
      actions={<Button onClick={() => navigate(`/notifications${search}`)}>{t('notificationCenter.back')}</Button>}
    >
      <section className={styles.panel}>
        {notification ? (
          <Typography.Paragraph className={styles.detailContent}>{notification.description}</Typography.Paragraph>
        ) : (
          <Empty description={t('notificationCenter.noNotification')} />
        )}
      </section>
    </BusinessPage>
  )
}
