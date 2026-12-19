export type MfeToastType = 'success' | 'info' | 'warning' | 'error'

export type MfeSharedMessage = {
  from: string
  text: string
  at: number
  to?: string
}

export type MfeEventMap = {
  'mfe:ping': { from: string; at: number }
  'mfe:pong': { from: string; to: string; at: number }
  'mfe:navigate': { to: string; from?: string }
  'mfe:toast': { type: MfeToastType; content: string; from?: string }
  'mfe:state': { patch: Record<string, unknown>; state: Record<string, unknown>; from?: string }
}

export const MFE_POST_MESSAGE_TYPE = 'WUI_MFE_EVENT'

const TOAST_TYPES = new Set<MfeToastType>(['success', 'info', 'warning', 'error'])
const UNSAFE_STATE_KEYS = new Set(['__proto__', 'constructor', 'prototype'])
const SHARED_MESSAGE_KEYS = new Set(['from', 'text', 'at', 'to'])

type MfeWindow = Window & Record<string, unknown>

function getWindow(): MfeWindow | undefined {
  if (typeof window === 'undefined') return undefined
  return window as unknown as MfeWindow
}

function isRecord(value: unknown): value is Record<string, unknown> {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) return false
  const prototype = Object.getPrototypeOf(value)
  return prototype === Object.prototype || prototype === null
}

/** Parse the ProjectA -> ProjectB demo message from untrusted shared state. */
export function parseMfeSharedMessage(value: unknown): MfeSharedMessage | undefined {
  if (!isRecord(value)) return undefined
  if (Object.keys(value).some((key) => !SHARED_MESSAGE_KEYS.has(key))) return undefined
  if (
    typeof value.from !== 'string' ||
    value.from.length === 0 ||
    value.from.length > 64 ||
    typeof value.text !== 'string' ||
    value.text.length > 2_000 ||
    typeof value.at !== 'number' ||
    !Number.isFinite(value.at) ||
    value.at < 0 ||
    ('to' in value && (typeof value.to !== 'string' || value.to.length === 0 || value.to.length > 64))
  ) {
    return undefined
  }

  return {
    from: value.from,
    text: value.text,
    at: value.at,
    ...('to' in value ? { to: value.to as string } : {}),
  }
}

function hasControlCharacter(value: string) {
  for (let index = 0; index < value.length; index += 1) {
    if (value.charCodeAt(index) <= 0x1f) return true
  }
  return false
}

function hasSafeKeys(value: Record<string, unknown>) {
  return Object.keys(value).every((key) => !UNSAFE_STATE_KEYS.has(key))
}

function isValidEvent(type: unknown, detail: unknown): type is keyof MfeEventMap {
  if (!isRecord(detail)) return false

  switch (type) {
    case 'mfe:ping':
      return typeof detail.from === 'string' && Number.isFinite(detail.at)
    case 'mfe:pong':
      return typeof detail.from === 'string' && typeof detail.to === 'string' && Number.isFinite(detail.at)
    case 'mfe:navigate':
      return (
        typeof detail.to === 'string' &&
        detail.to.startsWith('/') &&
        !detail.to.startsWith('//') &&
        !hasControlCharacter(detail.to) &&
        (!('from' in detail) || detail.from === undefined || typeof detail.from === 'string')
      )
    case 'mfe:toast':
      return (
        typeof detail.type === 'string' &&
        TOAST_TYPES.has(detail.type as MfeToastType) &&
        typeof detail.content === 'string' &&
        (!('from' in detail) || detail.from === undefined || typeof detail.from === 'string')
      )
    case 'mfe:state':
      return (
        isRecord(detail.patch) &&
        isRecord(detail.state) &&
        hasSafeKeys(detail.patch) &&
        hasSafeKeys(detail.state) &&
        (!('from' in detail) || detail.from === undefined || typeof detail.from === 'string')
      )
    default:
      return false
  }
}

export interface MfeBridge {
  protocolVersion: number
  postMessageType: typeof MFE_POST_MESSAGE_TYPE
  parseMfeSharedMessage: typeof parseMfeSharedMessage
  emitMfeEvent: <K extends keyof MfeEventMap>(type: K, detail: MfeEventMap[K]) => boolean
  onMfeEvent: <K extends keyof MfeEventMap>(type: K, handler: (detail: MfeEventMap[K]) => void) => () => void
  getMfeSharedState: () => Record<string, unknown>
  patchMfeSharedState: (patch: Record<string, unknown>, from?: string) => boolean
  emitMfePostMessage: <K extends keyof MfeEventMap>(
    type: K,
    detail: MfeEventMap[K],
    targetOrigin?: string,
    targetWindow?: Window
  ) => boolean
  attachMfePostMessageBridge: (allowedOrigins?: string[]) => () => void
}

/** One protocol version owns one window bus. Callers pass the version from config/mfe-protocol.json. */
export function createMfeBridge(protocolVersion: number): MfeBridge {
  if (!Number.isSafeInteger(protocolVersion) || protocolVersion < 1) {
    throw new Error(`Invalid MFE protocol version: ${protocolVersion}`)
  }
  const busKey = `__WUI_MFE_EVENT_BUS_V${protocolVersion}__`
  const stateKey = `__WUI_MFE_SHARED_STATE_V${protocolVersion}__`

  function getBus(): EventTarget {
    const currentWindow = getWindow()
    if (!currentWindow) return new EventTarget()
    const bus = currentWindow[busKey]
    if (bus instanceof EventTarget) return bus
    const nextBus = new EventTarget()
    currentWindow[busKey] = nextBus
    return nextBus
  }

  function emitMfeEvent<K extends keyof MfeEventMap>(type: K, detail: MfeEventMap[K]) {
    if (!isValidEvent(type, detail)) return false
    getBus().dispatchEvent(new CustomEvent(String(type), { detail }))
    return true
  }

  function onMfeEvent<K extends keyof MfeEventMap>(type: K, handler: (detail: MfeEventMap[K]) => void): () => void {
    const bus = getBus()
    const listener = (event: Event) => {
      const detail = (event as CustomEvent<unknown>).detail
      if (isValidEvent(type, detail)) handler(detail as MfeEventMap[K])
    }
    bus.addEventListener(String(type), listener)
    return () => bus.removeEventListener(String(type), listener)
  }

  function getMfeSharedState(): Record<string, unknown> {
    const currentWindow = getWindow()
    if (!currentWindow) return Object.create(null)
    const state = currentWindow[stateKey]
    if (isRecord(state)) return state
    const nextState = Object.create(null) as Record<string, unknown>
    currentWindow[stateKey] = nextState
    return nextState
  }

  function patchMfeSharedState(patch: Record<string, unknown>, from?: string) {
    if (!isRecord(patch) || !hasSafeKeys(patch)) return false
    const state = getMfeSharedState()
    Object.assign(state, patch)
    return emitMfeEvent('mfe:state', { patch, state: { ...state }, from })
  }

  function emitMfePostMessage<K extends keyof MfeEventMap>(
    type: K,
    detail: MfeEventMap[K],
    targetOrigin?: string,
    targetWindow?: Window
  ) {
    const currentWindow = getWindow()
    if (!currentWindow || !isValidEvent(type, detail) || targetOrigin === '*') return false
    const receiver =
      targetWindow || (currentWindow.parent !== currentWindow ? currentWindow.parent : currentWindow.opener)
    if (!receiver) return false
    const resolvedTargetOrigin = targetOrigin || currentWindow.location.origin
    try {
      if (new URL(resolvedTargetOrigin).origin !== resolvedTargetOrigin) return false
    } catch {
      return false
    }

    receiver.postMessage(
      {
        type: MFE_POST_MESSAGE_TYPE,
        version: protocolVersion,
        event: type,
        detail,
      },
      resolvedTargetOrigin
    )
    return true
  }

  function attachMfePostMessageBridge(allowedOrigins: string[] = []) {
    const currentWindow = getWindow()
    if (!currentWindow) return () => {}
    if (allowedOrigins.includes('*')) {
      throw new Error('MFE postMessage bridge requires exact allowed origins; wildcard is not supported')
    }
    for (const origin of allowedOrigins) {
      try {
        if (new URL(origin).origin !== origin) throw new Error('origin must be an exact URL origin')
      } catch {
        throw new Error('MFE postMessage bridge received an invalid allowed origin: ' + origin)
      }
    }

    const originAllowlist = new Set(allowedOrigins)
    const onMessage = (event: MessageEvent) => {
      const originAllowed = originAllowlist.size
        ? originAllowlist.has(event.origin)
        : event.origin === currentWindow.location.origin
      if (!originAllowed) return

      const data = event.data
      if (
        !isRecord(data) ||
        data.type !== MFE_POST_MESSAGE_TYPE ||
        data.version !== protocolVersion ||
        !isValidEvent(data.event, data.detail)
      ) {
        return
      }

      emitMfeEvent(data.event, data.detail as MfeEventMap[typeof data.event])
    }

    currentWindow.addEventListener('message', onMessage)
    return () => currentWindow.removeEventListener('message', onMessage)
  }

  return {
    protocolVersion,
    postMessageType: MFE_POST_MESSAGE_TYPE,
    parseMfeSharedMessage,
    emitMfeEvent,
    onMfeEvent,
    getMfeSharedState,
    patchMfeSharedState,
    emitMfePostMessage,
    attachMfePostMessageBridge,
  }
}
