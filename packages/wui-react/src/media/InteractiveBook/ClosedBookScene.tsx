import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { useEffect, useMemo, useRef, useState, type RefObject } from 'react'
import { Raycaster, Vector2, Vector3, type Camera, type Group, type Object3D } from 'three'
import { HardcoverModel } from './HardcoverScene'
import type { BookVec3, ClosedBookCoverRect, ClosedBookRecord } from './closedBookTypes'
import styles from './closedBook.module.less'

const DEG = Math.PI / 180
const MOUSE_SLOP = 5
const TOUCH_SLOP = 8

interface ClosedBookSceneProps {
  books: ClosedBookRecord[]
  width: number
  height: number
  cameraDistance: number
  cameraPitch: number
  cameraYaw: number
  hostRef: RefObject<HTMLDivElement | null>
  interactionRoot?: { current: HTMLElement | null }
  onReady: () => void
  onPending: () => void
  onFailure: () => void
  coverRects: RefObject<Record<string, ClosedBookCoverRect>>
}

function coverFace(host: HTMLElement, bookId: string, cache: Map<string, HTMLElement>) {
  const cached = cache.get(bookId)
  if (cached?.isConnected) return cached
  const face = host.querySelector<HTMLElement>(
    `[data-book-closed][data-book-id="${CSS.escape(bookId)}"] [data-book-cover-face]`
  )
  if (face) cache.set(bookId, face)
  else cache.delete(bookId)
  return face
}

function paintCoverFace(face: HTMLElement | null, rect: ClosedBookCoverRect | null) {
  if (!face) return
  if (!rect) {
    if (!face.hidden) face.hidden = true
    return
  }
  const left = `${rect.left}px`
  const top = `${rect.top}px`
  const width = `${rect.width}px`
  const height = `${rect.height}px`
  if (
    !face.hidden &&
    face.style.left === left &&
    face.style.top === top &&
    face.style.width === width &&
    face.style.height === height
  ) {
    return
  }
  face.hidden = false
  face.style.left = left
  face.style.top = top
  face.style.width = width
  face.style.height = height
}

interface DragState {
  pointerId: number
  bookId: string
  startX: number
  startY: number
  start: BookVec3
  intent: 'pending' | 'rotate' | 'pass'
  touch: boolean
}

function differs(left: BookVec3, right: BookVec3) {
  return Math.abs(left.x - right.x) > 0.01 || Math.abs(left.y - right.y) > 0.01 || Math.abs(left.z - right.z) > 0.01
}

function bookIdFromObject(object: Object3D | null) {
  let current: Object3D | null = object
  while (current) {
    const id = current.userData?.bookId
    if (typeof id === 'string') return id
    current = current.parent
  }
  return null
}

const coverCorners = [new Vector3(), new Vector3(), new Vector3(), new Vector3()]

function projectCover(
  book: ClosedBookRecord,
  group: Group,
  camera: Camera,
  hostRect: DOMRect
): ClosedBookCoverRect | null {
  const binding = book.binding
  const bindingX = -book.width / 2 - binding.jointWidth / 2 + binding.spineShoulder + binding.jointWidth
  const shift = book.pivot === 'binding' ? -bindingX : 0
  const left = -book.width / 2 - binding.jointWidth / 2 + binding.spineShoulder + shift
  const right = book.width / 2 + binding.overhang + shift
  const top = book.height / 2 + binding.overhang
  const bottom = -top
  const z = book.depth / 2 + binding.boardThickness
  coverCorners[0].set(left, top, z)
  coverCorners[1].set(right, top, z)
  coverCorners[2].set(right, bottom, z)
  coverCorners[3].set(left, bottom, z)
  let minX = Infinity
  let minY = Infinity
  let maxX = -Infinity
  let maxY = -Infinity
  for (const corner of coverCorners) {
    corner.applyMatrix4(group.matrixWorld)
    corner.project(camera)
    const x = hostRect.left + ((corner.x + 1) / 2) * hostRect.width
    const y = hostRect.top + ((1 - corner.y) / 2) * hostRect.height
    minX = Math.min(minX, x)
    minY = Math.min(minY, y)
    maxX = Math.max(maxX, x)
    maxY = Math.max(maxY, y)
  }
  if (!Number.isFinite(minX) || maxX < minX || maxY < minY) return null
  return {
    left: minX,
    top: minY,
    width: Math.max(1, maxX - minX),
    height: Math.max(1, maxY - minY),
  }
}

function CameraRig({ distance, pitch, yaw }: { distance: number; pitch: number; yaw: number }) {
  const { camera, invalidate } = useThree()
  useEffect(() => {
    const pitchRadians = pitch * DEG
    const yawRadians = yaw * DEG
    camera.position.set(
      distance * Math.sin(yawRadians) * Math.cos(pitchRadians),
      distance * Math.sin(pitchRadians),
      distance * Math.cos(yawRadians) * Math.cos(pitchRadians)
    )
    camera.lookAt(0, 0, 0)
    camera.updateProjectionMatrix()
    invalidate()
  }, [camera, distance, invalidate, pitch, yaw])
  return null
}

function SceneContent({
  books,
  hostRef,
  interactionRoot,
  cameraDistance,
  onReady,
  onPending,
  coverRects,
  dragRef,
  liveOrientationRef,
}: {
  books: ClosedBookRecord[]
  hostRef: RefObject<HTMLDivElement | null>
  interactionRoot?: { current: HTMLElement | null }
  cameraDistance: number
  onReady: () => void
  onPending: () => void
  coverRects: RefObject<Record<string, ClosedBookCoverRect>>
  dragRef: RefObject<DragState | null>
  liveOrientationRef: RefObject<Record<string, BookVec3>>
}) {
  const modelRefs = useRef(new Map<string, RefObject<Group | null>>())
  const livePoseRefs = useRef(new Map<string, RefObject<BookVec3 | null>>())
  const { camera, scene, invalidate, gl } = useThree()
  const booksRef = useRef(books)
  booksRef.current = books

  const modelRef = (id: string) => {
    let ref = modelRefs.current.get(id)
    if (!ref) {
      ref = { current: null }
      modelRefs.current.set(id, ref)
    }
    return ref
  }

  const livePoseRef = (id: string) => {
    let ref = livePoseRefs.current.get(id)
    if (!ref) {
      ref = { current: null }
      livePoseRefs.current.set(id, ref)
    }
    return ref
  }

  useEffect(() => {
    const canvas = gl.domElement
    const lost = (event: Event) => {
      event.preventDefault()
    }
    canvas.addEventListener('webglcontextlost', lost)
    return () => canvas.removeEventListener('webglcontextlost', lost)
  }, [gl])

  useEffect(() => {
    invalidate()
  }, [books, invalidate])

  const raycaster = useMemo(() => new Raycaster(), [])
  const pointer = useMemo(() => new Vector2(), [])

  useEffect(() => {
    const host = hostRef.current
    const surface = interactionRoot?.current ?? host
    if (!host || !surface) return
    const capture = surface !== host

    const hitBook = (clientX: number, clientY: number) => {
      const rect = host.getBoundingClientRect()
      if (!rect.width || !rect.height) return null
      pointer.x = ((clientX - rect.left) / rect.width) * 2 - 1
      pointer.y = -((clientY - rect.top) / rect.height) * 2 + 1
      raycaster.setFromCamera(pointer, camera)
      const hits = raycaster.intersectObjects(scene.children, true)
      for (const hit of hits) {
        const id = bookIdFromObject(hit.object)
        if (id) return booksRef.current.find((book) => book.id === id && !book.hidden && book.canvases) ?? null
      }
      return null
    }

    const onPointerDown = (event: PointerEvent) => {
      if (!event.isPrimary || event.button !== 0) return
      const target = event.target
      if (
        capture &&
        target instanceof Element &&
        !host.contains(target) &&
        target.closest('button, a, input, select, textarea, [role="button"]')
      ) {
        return
      }
      const book = hitBook(event.clientX, event.clientY)
      if (!book) return
      if (book.enableDrag) event.stopPropagation()
      dragRef.current = {
        pointerId: event.pointerId,
        bookId: book.id,
        startX: event.clientX,
        startY: event.clientY,
        start: liveOrientationRef.current[book.id] ?? book.orientation,
        intent: 'pending',
        touch: event.pointerType === 'touch',
      }
    }

    const onPointerMove = (event: PointerEvent) => {
      const drag = dragRef.current
      if (!drag || drag.pointerId !== event.pointerId) return
      const book = booksRef.current.find((item) => item.id === drag.bookId)
      if (!book) return
      const deltaX = event.clientX - drag.startX
      const deltaY = event.clientY - drag.startY
      if (drag.intent === 'pending') {
        if (Math.hypot(deltaX, deltaY) < (drag.touch ? TOUCH_SLOP : MOUSE_SLOP)) return
        if (!book.enableDrag) {
          drag.intent = 'pass'
          return
        }
        if (drag.touch && Math.abs(deltaY) >= Math.abs(deltaX)) {
          drag.intent = 'pass'
          return
        }
        drag.intent = 'rotate'
        event.stopPropagation()
        surface.setPointerCapture?.(event.pointerId)
      }
      if (drag.intent !== 'rotate') return
      event.preventDefault()
      event.stopPropagation()
      const facingBack = Math.abs(((((drag.start.y + 180) % 360) + 360) % 360) - 180) > 90
      const next = {
        x: drag.start.x + deltaY * 0.55,
        y: drag.start.y + deltaX * (facingBack ? -0.75 : 0.75),
        z: drag.start.z,
      }
      liveOrientationRef.current[book.id] = next
      livePoseRef(book.id).current = next
      invalidate()
    }

    const finish = (event: PointerEvent, click: boolean) => {
      const drag = dragRef.current
      if (!drag || drag.pointerId !== event.pointerId) return
      const book = booksRef.current.find((item) => item.id === drag.bookId)
      dragRef.current = null
      if (surface.hasPointerCapture?.(event.pointerId)) surface.releasePointerCapture(event.pointerId)
      if (!book) return
      if (drag.intent === 'rotate') {
        event.stopPropagation()
        const settled = liveOrientationRef.current[book.id] ?? book.orientation
        livePoseRef(book.id).current = settled
        book.onOrientationChange?.(settled)
        invalidate()
        return
      }
      if (click && drag.intent === 'pending') book.onClick?.()
    }

    const onPointerUp = (event: PointerEvent) => finish(event, true)
    const onPointerCancel = (event: PointerEvent) => finish(event, false)

    surface.addEventListener('pointerdown', onPointerDown, capture)
    surface.addEventListener('pointermove', onPointerMove, capture)
    surface.addEventListener('pointerup', onPointerUp, capture)
    surface.addEventListener('pointercancel', onPointerCancel, capture)
    return () => {
      surface.removeEventListener('pointerdown', onPointerDown, capture)
      surface.removeEventListener('pointermove', onPointerMove, capture)
      surface.removeEventListener('pointerup', onPointerUp, capture)
      surface.removeEventListener('pointercancel', onPointerCancel, capture)
    }
  }, [camera, dragRef, hostRef, interactionRoot, invalidate, liveOrientationRef, pointer, raycaster, scene])

  return (
    <>
      <ambientLight intensity={2.2} />
      <directionalLight position={[-240, 320, 900]} intensity={1.2} />
      <directionalLight position={[240, -280, -600]} intensity={0.4} />
      {books.map((book) => {
        if (book.hidden || !book.canvases) return null
        const live = liveOrientationRef.current[book.id]
        const dragging = dragRef.current?.bookId === book.id && dragRef.current.intent === 'rotate'
        const poseRef = livePoseRef(book.id)
        poseRef.current = live && (dragging || differs(live, book.orientation)) ? live : null
        return (
          <group
            key={book.id}
            position={[book.position.x, book.position.y, book.position.z]}
            userData={{ bookId: book.id }}
          >
            <HardcoverModel
              groupRef={modelRef(book.id)}
              width={book.width}
              height={book.height}
              depth={book.depth}
              binding={book.binding}
              paperColor={book.paperColor}
              foreEdgeImage={book.foreEdgeImage}
              coverColor={book.coverColor}
              backCoverColor={book.backCoverColor}
              spineColor={book.spineColor}
              spineJointArtwork={book.spineJointArtwork}
              frontCanvas={book.canvases.front}
              backCanvas={book.canvases.back}
              spineCanvas={book.canvases.spine}
              pitch={book.orientation.x}
              yaw={book.orientation.y}
              roll={book.orientation.z}
              dragging={dragging}
              immediate={book.immediate || dragging}
              flatSpine={book.flatSpine}
              pivot={book.pivot}
              cameraDistance={cameraDistance}
              liveOrientation={poseRef}
            />
          </group>
        )
      })}
      <CoverProjector
        books={books}
        hostRef={hostRef}
        modelRefs={modelRefs}
        onReady={onReady}
        onPending={onPending}
        coverRects={coverRects}
      />
    </>
  )
}

function CoverProjector({
  books,
  hostRef,
  modelRefs,
  onReady,
  onPending,
  coverRects,
}: {
  books: ClosedBookRecord[]
  hostRef: RefObject<HTMLDivElement | null>
  modelRefs: RefObject<Map<string, RefObject<Group | null>>>
  onReady: () => void
  onPending: () => void
  coverRects: RefObject<Record<string, ClosedBookCoverRect>>
}) {
  const { camera } = useThree()
  const reported = useRef(false)
  const faces = useRef(new Map<string, HTMLElement>())

  useFrame(() => {
    const host = hostRef.current
    if (!host) return
    const hostRect = host.getBoundingClientRect()
    const previous = coverRects.current
    const rects: Record<string, ClosedBookCoverRect> = {}
    const paints: Array<{ face: HTMLElement | null; rect: ClosedBookCoverRect | null }> = []
    const visible = books.filter((book) => !book.hidden)
    let pending = visible.length === 0
    const holdCover = (bookId: string, face: HTMLElement | null, blockSettle: boolean) => {
      const held = previous[bookId] ?? null
      if (held) rects[bookId] = held
      else if (blockSettle) pending = true
      paints.push({ face, rect: held })
    }
    for (const book of books) {
      const face = coverFace(host, book.id, faces.current)
      if (book.hidden) {
        paints.push({ face, rect: null })
        continue
      }
      if (!book.canvases) {
        holdCover(book.id, face, true)
        continue
      }
      const model = modelRefs.current.get(book.id)?.current
      if (!model) {
        // A book that already has textures can miss one projection frame
        // without sending the whole shelf back to the fallback picture.
        holdCover(book.id, face, !reported.current)
        continue
      }
      model.updateWorldMatrix(true, true)
      const rect = projectCover(book, model, camera, hostRect)
      if (rect) {
        rects[book.id] = rect
        paints.push({ face, rect })
      } else {
        holdCover(book.id, face, !reported.current)
      }
    }
    const settled = !pending
    coverRects.current = rects
    // Measure the live cover only while the shared scene is the visible renderer.
    for (const paint of paints) paintCoverFace(paint.face, settled ? paint.rect : null)
    if (settled !== reported.current) {
      reported.current = settled
      if (settled) onReady()
      else onPending()
    }
  })

  return null
}

export function ClosedBookScene({
  books,
  width,
  height,
  cameraDistance,
  cameraPitch,
  cameraYaw,
  hostRef,
  interactionRoot,
  onReady,
  onPending,
  onFailure,
  coverRects,
}: ClosedBookSceneProps) {
  const dragRef = useRef<DragState | null>(null)
  const liveOrientationRef = useRef<Record<string, BookVec3>>({})
  const previousOrientationRef = useRef<Record<string, BookVec3>>({})
  const [settled, setSettled] = useState(false)
  const fov = (2 * Math.atan(height / (2 * cameraDistance))) / DEG

  useEffect(() => {
    for (const book of books) {
      const prior = previousOrientationRef.current[book.id]
      const dragging = dragRef.current?.bookId === book.id && dragRef.current.intent === 'rotate'
      if (!dragging && (!prior || differs(prior, book.orientation))) {
        liveOrientationRef.current[book.id] = book.orientation
      }
      previousOrientationRef.current[book.id] = book.orientation
    }
  }, [books])

  return (
    <Canvas
      className={styles.canvas}
      camera={{ position: [0, 0, cameraDistance], fov, near: 1, far: cameraDistance * 8 }}
      dpr={[1, 2]}
      frameloop="demand"
      gl={{ alpha: true, antialias: true }}
      onCreated={({ gl }) => {
        gl.domElement.addEventListener(
          'webglcontextlost',
          (event) => {
            event.preventDefault()
            onFailure()
          },
          { once: true }
        )
      }}
      style={{ width, height, visibility: settled ? 'visible' : 'hidden' }}
    >
      <CameraRig distance={cameraDistance} pitch={cameraPitch} yaw={cameraYaw} />
      <SceneContent
        books={books}
        hostRef={hostRef}
        interactionRoot={interactionRoot}
        cameraDistance={cameraDistance}
        onReady={() => {
          setSettled(true)
          onReady()
        }}
        onPending={() => {
          setSettled(false)
          onPending()
        }}
        coverRects={coverRects}
        dragRef={dragRef}
        liveOrientationRef={liveOrientationRef}
      />
    </Canvas>
  )
}
