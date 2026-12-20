import type { MouseEvent as ReactMouseEvent, TouchEvent as ReactTouchEvent } from 'react'

export type OneApiMessage = {
  role: string
  content: string
}

export const oneApiChat = (
  chatList: readonly OneApiMessage[],
  token: string,
  signal?: AbortSignal
): Promise<Response> =>
  fetch('https://api.zhizengzeng.com/v1/chat/completions', {
    method: 'POST',
    signal,
    headers: {
      Authorization: token,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      model: 'gpt-4.1',
      messages: chatList,
      stream: true,
    }),
  })

export const oneApiImage = (
  chatList: readonly OneApiMessage[],
  token: string,
  signal?: AbortSignal
): Promise<Response> =>
  fetch('https://api.zhizengzeng.com/v1/images/generations', {
    method: 'POST',
    signal,
    headers: {
      Authorization: token,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      model: 'dall-e-3',
      prompt: chatList[0]?.content ?? '',
      n: 1,
      size: '1792x1024',
      response_format: 'url',
    }),
  })

export const prettyObject = (msg: unknown): string => {
  let obj = ''
  if (typeof msg !== 'string') {
    obj = JSON.stringify(msg, null, '  ') ?? ''
  }
  if (obj === '{}') {
    return obj.toString()
  }
  if (obj.startsWith('```json')) {
    return obj
  }
  return ['```json', obj, '```'].join('\n')
}

export const getDirection = (ev: ReactMouseEvent<Element> | ReactTouchEvent<Element>, obj: Element): number => {
  const { width: w, height: h, left, top } = obj.getBoundingClientRect()
  const point = 'touches' in ev ? (ev.touches[0] ?? { clientX: 0, clientY: 0 }) : ev
  const x = point.clientX - left - (w / 2) * (w > h ? h / w : 1)
  const y = point.clientY - top - (h / 2) * (h > w ? w / h : 1)
  return Math.round(Math.atan2(y, x) / 1.57079633 + 5) % 4
}
