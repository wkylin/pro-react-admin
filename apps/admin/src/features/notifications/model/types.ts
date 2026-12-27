export type NotificationId = string | number

export interface Notification {
  id: NotificationId
  title: string
  description: string
  read: boolean
  time: string
  kind?: string
}

export type NotificationDraft = Pick<Notification, 'title' | 'description' | 'read'>

export interface NotificationSearchValues {
  title?: string
  read?: boolean | ''
  createdAt?: Array<NotificationDateValue>
  minId?: number | ''
  start?: string
  end?: string
}

export type NotificationDateValue = { toISOString?: () => string } | string
