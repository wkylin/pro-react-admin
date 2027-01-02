import type { CSSProperties, ReactNode } from 'react'
import type { ResolvedBookBinding } from './bookStructure'

/** 场景坐标，单位 px。X 向右，Y 向上，Z 朝向镜头。 */
export interface BookVec3 {
  x: number
  y: number
  z: number
}

export interface ClosedBookCanvases {
  front: HTMLCanvasElement
  back: HTMLCanvasElement
  spine: HTMLCanvasElement
}

export interface ClosedBookRecord {
  id: string
  width: number
  height: number
  depth: number
  binding: ResolvedBookBinding
  paperColor: string
  foreEdgeImage?: string
  coverColor: string
  backCoverColor: string
  spineColor: string
  spineJointArtwork?: boolean | 'spine' | 'cover'
  position: BookVec3
  orientation: BookVec3
  pivot: 'center' | 'binding'
  flatSpine: boolean
  immediate: boolean
  enableDrag: boolean
  hidden: boolean
  canvases: ClosedBookCanvases | null
  captureFailed: boolean
  onClick?: () => void
  onOrientationChange?: (orientation: BookVec3) => void
}

export interface ClosedBookCoverRect {
  left: number
  top: number
  width: number
  height: number
}

export interface InteractiveBookSceneProps {
  children?: ReactNode
  className?: string
  style?: CSSProperties
  /** 相机距离，单位 px。默认 1800，与 InteractiveBook 合起封面一致。 */
  cameraDistance?: number
  /** 相机俯仰，单位 deg。正值从上方看向场景。默认 0。 */
  cameraPitch?: number
  /** 相机水平转角，单位 deg。默认 0，从场景正面看。 */
  cameraYaw?: number
  /**
   * 指针事件的监听根节点。传入后场景画布不再拦截指针，
   * 由该节点在捕获阶段把点中的书交给场景，其余手势留给调用方。
   */
  interactionRoot?: { current: HTMLElement | null }
}

export function finiteAxis(value: number | undefined, fallback: number) {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback
}

export function resolveBookOrientation(
  orientation: Partial<BookVec3> | undefined,
  tilt: number | undefined,
  rotation: number | undefined
): BookVec3 {
  if (orientation) {
    return {
      x: finiteAxis(orientation.x, 0),
      y: finiteAxis(orientation.y, 0),
      z: finiteAxis(orientation.z, 0),
    }
  }
  return {
    x: finiteAxis(tilt, 4),
    y: -finiteAxis(rotation, 24),
    z: 0,
  }
}

export function resolveBookPosition(position: Partial<BookVec3> | undefined): BookVec3 {
  return {
    x: finiteAxis(position?.x, 0),
    y: finiteAxis(position?.y, 0),
    z: finiteAxis(position?.z, 0),
  }
}
