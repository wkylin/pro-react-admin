import { Canvas, useFrame, useThree } from '@react-three/fiber'
import {
  Component,
  memo,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
  type RefObject,
} from 'react'
import {
  BufferGeometry,
  BoxGeometry,
  CanvasTexture,
  Color,
  CylinderGeometry,
  DoubleSide,
  ExtrudeGeometry,
  Float32BufferAttribute,
  MeshBasicMaterial,
  MeshStandardMaterial,
  PerspectiveCamera,
  Shape,
  ShapeGeometry,
  SRGBColorSpace,
  type Group,
} from 'three'
import styles from './hardcoverScene.module.less'
import type { ResolvedBookBinding, ResolvedBookRibbon } from './bookStructure'
import { createRibbonOutline, getRibbonGradientLine, RIBBON_HEAD, RIBBON_TAIL } from './ribbonGeometry'

const DEG = Math.PI / 180
const CAMERA_DISTANCE = 1800
const JACKET_CLEARANCE = 0.35

/** Shortest equivalent rotation, used when settling after an unrestricted drag. */
export function shortestAngleDelta(target: number, current: number) {
  const fullTurn = 2 * Math.PI
  return ((((target - current + Math.PI) % fullTurn) + fullTurn) % fullTurn) - Math.PI
}

function makeRibbonTexture(ribbon: ResolvedBookRibbon, height: number) {
  if (!ribbon.gradient) return null
  const canvasWidth = ribbon.width + 20
  const canvasHeight = height + RIBBON_HEAD + RIBBON_TAIL
  const canvas = document.createElement('canvas')
  canvas.width = canvasWidth * 2
  canvas.height = canvasHeight * 2
  const context = canvas.getContext('2d')
  if (!context) return null
  context.scale(2, 2)
  const { x1, y1, x2, y2 } = getRibbonGradientLine(height, ribbon.width, ribbon.gradient.angle)
  const gradient = context.createLinearGradient(x1, y1 + RIBBON_HEAD, x2, y2 + RIBBON_HEAD)
  ribbon.gradient.colors.forEach((color, index, colors) => gradient.addColorStop(index / (colors.length - 1), color))
  context.fillStyle = gradient
  context.fillRect(0, 0, canvasWidth, canvasHeight)
  const texture = new CanvasTexture(canvas)
  texture.colorSpace = SRGBColorSpace
  return texture
}

function getBindingLeft(width: number, binding: ResolvedBookBinding) {
  return -width / 2 - binding.jointWidth / 2 + binding.spineShoulder - binding.spineBow + binding.spineWall
}

function getBindingInset(z: number, halfDepth: number, curve: number) {
  const ratio = Math.min(1, Math.abs(z) / halfDepth)
  return curve * (1 - Math.sqrt(1 - ratio * ratio))
}

export interface HardcoverSnapshot {
  src: string
  width: number
  height: number
  left: number
  top: number
}

interface HardcoverSceneProps {
  width: number
  height: number
  depth: number
  binding: ResolvedBookBinding
  paperColor: string
  foreEdgeImage?: string
  viewportWidth: number
  front: ReactNode
  back: ReactNode
  spine: ReactNode
  coverColor: string
  backCoverColor: string
  spineColor: string
  spineJointArtwork?: boolean | 'spine' | 'cover'
  jacket?: {
    front: ReactNode
    back: ReactNode
    spine: ReactNode
    color: string
    frontFlapBackground?: string
    backFlapBackground?: string
    flapWidth: number
    height: number
    top: number
  }
  active: boolean
  pitch: number
  yaw: number
  /** Side roll in degrees. Defaults to 0. */
  roll?: number
  dragging?: boolean
  captureBackCover?: boolean
  captureFrontCover?: boolean
  snapshotRequest?: number
  textureKey: string
  /** Bumped after jacket geometry settles; re-cuts the DOM texture without lagging the drag. */
  jacketTextureRevision?: number
  turningToFront?: boolean
  frontYaw?: number
  /** Closed-preview camera distance in px. Defaults to 1800. */
  cameraDistance?: number
  flatSpine?: boolean
  pivot?: 'center' | 'binding'
  onTurnComplete?: () => void
  onPending?: () => void
  onReady?: (snapshot?: HardcoverSnapshot) => void
  onFailure?: () => void
}

class CanvasFallback extends Component<{ children: ReactNode; onFailure: () => void }, { failed: boolean }> {
  state = { failed: false }

  static getDerivedStateFromError() {
    return { failed: true }
  }

  componentDidCatch() {
    this.props.onFailure()
  }

  render() {
    return this.state.failed ? null : this.props.children
  }
}

function ContextLossFallback({ onFailure }: { onFailure: () => void }) {
  const renderer = useThree((state) => state.gl)
  const onFailureRef = useRef(onFailure)
  onFailureRef.current = onFailure
  useEffect(() => {
    const canvas = renderer.domElement
    const handleContextLost = (event: Event) => {
      event.preventDefault()
      onFailureRef.current()
    }
    canvas.addEventListener('webglcontextlost', handleContextLost)
    return () => canvas.removeEventListener('webglcontextlost', handleContextLost)
  }, [renderer])
  return null
}

function SceneReady({
  onReady,
  captureSide,
  width,
  height,
  viewportWidth,
  bleed,
  revision,
  snapshotRequest,
  modelRef,
}: {
  onReady: (snapshot?: HardcoverSnapshot) => void
  captureSide?: 'front' | 'back'
  width: number
  height: number
  viewportWidth: number
  bleed: number
  revision: object
  snapshotRequest: number
  modelRef: RefObject<Group | null>
}) {
  const captureKey = useMemo(
    () => ({ captureSide, width, height, viewportWidth, bleed, revision, snapshotRequest }),
    [captureSide, width, height, viewportWidth, bleed, revision, snapshotRequest]
  )
  const invalidate = useThree((state) => state.invalidate)
  // The prepared scene uses demand rendering. A new snapshot request can leave
  // every mesh property unchanged, so explicitly schedule its capture frame.
  useEffect(() => invalidate(), [captureKey, invalidate])
  const reported = useRef<object | null>(null)
  const generation = useRef(0)
  const frame = useRef(0)
  const onReadyRef = useRef(onReady)
  onReadyRef.current = onReady
  useFrame(({ gl, scene, camera }) => {
    if (reported.current === captureKey) return
    reported.current = captureKey
    const token = ++generation.current
    cancelAnimationFrame(frame.current)
    const notify = (snapshot?: HardcoverSnapshot) => {
      if (token !== generation.current) return
      frame.current = requestAnimationFrame(() => onReadyRef.current(snapshot))
    }
    if (!captureSide) {
      notify()
      return
    }
    const model = modelRef.current
    if (!model) {
      notify()
      return
    }
    // Capture the canonical flat board, including after edits at a rotated viewing angle.
    // Restore the user's pose before R3F paints the visible frame.
    // Preserve Euler axes as well as orientation: quaternion restoration can rewrite
    // a back-facing pose as X/Z = PI, which changes the per-axis preview animation.
    const rotation = model.rotation.clone()
    const position = model.position.clone()
    let snapshot: HardcoverSnapshot
    try {
      model.rotation.set(0, captureSide === 'back' ? Math.PI : 0, 0)
      model.position.set(0, 0, 0)
      gl.render(scene, camera)
      snapshot = {
        src: gl.domElement.toDataURL(),
        width: viewportWidth,
        height: height + 2 * bleed,
        left: (width - viewportWidth) / 2,
        top: -bleed,
      }
    } catch {
      notify()
      return
    } finally {
      model.rotation.copy(rotation)
      model.position.copy(position)
    }
    const image = new Image()
    image.src = snapshot.src
    void image.decode().then(
      () => notify(snapshot),
      () => notify()
    )
  })
  useEffect(
    () => () => {
      generation.current++
      cancelAnimationFrame(frame.current)
    },
    []
  )
  return null
}

export function makePageTexture(vertical: boolean, paperColor: string, artwork?: HTMLImageElement) {
  const canvas = document.createElement('canvas')
  canvas.width = artwork && !vertical ? 1024 : 128
  canvas.height = artwork && vertical ? 1024 : 128
  const context = canvas.getContext('2d')!
  context.fillStyle = paperColor
  context.fillRect(0, 0, canvas.width, canvas.height)
  if (artwork) {
    if (!vertical) {
      context.translate(0, canvas.height)
      context.rotate(-Math.PI / 2)
    }
    context.drawImage(artwork, 0, 0, 128, 1024)
    if (!vertical) context.setTransform(1, 0, 0, 1, 0, 0)
    context.globalAlpha = 0.68
  }
  for (let position = 0; position < 128; position += artwork ? 8 : 4) {
    context.fillStyle = artwork ? '#342719' : position % 16 === 0 ? '#cfcac0' : '#e1ddd4'
    if (vertical) context.fillRect(position, 0, artwork ? 2 : 1, canvas.height)
    else context.fillRect(0, position, canvas.width, artwork ? 2 : 1)
    if (artwork) {
      context.fillStyle = '#fff1d4'
      if (vertical) context.fillRect(position + 2, 0, 1, canvas.height)
      else context.fillRect(0, position + 2, canvas.width, 1)
    }
  }
  const texture = new CanvasTexture(canvas)
  texture.colorSpace = SRGBColorSpace
  return texture
}

function useCanvasTexture(canvas: HTMLCanvasElement | null) {
  const texture = useMemo(() => {
    if (!canvas) return null
    const next = new CanvasTexture(canvas)
    next.colorSpace = SRGBColorSpace
    next.anisotropy = 8
    return next
  }, [canvas])
  useEffect(() => () => texture?.dispose(), [texture])
  return texture
}

export function makeCaseGeometry(
  width: number,
  height: number,
  depth: number,
  binding: ResolvedBookBinding,
  coverColor: string,
  backCoverColor: string,
  spineColor: string,
  jacketFlapWidth?: number,
  jacketHeight?: number,
  spineJointArtwork: boolean | 'spine' | 'cover' = false,
  texturedFlaps: { front: boolean; back: boolean } = { front: false, back: false }
) {
  const jacket = jacketFlapWidth !== undefined
  const { boardThickness, jointWidth, spineBow } = binding
  const overhang = binding.overhang
  const bindingCurve = jacket ? Math.max(0, spineBow - 0.18) : binding.bindingCurve
  const left = -width / 2 - jointWidth / 2
  const shoulder = left + binding.spineShoulder - (jacket ? 0.5 : 0)
  const innerLeft = jacket ? shoulder - spineBow + 0.18 : getBindingLeft(width, binding)
  const right = width / 2 + overhang + (jacket ? JACKET_CLEARANCE + 0.25 : 0)
  const frontOuter = depth / 2 + boardThickness + (jacket ? 0.65 : 0)
  const frontInner = jacket ? frontOuter - 0.18 : depth / 2
  const backInner = -frontInner
  const backOuter = -frontOuter
  const shellHeight = jacket ? (jacketHeight ?? height + 2 * overhang) : height + 2 * overhang
  const flapInner = depth / 2 - JACKET_CLEARANCE - 0.3
  const flapLeft = right - width * (jacketFlapWidth ?? 0)
  const outline = new Shape()
  outline.moveTo(shoulder, frontOuter)
  // A recessed flexible joint separates the spine from each hard board.
  if (!jacket) {
    outline.lineTo(shoulder + 1, frontOuter - 0.35)
    outline.lineTo(shoulder + jointWidth - 1, frontOuter - 0.65)
    outline.lineTo(shoulder + jointWidth + 1, frontOuter)
  }
  if (jacket) {
    // Continue around the board's thickness, then return across its inner face.
    outline.lineTo(right - 0.6, frontOuter)
    outline.quadraticCurveTo(right, frontOuter, right, frontOuter - 0.6)
    outline.lineTo(right, flapInner + 0.6)
    outline.quadraticCurveTo(right, flapInner, right - 0.6, flapInner)
    outline.lineTo(flapLeft, flapInner)
    outline.lineTo(flapLeft, flapInner + 0.18)
    outline.lineTo(right - 0.6, flapInner + 0.18)
    outline.quadraticCurveTo(right - 0.18, flapInner + 0.18, right - 0.18, flapInner + 0.6)
    outline.lineTo(right - 0.18, frontInner - 0.6)
    outline.quadraticCurveTo(right - 0.18, frontInner, right - 0.6, frontInner)
  } else {
    outline.lineTo(right, frontOuter)
    outline.lineTo(right, frontInner)
  }
  outline.lineTo(innerLeft + bindingCurve, frontInner)
  if (bindingCurve > 0)
    outline.absellipse(innerLeft + bindingCurve, 0, bindingCurve, frontInner, Math.PI / 2, (3 * Math.PI) / 2)
  else outline.lineTo(innerLeft, backInner)
  if (jacket) {
    outline.lineTo(right - 0.6, backInner)
    outline.quadraticCurveTo(right - 0.18, backInner, right - 0.18, backInner + 0.6)
    outline.lineTo(right - 0.18, -flapInner - 0.6)
    outline.quadraticCurveTo(right - 0.18, -flapInner - 0.18, right - 0.6, -flapInner - 0.18)
    outline.lineTo(flapLeft, -flapInner - 0.18)
    outline.lineTo(flapLeft, -flapInner)
    outline.lineTo(right - 0.6, -flapInner)
    outline.quadraticCurveTo(right, -flapInner, right, -flapInner - 0.6)
    outline.lineTo(right, backOuter + 0.6)
    outline.quadraticCurveTo(right, backOuter, right - 0.6, backOuter)
  } else {
    outline.lineTo(right, backInner)
    outline.lineTo(right, backOuter)
  }
  if (!jacket) {
    outline.lineTo(shoulder + jointWidth + 1, backOuter)
    outline.lineTo(shoulder + jointWidth - 1, backOuter + 0.65)
    outline.lineTo(shoulder + 1, backOuter + 0.35)
  }
  outline.lineTo(shoulder, backOuter)
  if (spineBow > 0) outline.absellipse(shoulder, 0, spineBow, frontOuter, -Math.PI / 2, (-3 * Math.PI) / 2, true)
  else outline.lineTo(shoulder, frontOuter)
  outline.closePath()
  const mesh = new ExtrudeGeometry(outline, {
    depth: shellHeight,
    /* Square board edges: the bevel rolled the case at the four corners and the
       edge colour showed there as a step against the cover art. */
    bevelEnabled: false,
    bevelThickness: 0,
    bevelSize: 0,
    bevelSegments: 1,
    curveSegments: 24,
    steps: 1,
  })
  mesh.rotateX(Math.PI / 2)
  mesh.translate(0, shellHeight / 2, 0)
  const positions = mesh.getAttribute('position')
  const uvs = mesh.getAttribute('uv')
  const surfaceNormals = mesh.getAttribute('normal')
  // Without a bevel the front/back faces sit exactly on the outer plane.
  const outerZ = frontOuter
  const sideGroups = mesh.groups.filter((group) => group.materialIndex === 1)
  mesh.clearGroups()
  let groupStart = 0
  let currentSurface = -1
  for (let start = 0; start < positions.count; start += 3) {
    const onPlane = (axis: 'x' | 'z', coordinate: number) =>
      [0, 1, 2].every(
        (offset) =>
          Math.abs((axis === 'x' ? positions.getX(start + offset) : positions.getZ(start + offset)) - coordinate) < 0.01
      )
    const isSide = sideGroups.some((group) => start >= group.start && start < group.start + group.count)
    const onSpine =
      [0, 1, 2].every((offset) => positions.getX(start + offset) <= shoulder + 0.1) &&
      [0, 1, 2].some((offset) => surfaceNormals.getX(start + offset) < -0.01)
    // The recessed front/back joint is a separate sloped surface. It can reuse the spine's artwork
    // without changing the plain board edges or any book that leaves this option off.
    const onJoint =
      Boolean(spineJointArtwork) &&
      !jacket &&
      isSide &&
      [0, 1, 2].every(
        (offset) =>
          positions.getX(start + offset) >= shoulder - 0.1 &&
          positions.getX(start + offset) <= shoulder + jointWidth + 1.1
      ) &&
      [0, 1, 2].every((offset) => Math.abs(positions.getZ(start + offset)) >= depth / 2 - 2) &&
      [0, 1, 2].some((offset) => Math.abs(surfaceNormals.getZ(start + offset)) > 0.1)
    // A jacket folds around each board edge, never across the paper block.
    const onJacketFold =
      jacket &&
      isSide &&
      [0, 1, 2].every((offset) => positions.getX(start + offset) >= right - 0.7) &&
      [0, 1, 2].every((offset) => Math.abs(positions.getZ(start + offset)) >= flapInner - 0.25)
    const foldSide = onJacketFold ? (positions.getZ(start) >= 0 ? 4 : 5) : 0
    // The folded-in paper and its cut edge use the corresponding flap artwork.
    const onFlap =
      jacket &&
      [0, 1, 2].every((offset) => positions.getX(start + offset) >= flapLeft - 0.1) &&
      [0, 1, 2].every((offset) => Math.abs(positions.getZ(start + offset)) >= flapInner - 0.25) &&
      [0, 1, 2].every((offset) => Math.abs(positions.getZ(start + offset)) <= flapInner + 0.25)
    const flapSide = onFlap
      ? positions.getZ(start) >= 0
        ? texturedFlaps.front
          ? 6
          : 0
        : texturedFlaps.back
          ? 7
          : 0
      : 0
    const surface =
      flapSide ||
      (!isSide ? 0 : onPlane('z', outerZ) ? 1 : onPlane('z', -outerZ) ? 2 : onSpine ? 3 : onJoint ? 4 : foldSide)
    if (surface !== currentSurface) {
      if (currentSurface >= 0) mesh.addGroup(groupStart, start - groupStart, currentSurface)
      groupStart = start
      currentSurface = surface
    }
    if (surface === 0) continue
    for (let offset = 0; offset < 3; offset += 1) {
      const vertex = start + offset
      const x = positions.getX(vertex)
      const y = positions.getY(vertex)
      const z = positions.getZ(vertex)
      const u =
        surface === 1
          ? (x - left) / (right - left)
          : surface === 2
            ? (right - x) / (right - left)
            : surface === 6 || surface === 7
              ? (surface === 6 ? right - x : x - flapLeft) / (right - flapLeft)
              : jacket && surface === 4
                ? 0.99
                : jacket && surface === 5
                  ? 0.01
                  : surface === 4
                    ? spineJointArtwork === 'cover'
                      ? Math.max(0, Math.min(1, (x - left) / (right - left)))
                      : Math.max(0, Math.min(1, (x - shoulder) / (jointWidth + 1)))
                    : Math.max(0, Math.min(1, (z + outerZ) / (2 * outerZ)))
      uvs.setXY(vertex, u, (y + shellHeight / 2) / shellHeight)
    }
  }
  mesh.addGroup(groupStart, positions.count - groupStart, currentSurface)
  uvs.needsUpdate = true
  mesh.computeVertexNormals()
  const normals = mesh.getAttribute('normal')
  for (const group of mesh.groups) {
    if (group.materialIndex !== 3) continue
    for (let vertex = group.start; vertex < group.start + group.count; vertex += 1) {
      const x = positions.getX(vertex)
      const z = positions.getZ(vertex)
      const normalX = spineBow > 0 ? (x - shoulder) / spineBow ** 2 : -1
      const normalZ = spineBow > 0 ? z / outerZ ** 2 : 0
      const length = Math.hypot(normalX, normalZ) || 1
      normals.setXYZ(vertex, normalX / length, 0, normalZ / length)
    }
  }
  normals.needsUpdate = true
  const frontBoardColor = new Color(coverColor)
  const backBoardColor = new Color(backCoverColor)
  const bindingColor = new Color(spineColor)
  const vertexColor = new Color()
  const hingeWidth = jointWidth
  const colors = new Float32Array(positions.count * 3)
  for (let vertex = 0; vertex < positions.count; vertex += 1) {
    const blend = Math.min(1, Math.max(0, (positions.getX(vertex) - shoulder) / hingeWidth))
    vertexColor.copy(bindingColor).lerp(positions.getZ(vertex) >= 0 ? frontBoardColor : backBoardColor, blend)
    colors[vertex * 3] = vertexColor.r
    colors[vertex * 3 + 1] = vertexColor.g
    colors[vertex * 3 + 2] = vertexColor.b
  }
  mesh.setAttribute('color', new Float32BufferAttribute(colors, 3))
  return mesh
}

function makeHeadbands(width: number, height: number, depth: number, binding: ResolvedBookBinding) {
  if (!binding.headband) return null
  const positions: number[] = []
  const normals: number[] = []
  const colors: number[] = []
  const left = getBindingLeft(width, binding) + 2
  const threads = [new Color(binding.headband.color), new Color(binding.headband.secondaryColor)]
  for (const end of [-1, 1]) {
    for (let index = 0; index < 24; index++) {
      const z = ((index + 0.5) / 24 - 0.5) * (depth - 1.5)
      const cylinder = new CylinderGeometry(1.05, 1.05, (depth - 1.5) / 24 + 0.05, 6)
      const thread = cylinder.toNonIndexed()
      cylinder.dispose()
      thread.rotateX(Math.PI / 2)
      thread.translate(
        left + getBindingInset(z, depth / 2, binding.bindingCurve) + 0.8,
        end * (height / 2 - binding.paperInset),
        z
      )
      positions.push(...thread.getAttribute('position').array)
      normals.push(...thread.getAttribute('normal').array)
      const color = threads[index % 2]
      for (let vertex = 0; vertex < thread.getAttribute('position').count; vertex++)
        colors.push(color.r, color.g, color.b)
      thread.dispose()
    }
  }
  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3))
  geometry.setAttribute('normal', new Float32BufferAttribute(normals, 3))
  geometry.setAttribute('color', new Float32BufferAttribute(colors, 3))
  return geometry
}

function HardcoverModelView({
  groupRef,
  width,
  height,
  depth,
  binding,
  paperColor,
  foreEdgeImage,
  coverColor,
  backCoverColor,
  spineColor,
  spineJointArtwork,
  frontCanvas,
  backCanvas,
  spineCanvas,
  jacketCanvases,
  jacketHeightLive,
  jacketTopLive,
  pitch,
  yaw,
  roll = 0,
  dragging,
  immediate = false,
  flatSpine = false,
  pivot = 'center',
  cameraDistance = CAMERA_DISTANCE,
  liveOrientation,
  turningToFront,
  frontYaw,
  onTurnComplete,
}: Pick<
  HardcoverSceneProps,
  | 'width'
  | 'height'
  | 'depth'
  | 'binding'
  | 'paperColor'
  | 'foreEdgeImage'
  | 'coverColor'
  | 'backCoverColor'
  | 'spineColor'
  | 'spineJointArtwork'
  | 'pitch'
  | 'yaw'
  | 'dragging'
  | 'turningToFront'
  | 'frontYaw'
  | 'onTurnComplete'
> & {
  roll?: number
  immediate?: boolean
  flatSpine?: boolean
  pivot?: 'center' | 'binding'
  cameraDistance?: number
  liveOrientation?: RefObject<{ x: number; y: number; z: number } | null>
  groupRef: RefObject<Group | null>
  frontCanvas: HTMLCanvasElement | null
  backCanvas: HTMLCanvasElement | null
  spineCanvas: HTMLCanvasElement | null
  jacketHeightLive?: number
  jacketTopLive?: number
  jacketCanvases?: {
    front: HTMLCanvasElement
    back: HTMLCanvasElement
    spine: HTMLCanvasElement
    frontFlap: HTMLCanvasElement
    backFlap: HTMLCanvasElement
    frontFlapCustom: boolean
    backFlapCustom: boolean
    color: string
    flapWidth: number
    height: number
    top: number
  }
}) {
  const initializedRef = useRef(false)
  const turnRef = useRef<{ start: number; from: number; to: number } | null>(null)
  const completedRef = useRef(false)
  const onTurnCompleteRef = useRef(onTurnComplete)
  onTurnCompleteRef.current = onTurnComplete
  const { invalidate } = useThree()
  const frontTexture = useCanvasTexture(frontCanvas)
  const backTexture = useCanvasTexture(backCanvas)
  const spineTexture = useCanvasTexture(spineCanvas)
  const { boardThickness, overhang, bindingCurve, paperInset, ribbon, jointWidth } = binding
  const [foreEdgeArtwork, setForeEdgeArtwork] = useState<{ src: string; image: HTMLImageElement } | null>(null)
  useEffect(() => {
    if (!foreEdgeImage) return
    let active = true
    const image = new Image()
    image.crossOrigin = 'anonymous'
    image.onload = () => {
      if (active) setForeEdgeArtwork({ src: foreEdgeImage, image })
    }
    image.onerror = () => {
      if (active) setForeEdgeArtwork(null)
    }
    image.src = foreEdgeImage
    return () => {
      active = false
      image.onload = null
      image.onerror = null
    }
  }, [foreEdgeImage])
  const artwork = foreEdgeArtwork && foreEdgeArtwork.src === foreEdgeImage ? foreEdgeArtwork.image : undefined
  const foreedgeTexture = useMemo(() => makePageTexture(true, paperColor, artwork), [paperColor, artwork])
  const headTexture = useMemo(() => makePageTexture(false, paperColor, artwork), [paperColor, artwork])
  useEffect(() => () => foreedgeTexture.dispose(), [foreedgeTexture])
  useEffect(() => () => headTexture.dispose(), [headTexture])
  useEffect(() => invalidate(), [foreedgeTexture, headTexture, invalidate])

  const geometry = useMemo(
    () =>
      makeCaseGeometry(
        width,
        height,
        depth,
        binding,
        coverColor,
        backCoverColor,
        spineColor,
        undefined,
        undefined,
        spineJointArtwork
      ),
    [width, height, depth, binding, coverColor, backCoverColor, spineColor, spineJointArtwork]
  )
  useEffect(() => () => geometry.dispose(), [geometry])

  const coverMaterials = useMemo(
    () => [
      new MeshStandardMaterial({ vertexColors: true, roughness: 0.82, metalness: 0.02, side: DoubleSide }),
      new MeshBasicMaterial({
        map: frontTexture,
        color: frontTexture ? '#fff' : coverColor,
        toneMapped: false,
        side: DoubleSide,
      }),
      new MeshBasicMaterial({
        map: backTexture,
        color: backTexture ? '#fff' : coverColor,
        toneMapped: false,
        side: DoubleSide,
      }),
      flatSpine
        ? new MeshBasicMaterial({
            map: spineTexture,
            color: spineTexture ? '#fff' : coverColor,
            toneMapped: false,
            side: DoubleSide,
          })
        : new MeshStandardMaterial({
            map: spineTexture,
            color: spineTexture ? '#fff' : coverColor,
            roughness: 0.92,
            metalness: 0,
            side: DoubleSide,
          }),
      flatSpine
        ? new MeshBasicMaterial({
            map: spineJointArtwork === 'cover' ? frontTexture : spineTexture,
            color:
              spineJointArtwork === 'cover' ? (frontTexture ? '#fff' : coverColor) : spineTexture ? '#fff' : spineColor,
            toneMapped: false,
            side: DoubleSide,
          })
        : new MeshStandardMaterial({
            map: spineJointArtwork === 'cover' ? frontTexture : spineTexture,
            color:
              spineJointArtwork === 'cover' ? (frontTexture ? '#fff' : coverColor) : spineTexture ? '#fff' : spineColor,
            roughness: 0.92,
            side: DoubleSide,
          }),
    ],
    [coverColor, spineColor, frontTexture, backTexture, spineTexture, spineJointArtwork, flatSpine]
  )
  useEffect(() => () => coverMaterials.forEach((material) => material.dispose()), [coverMaterials])

  const paperMaterials = useMemo(
    () => [
      new MeshBasicMaterial({ map: foreedgeTexture, toneMapped: false }),
      new MeshBasicMaterial({ color: paperColor, toneMapped: false }),
      new MeshBasicMaterial({ map: headTexture, toneMapped: false }),
      new MeshBasicMaterial({ map: headTexture, toneMapped: false }),
      new MeshBasicMaterial({ color: paperColor, toneMapped: false }),
      new MeshBasicMaterial({ color: paperColor, toneMapped: false }),
    ],
    [foreedgeTexture, headTexture, paperColor]
  )
  useEffect(() => () => paperMaterials.forEach((material) => material.dispose()), [paperMaterials])

  const jacketFrontTexture = useCanvasTexture(jacketCanvases?.front ?? null)
  const jacketBackTexture = useCanvasTexture(jacketCanvases?.back ?? null)
  const jacketSpineTexture = useCanvasTexture(jacketCanvases?.spine ?? null)
  const jacketFrontFlapTexture = useCanvasTexture(jacketCanvases?.frontFlap ?? null)
  const jacketBackFlapTexture = useCanvasTexture(jacketCanvases?.backFlap ?? null)
  /* The jacket shell follows the live layout immediately; only its printed
     texture waits for the settled capture. */
  const jacketShellHeight = jacketHeightLive ?? jacketCanvases?.height
  const jacketShellTop = jacketTopLive ?? jacketCanvases?.top
  const jacketGeometry = useMemo(
    () =>
      jacketCanvases
        ? makeCaseGeometry(
            width,
            height,
            depth,
            binding,
            jacketCanvases.color,
            jacketCanvases.color,
            jacketCanvases.color,
            jacketCanvases.flapWidth,
            jacketShellHeight,
            false,
            { front: jacketCanvases.frontFlapCustom, back: jacketCanvases.backFlapCustom }
          )
        : null,
    [width, height, depth, binding, jacketCanvases, jacketShellHeight]
  )
  useEffect(() => () => jacketGeometry?.dispose(), [jacketGeometry])
  const jacketMaterials = useMemo(
    () => [
      new MeshStandardMaterial({ vertexColors: true, roughness: 1, side: DoubleSide }),
      new MeshBasicMaterial({ map: jacketFrontTexture, toneMapped: false, side: DoubleSide }),
      new MeshBasicMaterial({ map: jacketBackTexture, toneMapped: false, side: DoubleSide }),
      new MeshStandardMaterial({ map: jacketSpineTexture, roughness: 1, side: DoubleSide }),
      new MeshBasicMaterial({ map: jacketFrontTexture, toneMapped: false, side: DoubleSide }),
      new MeshBasicMaterial({ map: jacketBackTexture, toneMapped: false, side: DoubleSide }),
      new MeshBasicMaterial({ map: jacketFrontFlapTexture, toneMapped: false, side: DoubleSide }),
      new MeshBasicMaterial({ map: jacketBackFlapTexture, toneMapped: false, side: DoubleSide }),
    ],
    [jacketFrontTexture, jacketBackTexture, jacketSpineTexture, jacketFrontFlapTexture, jacketBackFlapTexture]
  )
  useEffect(() => () => jacketMaterials.forEach((material) => material.dispose()), [jacketMaterials])

  const targetPitch = -pitch * DEG
  const targetYaw = yaw * DEG
  const targetRoll = roll * DEG
  useEffect(() => {
    const group = groupRef.current
    if (!group) return
    if (!initializedRef.current) {
      group.rotation.set(targetPitch, targetYaw, targetRoll, 'XYZ')
      initializedRef.current = true
    }
    invalidate()
  }, [targetPitch, targetYaw, targetRoll, invalidate, groupRef])

  useEffect(() => {
    if (!turningToFront) {
      turnRef.current = null
      completedRef.current = false
      return
    }
    const group = groupRef.current
    if (!group) return
    const from = group.rotation.y
    const fullTurn = 2 * Math.PI
    const target = (frontYaw ?? 0) * DEG
    const to = from + ((((target - from) % fullTurn) + fullTurn) % fullTurn)
    turnRef.current = { start: performance.now(), from, to }
    completedRef.current = false
    invalidate()
  }, [turningToFront, frontYaw, invalidate, groupRef])

  useFrame((state, delta) => {
    const group = groupRef.current
    if (!group) return
    const turn = turnRef.current
    if (turn) {
      const progress = Math.min(1, (performance.now() - turn.start) / 850)
      const eased = 1 - (1 - progress) ** 3
      group.rotation.y = turn.from + (turn.to - turn.from) * eased
      group.rotation.x += shortestAngleDelta(targetPitch, group.rotation.x) * Math.min(1, delta * 12)
      group.position.y = 8 * Math.sin(Math.PI * progress)
      if (progress < 1) state.invalidate()
      else if (!completedRef.current) {
        completedRef.current = true
        onTurnCompleteRef.current?.()
      }
      return
    }
    // A demand-rendered scene can resume after seconds of idle time.
    // Treat that first frame as an animation frame, not time to skip through.
    const live = liveOrientation?.current
    const livePitch = live ? -live.x * DEG : targetPitch
    const liveYaw = live ? live.y * DEG : targetYaw
    const liveRoll = live ? live.z * DEG : targetRoll
    const snap = dragging || immediate || Boolean(live)
    const factor = snap ? 1 : 1 - Math.exp(-6 * Math.min(delta, 1 / 30))
    const pitchDelta = snap ? livePitch - group.rotation.x : shortestAngleDelta(livePitch, group.rotation.x)
    const yawDelta = snap ? liveYaw - group.rotation.y : shortestAngleDelta(liveYaw, group.rotation.y)
    const rollDelta = snap ? liveRoll - group.rotation.z : shortestAngleDelta(liveRoll, group.rotation.z)
    group.rotation.x += pitchDelta * factor
    group.rotation.y += yawDelta * factor
    group.rotation.z += rollDelta * factor
    group.position.y = 0
    if (Math.abs(pitchDelta) > 0.001 || Math.abs(yawDelta) > 0.001 || Math.abs(rollDelta) > 0.001) state.invalidate()
  })

  const innerLeft = getBindingLeft(width, binding) + 2
  const right = width / 2 + overhang
  const paperWidth = width / 2 - paperInset - innerLeft
  const paperCenter = (innerLeft + right - overhang - paperInset) / 2
  const paperGeometry = useMemo(() => {
    const mesh = new BoxGeometry(paperWidth, height - 2 * paperInset, depth - 0.8, 1, 1, 32)
    const positions = mesh.getAttribute('position')
    for (let vertex = 0; vertex < positions.count; vertex += 1) {
      if (Math.abs(positions.getX(vertex) + paperWidth / 2) > 0.001) continue
      // The rounded text block sits inside the case with a hollow at the spine.
      positions.setX(vertex, -paperWidth / 2 + getBindingInset(positions.getZ(vertex), depth / 2, bindingCurve) - 0.3)
    }
    positions.needsUpdate = true
    mesh.computeVertexNormals()
    mesh.computeBoundingSphere()
    return mesh
  }, [paperWidth, height, depth, paperInset, bindingCurve])
  useEffect(() => () => paperGeometry.dispose(), [paperGeometry])

  const headbandGeometry = useMemo(() => makeHeadbands(width, height, depth, binding), [width, height, depth, binding])
  useEffect(() => () => headbandGeometry?.dispose(), [headbandGeometry])
  const ribbonGeometry = useMemo(() => {
    if (!ribbon) return null
    const shape = new Shape()
    const offset = ribbon.width / 2 + 2
    for (const command of createRibbonOutline(height, ribbon.width)) {
      if (command[0] === 'M') shape.moveTo(command[1] - offset, height / 2 - command[2])
      else if (command[0] === 'L') shape.lineTo(command[1] - offset, height / 2 - command[2])
      else if (command[0] === 'C')
        shape.bezierCurveTo(
          command[1] - offset,
          height / 2 - command[2],
          command[3] - offset,
          height / 2 - command[4],
          command[5] - offset,
          height / 2 - command[6]
        )
      else shape.closePath()
    }
    const geometry = new ShapeGeometry(shape)
    const positions = geometry.getAttribute('position')
    const uv = geometry.getAttribute('uv')
    for (let vertex = 0; vertex < positions.count; vertex++) {
      uv.setXY(
        vertex,
        (positions.getX(vertex) + offset) / (ribbon.width + 20),
        1 - (height / 2 - positions.getY(vertex) + RIBBON_HEAD) / (height + RIBBON_HEAD + RIBBON_TAIL)
      )
    }
    return geometry
  }, [ribbon, height])
  useEffect(() => () => ribbonGeometry?.dispose(), [ribbonGeometry])
  const ribbonTexture = useMemo(() => (ribbon ? makeRibbonTexture(ribbon, height) : null), [ribbon, height])
  useEffect(() => () => ribbonTexture?.dispose(), [ribbonTexture])

  // The model already includes the board overhang. Only undo the camera's
  // magnification at the outside face, so its snapshot reaches the same
  // head, tail and fore-edge as the open case on both sides of the hinge.
  const projectionScale = 1 - (depth / 2 + boardThickness) / cameraDistance
  // The front board's left edge, so a shelf can turn the book around its binding.
  const bindingX = -width / 2 - jointWidth / 2 + binding.spineShoulder + jointWidth

  return (
    <group ref={groupRef} scale={[projectionScale, projectionScale, 1]}>
      <group position={pivot === 'binding' ? [-bindingX, 0, 0] : [0, 0, 0]}>
        <mesh geometry={geometry} material={coverMaterials} />
        {jacketGeometry && jacketCanvases && (
          <mesh
            geometry={jacketGeometry}
            position={[0, (height + 2 * overhang - (jacketShellHeight ?? 0)) / 2 - (jacketShellTop ?? 0), 0]}
            material={jacketMaterials}
          />
        )}
        {jacketCanvases &&
          ([1, -1] as const)
            .filter((side) => (side === 1 ? jacketCanvases.frontFlapCustom : jacketCanvases.backFlapCustom))
            .map((side) => (
              <mesh
                key={side}
                position={[
                  right + JACKET_CLEARANCE + 0.25 - (width * jacketCanvases.flapWidth) / 2,
                  (height + 2 * overhang - (jacketShellHeight ?? 0)) / 2 - (jacketShellTop ?? 0),
                  side * (depth / 2 - 0.38),
                ]}
                material={jacketMaterials[side === 1 ? 6 : 7]}
              >
                <planeGeometry args={[width * jacketCanvases.flapWidth, jacketShellHeight ?? 0]} />
              </mesh>
            ))}
        <mesh geometry={paperGeometry} position={[paperCenter, 0, 0]} material={paperMaterials} />
        {headbandGeometry && (
          <mesh geometry={headbandGeometry}>
            <meshStandardMaterial vertexColors roughness={1} />
          </mesh>
        )}
        {ribbon && ribbonGeometry && (
          <mesh position={[innerLeft + 7, 0, depth * 0.2]} geometry={ribbonGeometry}>
            <meshStandardMaterial
              map={ribbonTexture}
              color={ribbonTexture ? '#fff' : ribbon.color}
              transparent={Boolean(ribbonTexture)}
              roughness={0.9}
              side={DoubleSide}
            />
          </mesh>
        )}
      </group>
    </group>
  )
}

function CanvasSizeSync({
  width,
  height,
  fov,
  cameraDistance,
}: {
  width: number
  height: number
  fov: number
  cameraDistance: number
}) {
  const { gl, scene, camera, setSize, size } = useThree()
  const mountedRef = useRef(false)
  useLayoutEffect(() => {
    const sizeChanged = size.width !== width || size.height !== height
    const cameraChanged =
      camera instanceof PerspectiveCamera &&
      (Math.abs(camera.fov - fov) > 0.001 ||
        Math.abs(camera.near - cameraDistance / 2) > 0.001 ||
        Math.abs(camera.far - cameraDistance * 1.5) > 0.001 ||
        Math.abs(camera.position.z - cameraDistance) > 0.001 ||
        Math.abs(camera.aspect - width / Math.max(1, height)) > 0.0001)
    if (!sizeChanged && !cameraChanged) {
      mountedRef.current = true
      return
    }
    if (camera instanceof PerspectiveCamera && cameraChanged) {
      camera.fov = fov
      camera.near = cameraDistance / 2
      camera.far = cameraDistance * 1.5
      camera.position.z = cameraDistance
      camera.aspect = width / Math.max(1, height)
      camera.updateProjectionMatrix()
    }
    if (sizeChanged) {
      setSize(width, height, size.top, size.left)
      gl.setSize(width, height, false)
    }
    // Paint in the same commit as the backing-store resize so the canvas never
    // stretches its previous pixels while ResizeObserver catches up.
    if (mountedRef.current) gl.render(scene, camera)
    mountedRef.current = true
  }, [camera, cameraDistance, fov, gl, height, scene, setSize, size.height, size.left, size.top, size.width, width])
  return null
}

export const HardcoverModel = memo(HardcoverModelView)

export function HardcoverScene({
  width,
  height,
  depth,
  binding,
  paperColor,
  foreEdgeImage,
  viewportWidth,
  front,
  back,
  spine,
  jacket,
  coverColor,
  backCoverColor,
  spineColor,
  spineJointArtwork = false,
  active,
  pitch,
  yaw,
  roll = 0,
  dragging = false,
  captureBackCover = false,
  captureFrontCover = false,
  snapshotRequest = 0,
  textureKey,
  jacketTextureRevision = 0,
  turningToFront = false,
  frontYaw,
  cameraDistance: cameraDistanceProp = CAMERA_DISTANCE,
  flatSpine = false,
  pivot = 'center',
  onTurnComplete,
  onPending,
  onReady,
  onFailure,
}: HardcoverSceneProps) {
  const { boardThickness, overhang, jointWidth } = binding
  const hasJacket = !!jacket
  const jacketPaperColor = jacket?.color
  const jacketFlapWidth = jacket?.flapWidth
  const jacketHeight = jacket?.height
  const jacketTop = jacket?.top
  /* Read through refs inside the capture effect: the drag must not re-cut the
     texture on every tick, only the settled revision should. */
  const jacketHeightRef = useRef(jacketHeight)
  jacketHeightRef.current = jacketHeight
  const jacketTopRef = useRef(jacketTop)
  jacketTopRef.current = jacketTop
  const frontFlapBackground = jacket?.frontFlapBackground
  const backFlapBackground = jacket?.backFlapBackground
  const sourceId = useId().replaceAll(':', '')
  const frontId = `${sourceId}-front`
  const backId = `${sourceId}-back`
  const spineId = `${sourceId}-spine`
  const frontRef = useRef<HTMLDivElement>(null)
  const backRef = useRef<HTMLDivElement>(null)
  const spineRef = useRef<HTMLDivElement>(null)
  const jacketFrontRef = useRef<HTMLDivElement>(null)
  const jacketBackRef = useRef<HTMLDivElement>(null)
  const jacketSpineRef = useRef<HTMLDivElement>(null)
  const jacketFrontFlapRef = useRef<HTMLDivElement>(null)
  const jacketBackFlapRef = useRef<HTMLDivElement>(null)
  const modelRef = useRef<Group>(null)
  const [canRender, setCanRender] = useState(false)
  const [painted, setPainted] = useState(false)
  const [capturePending, setCapturePending] = useState(false)
  const [canvases, setCanvases] = useState<{
    front: HTMLCanvasElement
    back: HTMLCanvasElement
    spine: HTMLCanvasElement
    jacket?: {
      front: HTMLCanvasElement
      back: HTMLCanvasElement
      spine: HTMLCanvasElement
      frontFlap: HTMLCanvasElement
      backFlap: HTMLCanvasElement
      frontFlapCustom: boolean
      backFlapCustom: boolean
      color: string
      flapWidth: number
      height: number
      top: number
    }
  } | null>(null)
  const onReadyRef = useRef(onReady)
  onReadyRef.current = onReady
  const onPendingRef = useRef(onPending)
  onPendingRef.current = onPending
  const onFailureRef = useRef(onFailure)
  onFailureRef.current = onFailure
  const failedRef = useRef(false)

  useEffect(() => {
    onPendingRef.current?.()
    try {
      const probe = document.createElement('canvas')
      const context = probe.getContext('webgl2')
      const supported = Boolean(context)
      context?.getExtension('WEBGL_lose_context')?.loseContext()
      setCanRender(supported)
      if (!supported) {
        failedRef.current = true
        onFailureRef.current?.()
      }
    } catch {
      failedRef.current = true
      onFailureRef.current?.()
    }
  }, [])

  useEffect(() => {
    if (!canRender) return
    let cancelled = false
    let timer = 0
    let latestCapture = 0
    for (const node of [
      frontRef.current,
      backRef.current,
      spineRef.current,
      jacketFrontRef.current,
      jacketBackRef.current,
      jacketSpineRef.current,
      jacketFrontFlapRef.current,
      jacketBackFlapRef.current,
    ]) {
      for (const image of node?.querySelectorAll('img') ?? []) image.loading = 'eager'
    }
    const capture = async (captureId: number) => {
      const nodes = [
        frontRef.current,
        backRef.current,
        spineRef.current,
        jacketFrontRef.current,
        jacketBackRef.current,
        jacketSpineRef.current,
        jacketFrontFlapRef.current,
        jacketBackFlapRef.current,
      ].filter((node): node is HTMLDivElement => Boolean(node))
      if (nodes.length !== (hasJacket ? 8 : 3)) return
      try {
        for (const image of nodes.flatMap((node) => Array.from(node?.querySelectorAll('img') ?? []))) {
          if (image.loading !== 'eager') image.loading = 'eager'
        }
        await document.fonts.ready
        await Promise.all(
          nodes.flatMap((node) =>
            Array.from(node?.querySelectorAll('img') ?? [], (image) => image.decode().catch(() => undefined))
          )
        )
        const { toCanvas } = await import('html-to-image')
        /* Jacket faces are the ones resized by the ruler, so rasterise them with
           extra headroom; the cover faces can stay at display density. */
        const displayRatio = Math.min(2, window.devicePixelRatio || 1)
        const resizableRatio = Math.min(3, Math.max(2, window.devicePixelRatio || 1))
        const result = await Promise.all(
          nodes.map((node, index) =>
            toCanvas(node, {
              pixelRatio: index >= 3 ? resizableRatio : displayRatio,
            })
          )
        )
        if (cancelled || captureId !== latestCapture) return
        setCanvases({
          front: result[0],
          back: result[1],
          spine: result[2],
          jacket: hasJacket
            ? {
                front: result[3],
                back: result[4],
                spine: result[5],
                frontFlap: result[6],
                backFlap: result[7],
                frontFlapCustom: !!frontFlapBackground,
                backFlapCustom: !!backFlapBackground,
                color: jacketPaperColor!,
                flapWidth: jacketFlapWidth!,
                height: jacketHeightRef.current!,
                top: jacketTopRef.current!,
              }
            : undefined,
        })
        setCapturePending(false)
      } catch (error) {
        if (cancelled || captureId !== latestCapture) return
        console.error('InteractiveBook 3D texture capture failed', error)
        setCanvases(null)
        setPainted(false)
        failedRef.current = true
        onFailureRef.current?.()
      }
    }
    const schedule = () => {
      window.clearTimeout(timer)
      setCapturePending(true)
      onPendingRef.current?.()
      const captureId = ++latestCapture
      timer = window.setTimeout(() => capture(captureId), 50)
    }
    const observer = new MutationObserver(schedule)
    for (const node of [
      frontRef.current,
      backRef.current,
      spineRef.current,
      jacketFrontRef.current,
      jacketBackRef.current,
      jacketSpineRef.current,
      jacketFrontFlapRef.current,
      jacketBackFlapRef.current,
    ]) {
      if (node) observer.observe(node, { childList: true, characterData: true, attributes: true, subtree: true })
    }
    schedule()
    return () => {
      cancelled = true
      observer.disconnect()
      window.clearTimeout(timer)
    }
  }, [
    canRender,
    width,
    height,
    depth,
    textureKey,
    frontId,
    backId,
    spineId,
    hasJacket,
    jacketPaperColor,
    jacketFlapWidth,
    frontFlapBackground,
    backFlapBackground,
    jacketTextureRevision,
  ])

  const cameraDistance =
    Number.isFinite(cameraDistanceProp) && cameraDistanceProp > 0 ? cameraDistanceProp : CAMERA_DISTANCE
  // Keep the WebGL raster and its DOM snapshot on the same pixel grid.
  // Fractional canvas heights make Chromium resample the two surfaces differently.
  const bleed = Math.ceil(Math.max(90, height * 0.3))
  // A rotated board and its spine extend beyond a single page's layout box.
  // Widen the raster symmetrically without changing the model's pixel scale.
  const horizontalBleed = Math.ceil(Math.max(48, width * 0.3, depth))
  const canvasWidth = viewportWidth + 2 * horizontalBleed
  const canvasHeight = height + 2 * bleed
  const fov = (2 * Math.atan(canvasHeight / (2 * cameraDistance))) / DEG

  return (
    <div className={styles.scene} data-book-mesh data-book-mesh-ready={painted} data-book-mesh-active={active}>
      <div className={styles.textureSources} aria-hidden="true" inert>
        <div
          id={frontId}
          ref={frontRef}
          className={styles.textureFace}
          style={{ width: width + overhang + jointWidth / 2, height: height + 2 * overhang }}
        >
          {front}
        </div>
        <div
          id={backId}
          ref={backRef}
          className={styles.textureFace}
          style={{ width: width + overhang + jointWidth / 2, height: height + 2 * overhang }}
        >
          {back}
        </div>
        <div
          id={spineId}
          ref={spineRef}
          className={styles.textureFace}
          data-book-spine-texture
          data-book-thin-spine={depth < 18 ? 'true' : undefined}
          style={{ width: depth + 2 * boardThickness, height: height + 2 * overhang }}
        >
          {spine}
        </div>
        {jacket && (
          <>
            <div
              ref={jacketFrontRef}
              className={styles.textureFace}
              style={{ width: width + overhang + jointWidth / 2, height: jacket.height }}
            >
              {jacket.front}
            </div>
            <div
              ref={jacketBackRef}
              className={styles.textureFace}
              style={{ width: width + overhang + jointWidth / 2, height: jacket.height }}
            >
              {jacket.back}
            </div>
            <div
              ref={jacketSpineRef}
              className={styles.textureFace}
              data-book-thin-spine={depth < 18 ? 'true' : undefined}
              style={{ width: depth + 2 * boardThickness, height: jacket.height }}
            >
              {jacket.spine}
            </div>
            <div
              ref={jacketFrontFlapRef}
              className={styles.textureFace}
              style={{
                width: width * jacket.flapWidth,
                height: jacket.height,
                background: jacket.frontFlapBackground ?? jacket.color,
              }}
            />
            <div
              ref={jacketBackFlapRef}
              className={styles.textureFace}
              style={{
                width: width * jacket.flapWidth,
                height: jacket.height,
                background: jacket.backFlapBackground ?? jacket.color,
              }}
            />
          </>
        )}
      </div>
      {canRender && canvases && (
        <CanvasFallback
          onFailure={() => {
            failedRef.current = true
            setPainted(false)
            onFailureRef.current?.()
          }}
        >
          <Canvas
            className={styles.canvas}
            camera={{ position: [0, 0, cameraDistance], fov, near: cameraDistance / 2, far: cameraDistance * 1.5 }}
            dpr={[1, 2]}
            frameloop="demand"
            gl={{ alpha: true, antialias: true }}
            // Override R3F's inline `auto`: input belongs to the reader and cover button,
            // including while this transparent scene is prewarmed above the pages.
            style={{
              width: canvasWidth,
              height: canvasHeight,
              left: -horizontalBleed,
              top: -bleed,
              pointerEvents: 'none',
            }}
          >
            <ContextLossFallback
              onFailure={() => {
                failedRef.current = true
                setPainted(false)
                onFailureRef.current?.()
              }}
            />
            <CanvasSizeSync width={canvasWidth} height={canvasHeight} fov={fov} cameraDistance={cameraDistance} />
            <ambientLight intensity={2.2} />
            <directionalLight position={[-width, height, cameraDistance / 2]} intensity={1.2} />
            <directionalLight position={[width, -height, -cameraDistance / 3]} intensity={0.4} />
            <HardcoverModel
              groupRef={modelRef}
              width={width}
              height={height}
              depth={depth}
              binding={binding}
              paperColor={paperColor}
              foreEdgeImage={foreEdgeImage}
              coverColor={coverColor}
              backCoverColor={backCoverColor}
              spineColor={spineColor}
              spineJointArtwork={spineJointArtwork}
              frontCanvas={canvases?.front ?? null}
              backCanvas={canvases?.back ?? null}
              spineCanvas={canvases?.spine ?? null}
              jacketCanvases={canvases.jacket}
              jacketHeightLive={jacketHeight}
              jacketTopLive={jacketTop}
              pitch={pitch}
              yaw={yaw}
              roll={roll}
              dragging={dragging}
              flatSpine={flatSpine}
              pivot={pivot}
              cameraDistance={cameraDistance}
              turningToFront={turningToFront}
              frontYaw={frontYaw}
              onTurnComplete={onTurnComplete}
            />
            {!capturePending && (
              <SceneReady
                captureSide={captureBackCover ? 'back' : captureFrontCover ? 'front' : undefined}
                width={width}
                height={height}
                viewportWidth={canvasWidth}
                bleed={bleed}
                revision={canvases}
                snapshotRequest={snapshotRequest}
                modelRef={modelRef}
                onReady={(snapshot) => {
                  if (failedRef.current) return
                  setPainted(true)
                  onReadyRef.current?.(snapshot)
                }}
              />
            )}
          </Canvas>
        </CanvasFallback>
      )}
    </div>
  )
}
