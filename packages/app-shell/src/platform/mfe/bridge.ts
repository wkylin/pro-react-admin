import mfeProtocol from '../../../../../config/mfe-protocol.json'
import { createMfeBridge, type MfeEventMap } from '@pro-react-admin/platform'

const bridge = createMfeBridge(mfeProtocol.protocolVersion)

export type { MfeEventMap, MfeSharedMessage, MfeToastType } from '@pro-react-admin/platform'

export const MFE_PROTOCOL_VERSION = bridge.protocolVersion
export const MFE_POST_MESSAGE_TYPE = bridge.postMessageType
export const parseMfeSharedMessage = bridge.parseMfeSharedMessage
export const getMfeSharedState = bridge.getMfeSharedState
export const patchMfeSharedState = bridge.patchMfeSharedState
export const attachMfePostMessageBridge = bridge.attachMfePostMessageBridge

export function emitMfeEvent<K extends keyof MfeEventMap>(type: K, detail: MfeEventMap[K]) {
  return bridge.emitMfeEvent(type, detail)
}

export function onMfeEvent<K extends keyof MfeEventMap>(type: K, handler: (detail: MfeEventMap[K]) => void) {
  return bridge.onMfeEvent(type, handler)
}

export function emitMfePostMessage<K extends keyof MfeEventMap>(
  type: K,
  detail: MfeEventMap[K],
  targetOrigin?: string,
  targetWindow?: Window
) {
  return bridge.emitMfePostMessage(type, detail, targetOrigin, targetWindow)
}
