import { lazy } from 'react'
import type { RouteNode } from '@platform/navigation/routes'

const ChatRoomPage = lazy(() => import('./ChatRoomPage'))

export const chatRoomRoutes: RouteNode[] = [
  {
    path: 'chat',
    name: 'Chat',
    i18nKey: 'chatRoom.title',
    element: <ChatRoomPage />,
  },
]
