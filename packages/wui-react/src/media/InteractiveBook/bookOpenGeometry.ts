import { paperProfile } from './bookBend'

export interface RectLike {
  left: number
  top: number
  width: number
  height: number
}

export interface StageProjectionInput {
  stageRect: RectLike
  viewportRect: RectLike
  perspective: number
  perspectiveOriginX: number
  perspectiveOriginY: number
  pitchDeg: number
  yawDeg?: number
  stageWidth: number
  stageHeight: number
  transformOriginX?: number
  transformOriginY?: number
  transformOriginZ?: number
  translateX?: number
}

interface Point3 {
  x: number
  y: number
  z: number
}

const ZERO_PITCH = 0.05
const DEFAULT_OPEN_TILT_RANGE: readonly [number, number] = [0, 36]

export function resolveOpenTiltRange(range?: readonly [number, number]): readonly [number, number] {
  if (!range || !Number.isFinite(range[0]) || !Number.isFinite(range[1]) || range[0] >= range[1]) {
    return DEFAULT_OPEN_TILT_RANGE
  }
  return range
}

export function clampOpenTilt(value: unknown, range: readonly [number, number] = DEFAULT_OPEN_TILT_RANGE): number {
  const angle = typeof value === 'number' && Number.isFinite(value) ? value : 0
  return Math.min(range[1], Math.max(range[0], angle))
}

export function resolveOpenStackDepth(bookDepth: number): number {
  const depth = Number.isFinite(bookDepth) ? bookDepth : 28
  return Math.min(24, Math.max(10, Math.round(depth * 0.65)))
}

export function interpolateOpenPitch(previewPitch: number, openTilt: number, openness: number): number {
  const open = Math.min(1, Math.max(0, openness))
  return previewPitch * (1 - open) + openTilt * open
}

function readCssNumber(value: string): number {
  const parsed = Number.parseFloat(value)
  return Number.isFinite(parsed) ? parsed : 0
}

function rotateAroundOrigin(point: Point3, origin: Point3, pitchDeg: number, yawDeg: number): Point3 {
  const pitch = (pitchDeg * Math.PI) / 180
  const yaw = (yawDeg * Math.PI) / 180
  const cosP = Math.cos(pitch)
  const sinP = Math.sin(pitch)
  const cosY = Math.cos(yaw)
  const sinY = Math.sin(yaw)
  const x = point.x - origin.x
  const y = point.y - origin.y
  const z = point.z - origin.z
  const yawZ = -x * sinY + z * cosY
  return {
    x: origin.x + x * cosY + z * sinY,
    y: origin.y + y * cosP - yawZ * sinP,
    z: origin.z + y * sinP + yawZ * cosP,
  }
}

function stageOffset(input: StageProjectionInput) {
  return {
    x: input.stageRect.left - input.viewportRect.left,
    y: input.stageRect.top - input.viewportRect.top,
  }
}

function originOf(input: StageProjectionInput): Point3 {
  return {
    x: input.stageWidth * (input.transformOriginX ?? 0.5),
    y: input.stageHeight * (input.transformOriginY ?? 0.5),
    z: input.transformOriginZ ?? 0,
  }
}

function toViewport(input: StageProjectionInput, local: Point3): Point3 {
  const rotated = rotateAroundOrigin(local, originOf(input), input.pitchDeg, input.yawDeg ?? 0)
  const offset = stageOffset(input)
  return {
    x: offset.x + rotated.x + (input.translateX ?? 0),
    y: offset.y + rotated.y,
    z: rotated.z,
  }
}

function projectViewportPoint(input: StageProjectionInput, point: Point3): { x: number; y: number } {
  const perspective = input.perspective || 1800
  const originX = input.viewportRect.width * input.perspectiveOriginX
  const originY = input.viewportRect.height * input.perspectiveOriginY
  const scale = perspective / Math.max(1e-6, perspective - point.z)
  return {
    x: input.viewportRect.left + originX + (point.x - originX) * scale,
    y: input.viewportRect.top + originY + (point.y - originY) * scale,
  }
}

export function projectStagePoint(input: StageProjectionInput & { x: number; y: number }): { x: number; y: number } {
  if (Math.abs(input.pitchDeg) < ZERO_PITCH && Math.abs(input.yawDeg ?? 0) < ZERO_PITCH) {
    return { x: input.stageRect.left + input.x, y: input.stageRect.top + input.y }
  }
  return projectViewportPoint(input, toViewport(input, { x: input.x, y: input.y, z: 0 }))
}

function subtract(a: Point3, b: Point3): Point3 {
  return { x: a.x - b.x, y: a.y - b.y, z: a.z - b.z }
}

function cross(a: Point3, b: Point3): Point3 {
  return { x: a.y * b.z - a.z * b.y, y: a.z * b.x - a.x * b.z, z: a.x * b.y - a.y * b.x }
}

function dot(a: Point3, b: Point3): number {
  return a.x * b.x + a.y * b.y + a.z * b.z
}

export function unprojectStagePoint(input: StageProjectionInput & { clientX: number; clientY: number }): {
  x: number
  y: number
} {
  const linear = {
    x: input.clientX - input.stageRect.left,
    y: input.clientY - input.stageRect.top,
  }
  if (
    input.stageRect.width <= 0 ||
    input.stageRect.height <= 0 ||
    input.viewportRect.width <= 0 ||
    input.viewportRect.height <= 0 ||
    input.stageWidth <= 0 ||
    input.stageHeight <= 0
  ) {
    return linear
  }
  if (Math.abs(input.pitchDeg) < ZERO_PITCH && Math.abs(input.yawDeg ?? 0) < ZERO_PITCH) return linear

  // Intersect the ray from the CSS perspective origin through the pointer
  // with the rotated page, then resolve the hit along its two local axes.
  const origin = toViewport(input, { x: 0, y: 0, z: 0 })
  const axisX = subtract(toViewport(input, { x: input.stageWidth, y: 0, z: 0 }), origin)
  const axisY = subtract(toViewport(input, { x: 0, y: input.stageHeight, z: 0 }), origin)
  const normal = cross(axisX, axisY)
  const perspective = input.perspective || 1800
  const camera = {
    x: input.viewportRect.width * input.perspectiveOriginX,
    y: input.viewportRect.height * input.perspectiveOriginY,
    z: perspective,
  }
  const screen = {
    x: input.clientX - input.viewportRect.left,
    y: input.clientY - input.viewportRect.top,
    z: 0,
  }
  const direction = subtract(screen, camera)
  const denom = dot(normal, direction)
  if (Math.abs(denom) < 1e-8) return linear
  const t = dot(normal, subtract(origin, camera)) / denom
  const hit = {
    x: camera.x + direction.x * t,
    y: camera.y + direction.y * t,
    z: camera.z + direction.z * t,
  }
  const relative = subtract(hit, origin)
  // Rotation preserves the orthogonality and lengths of the axes.
  return {
    x: dot(relative, axisX) / input.stageWidth,
    y: dot(relative, axisY) / input.stageHeight,
  }
}

export function unprojectPointerFromStage(stage: HTMLElement, clientX: number, clientY: number) {
  const rect = stage.getBoundingClientRect()
  const linear = { x: clientX - rect.left, y: clientY - rect.top }
  const wrapper = stage.closest<HTMLElement>('[data-book-preview-surface]')
  const viewport = wrapper?.closest<HTMLElement>('[data-interactive-book-viewport]')
  if (!viewport || !wrapper || rect.width <= 0 || rect.height <= 0) return linear

  const style = getComputedStyle(wrapper)
  const css = (key: string) => readCssNumber(style.getPropertyValue(key))
  const openness = css('--book-openness')
  const side = css('--book-side')
  const pitchDeg = interpolateOpenPitch(css('--book-preview-pitch'), css('--book-open-tilt'), openness)
  const yawDeg = css('--book-preview-yaw') * (1 - openness) * (1 - 2 * side)
  if (Math.abs(pitchDeg) < ZERO_PITCH && Math.abs(yawDeg) < ZERO_PITCH) return linear

  // The stage fills its viewport. The projected bounding box includes the
  // perspective flare at the near corners and cannot serve as a layout box.
  const viewportRect = viewport.getBoundingClientRect()
  if (!viewportRect.width || !viewportRect.height) return linear
  const camera = getComputedStyle(viewport)
  const [originX, originY] = camera.perspectiveOrigin.split(' ').map(Number.parseFloat)
  const single = viewportRect.width === css('--page-width')
  const local = unprojectStagePoint({
    clientX,
    clientY,
    stageRect: viewportRect,
    viewportRect,
    perspective: readCssNumber(camera.perspective) || 1800,
    perspectiveOriginX: Number.isFinite(originX) ? originX / viewportRect.width : 0.5,
    perspectiveOriginY: Number.isFinite(originY) ? originY / viewportRect.height : 0.4,
    pitchDeg,
    yawDeg,
    stageWidth: stage.offsetWidth || viewportRect.width,
    stageHeight: stage.offsetHeight || viewportRect.height,
    transformOriginX: single ? 0.5 : 0.5 + (0.25 - 0.5 * side) * (1 - openness),
    transformOriginZ: -css('--book-depth') / 2,
    translateX: single ? 0 : -0.5 * css('--page-width') * (1 - openness) * (1 - 2 * side),
  })
  const pageWidth = css('--page-width')
  if (pageWidth && Math.abs(Math.sin((css('--book-open-tilt') * Math.PI) / 180)) > 1e-6) {
    const x = local.x / pageWidth - (single ? 0 : 1)
    const lift = css(x < 0 ? '--book-left-rise' : '--book-right-rise')
    local.y += lift * paperProfile(Math.abs(x))
  }
  return local
}
