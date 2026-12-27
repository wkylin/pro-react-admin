import type { TFunction } from 'i18next'
import type { Notification } from './types'

const ACCESS_NOTIFICATION_KINDS = [
  'access_pending',
  'access_approved',
  'access_rejected',
  'access_cancelled',
  'access_expired',
  'access_stale',
] as const

type AccessNotificationKind = (typeof ACCESS_NOTIFICATION_KINDS)[number]

function isAccessNotificationKind(kind: string | undefined): kind is AccessNotificationKind {
  return !!kind && (ACCESS_NOTIFICATION_KINDS as readonly string[]).includes(kind)
}

export function localizeNotification(item: Notification, t: TFunction): Notification {
  if (!isAccessNotificationKind(item.kind)) return item
  return {
    ...item,
    title: t(`notificationCenter.kind.${item.kind}.title`),
    description: t(`notificationCenter.kind.${item.kind}.body`),
  }
}

export function localizeNotifications(items: Notification[], t: TFunction): Notification[] {
  return items.map((item) => localizeNotification(item, t))
}
