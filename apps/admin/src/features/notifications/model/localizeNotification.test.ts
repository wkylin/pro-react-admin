import { localizeNotification } from './localizeNotification'
import type { Notification } from './types'

const translate = ((key: string) => `translated:${key}`) as never

test('localizes known access notification kinds and leaves other messages unchanged', () => {
  const pending: Notification = {
    id: 'n1',
    kind: 'access_pending',
    title: 'Access request pending',
    description: 'An independent reviewer needs to approve or reject this access change.',
    read: false,
    time: '2026-12-27T02:52:46.784Z',
  }
  expect(localizeNotification(pending, translate)).toMatchObject({
    title: 'translated:notificationCenter.kind.access_pending.title',
    description: 'translated:notificationCenter.kind.access_pending.body',
  })
  const custom: Notification = {
    id: 2,
    title: 'Release review',
    description: 'Confirm support coverage',
    read: true,
    time: '2026-11-09T09:00:00.000Z',
  }
  expect(localizeNotification(custom, translate)).toEqual(custom)
})
