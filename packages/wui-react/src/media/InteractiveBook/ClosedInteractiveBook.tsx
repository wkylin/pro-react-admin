import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import {
  BookBackCoverArtwork,
  BookCoverArtwork,
  BookSpineCopy,
  type BookCoverLayout,
  type BookCoverStyle,
  type BookSpineStyle,
} from './BookVolume'
import { resolveBookDesign } from './bookDesign'
import { resolveBookBinding } from './bookStructure'
import { useClosedBookRegistry, useClosedBookScene } from './closedBookContext'
import { enqueueClosedBookCapture, rasterizeClosedBookFaces } from './closedBookEngine'
import { resolveBookOrientation, resolveBookPosition, type BookVec3, type ClosedBookCanvases } from './closedBookTypes'
import type { InteractiveBookProps } from './index'
import InteractiveBookScene from './InteractiveBookScene'
import styles from './closedBook.module.less'
import volumeStyles from './volume.module.less'

function pixelSize(value: number | string | undefined, fallback: number) {
  if (typeof value === 'number' && Number.isFinite(value)) return value
  if (typeof value === 'string') {
    const parsed = Number.parseFloat(value)
    if (Number.isFinite(parsed)) return parsed
  }
  return fallback
}

function captureDimension(value: number | undefined, fallback: number) {
  return typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : fallback
}

function captureThickness(value: number | undefined, fallback: number) {
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback
  return Math.min(240, Math.max(6, value))
}

function coverBaseColor(style: BookCoverStyle) {
  if (style === 'classic') return '#17181d'
  if (style === 'leather') return '#70282d'
  if (style === 'golden-jacket') return '#e5a21b'
  if (style === 'editorial-orange') return '#efeee8'
  return '#17213a'
}

export interface ClosedInteractiveBookProps extends InteractiveBookProps {
  closed: true
  bookId?: string
  position?: Partial<BookVec3>
  orientation?: Partial<BookVec3>
  pivot?: 'center' | 'binding'
  flatSpine?: boolean
  immediate?: boolean
  enableDrag?: boolean
  hidden?: boolean
  closedFront?: ReactNode
  closedBack?: ReactNode
  closedSpine?: ReactNode
  closedArtworkKey?: string
  onBookClick?: () => void
  onOrientationChange?: (orientation: BookVec3) => void
}

function texturePart(value: unknown) {
  if (value == null || typeof value === 'object' || typeof value === 'function') return ''
  return String(value)
}

function closedTextureKey(
  resolved: ReturnType<typeof resolveBookDesign>,
  props: ClosedInteractiveBookProps,
  captureSize: { width: number; height: number; thickness: number },
  binding: unknown,
  colors: { coverColor: string; backCoverColor: string; spineColor: string }
) {
  return [
    resolved.coverImage,
    resolved.coverImagePosition,
    resolved.coverLabel,
    resolved.coverTitle,
    resolved.coverSubtitle,
    resolved.coverContent,
    resolved.coverAuthor,
    resolved.coverPublisher,
    resolved.coverStyle,
    resolved.coverLayout,
    colors.coverColor,
    resolved.coverFontFamily,
    resolved.coverTitleSize,
    resolved.coverTitleColor,
    resolved.coverTextColor,
    resolved.coverAccentColor,
    resolved.coverTextAlign,
    resolved.coverTitleStyle,
    resolved.textured,
    resolved.backCoverImage,
    resolved.backCoverImagePosition,
    resolved.backCoverLabel,
    resolved.backCoverTitle,
    resolved.backCoverSubtitle,
    resolved.backCoverContent,
    resolved.backCoverAuthor,
    resolved.backCoverPublisher,
    resolved.backCoverStyle,
    resolved.backCoverLayout,
    colors.backCoverColor,
    resolved.backCoverFontFamily,
    resolved.backCoverTitleColor,
    resolved.backCoverTextColor,
    resolved.backCoverAccentColor,
    resolved.backCoverTextAlign,
    resolved.backCoverTitleStyle,
    resolved.backCoverTextured,
    resolved.spineTitle,
    resolved.spineSubtitle,
    resolved.spineAuthor,
    colors.spineColor,
    resolved.spineBackground,
    resolved.spineTextColor,
    resolved.spineAccentColor,
    resolved.spineStyle,
    props.bookTitle,
    props.bookAuthor,
    props.closedArtworkKey,
    captureSize.width,
    captureSize.height,
    captureSize.thickness,
    JSON.stringify(binding),
  ]
    .map(texturePart)
    .join('|')
}

async function waitForClosedArtwork(nodes: HTMLElement[]) {
  for (const image of nodes.flatMap((node) => Array.from(node.querySelectorAll('img')))) {
    if (image.loading !== 'eager') image.loading = 'eager'
  }
  await document.fonts?.ready
  await Promise.all(
    nodes.flatMap((node) =>
      Array.from(node.querySelectorAll('img'), (image) =>
        typeof image.decode === 'function' ? image.decode().catch(() => undefined) : Promise.resolve()
      )
    )
  )
}

export default function ClosedInteractiveBook(props: ClosedInteractiveBookProps) {
  const registry = useClosedBookRegistry()
  const scene = useClosedBookScene()
  if (!registry || !scene) {
    const width = pixelSize(props.width, 350)
    const height = pixelSize(props.height, 500)
    return (
      <InteractiveBookScene className={props.className} style={{ width, height: height + 48 }}>
        <ClosedInteractiveBook {...props} />
      </InteractiveBookScene>
    )
  }
  return <RegisteredClosedBook {...props} sceneReady={scene.ready} sceneFailed={scene.failed} />
}

function RegisteredClosedBook({
  sceneReady,
  sceneFailed,
  ...props
}: ClosedInteractiveBookProps & { sceneReady: boolean; sceneFailed: boolean }) {
  const scene = useClosedBookScene()!
  const registry = useClosedBookRegistry()!
  const generatedId = useId().replaceAll(':', '')
  const bookId = props.bookId ?? generatedId
  const resolved = resolveBookDesign(props)
  const width = pixelSize(resolved.width, 350)
  const height = pixelSize(resolved.height, 500)
  const thickness = Number.isFinite(resolved.thickness) ? Math.min(240, Math.max(6, resolved.thickness!)) : 28
  const textureWidth = captureDimension(props.captureWidth, width)
  const textureHeight = captureDimension(props.captureHeight, height)
  const textureThickness = captureThickness(props.captureThickness, thickness)
  const coverStyle = (resolved.coverStyle ?? 'illustrated') as BookCoverStyle
  const backCoverStyle = (resolved.backCoverStyle ?? coverStyle) as BookCoverStyle
  const coverLayout = (resolved.coverLayout ?? 'standard') as BookCoverLayout
  const spineStyle = (resolved.spineStyle ?? 'auto') as BookSpineStyle
  const coverColor = resolved.coverColor ?? coverBaseColor(coverStyle)
  const backCoverColor = resolved.backCoverColor ?? resolved.coverColor ?? coverBaseColor(backCoverStyle)
  const spineColor = resolved.spineColor ?? coverColor
  const paperColor = resolved.paperColor ?? '#f6f3eb'
  const binding = useMemo(
    () =>
      resolveBookBinding(
        resolved.binding,
        width,
        thickness,
        resolved.spineAccentColor ?? resolved.coverAccentColor ?? '#d2ae62',
        paperColor
      ),
    [resolved.binding, width, thickness, resolved.spineAccentColor, resolved.coverAccentColor, paperColor]
  )
  const orientationProvided = props.orientation != null
  const orientationX = props.orientation?.x
  const orientationY = props.orientation?.y
  const orientationZ = props.orientation?.z
  const positionX = props.position?.x
  const positionY = props.position?.y
  const positionZ = props.position?.z
  const orientation = useMemo(
    () =>
      resolveBookOrientation(
        orientationProvided ? { x: orientationX, y: orientationY, z: orientationZ } : undefined,
        resolved.tilt,
        resolved.rotation
      ),
    [orientationProvided, orientationX, orientationY, orientationZ, resolved.tilt, resolved.rotation]
  )
  const position = useMemo(
    () => resolveBookPosition({ x: positionX, y: positionY, z: positionZ }),
    [positionX, positionY, positionZ]
  )
  const [captureSize, setCaptureSize] = useState({
    width: textureWidth,
    height: textureHeight,
    thickness: textureThickness,
  })
  useEffect(() => {
    if (
      captureSize.width === textureWidth &&
      captureSize.height === textureHeight &&
      captureSize.thickness === textureThickness
    ) {
      return
    }
    const timer = window.setTimeout(
      () => setCaptureSize({ width: textureWidth, height: textureHeight, thickness: textureThickness }),
      90
    )
    return () => window.clearTimeout(timer)
  }, [captureSize.height, captureSize.thickness, captureSize.width, textureHeight, textureThickness, textureWidth])
  const frontRef = useRef<HTMLDivElement>(null)
  const backRef = useRef<HTMLDivElement>(null)
  const spineRef = useRef<HTMLDivElement>(null)
  const [canvases, setCanvases] = useState<ClosedBookCanvases | null>(null)
  const [captureFailed, setCaptureFailed] = useState(false)
  const textureKey = closedTextureKey(resolved, props, captureSize, binding, {
    coverColor,
    backCoverColor,
    spineColor,
  })

  const hidden = props.hidden ?? false
  const capturedKeyRef = useRef<string | null>(null)
  const canvasesRef = useRef(canvases)
  canvasesRef.current = canvases
  useEffect(() => {
    if (canvasesRef.current && capturedKeyRef.current === textureKey) return
    let cancelled = false
    let retry = 0
    let retryTimer = 0
    const capture = async () => {
      const nodes = [frontRef.current, backRef.current, spineRef.current]
      if (nodes.some((node) => !node)) {
        if (!cancelled && retry < 8) {
          retry += 1
          retryTimer = window.setTimeout(() => {
            void capture()
          }, 40)
        }
        return
      }
      try {
        const result = await enqueueClosedBookCapture(async () => {
          if (cancelled) return null
          const faces = [frontRef.current, backRef.current, spineRef.current]
          if (faces.some((node) => !node)) return null
          await waitForClosedArtwork(faces as HTMLElement[])
          if (cancelled) return null
          const latest = [frontRef.current, backRef.current, spineRef.current]
          if (latest.some((node) => !node)) return null
          const pixelRatio = Math.min(2, window.devicePixelRatio || 1)
          return rasterizeClosedBookFaces(latest as HTMLElement[], pixelRatio)
        })
        if (cancelled) return
        if (!result) {
          if (retry < 8) {
            retry += 1
            retryTimer = window.setTimeout(() => {
              void capture()
            }, 40)
          }
          return
        }
        capturedKeyRef.current = textureKey
        setCanvases({ front: result[0], back: result[1], spine: result[2] })
        setCaptureFailed(false)
      } catch (error) {
        if (cancelled) return
        console.error('InteractiveBook closed texture capture failed', error)
        if (canvasesRef.current) return
        setCanvases(null)
        setCaptureFailed(true)
      }
    }
    void capture()
    return () => {
      cancelled = true
      window.clearTimeout(retryTimer)
    }
  }, [textureKey])

  const onClick = props.onBookClick ?? props.onOpenRequest
  const enableDrag = props.enableDrag ?? props.enable3DViewControls ?? true
  const onClickRef = useRef(onClick)
  const onOrientationChangeRef = useRef(props.onOrientationChange)
  onClickRef.current = onClick
  onOrientationChangeRef.current = props.onOrientationChange

  useEffect(() => {
    registry.register({
      id: bookId,
      width,
      height,
      depth: thickness,
      binding,
      paperColor,
      foreEdgeImage: resolved.foreEdgeImage,
      coverColor,
      backCoverColor,
      spineColor,
      spineJointArtwork: resolved.spineJointArtwork,
      position,
      orientation,
      pivot: props.pivot ?? 'center',
      flatSpine: props.flatSpine ?? false,
      immediate: props.immediate ?? false,
      enableDrag,
      hidden,
      canvases,
      captureFailed,
      onClick: () => onClickRef.current?.(),
      onOrientationChange: (next) => onOrientationChangeRef.current?.(next),
    })
  }, [
    registry,
    bookId,
    width,
    height,
    thickness,
    binding,
    paperColor,
    resolved.foreEdgeImage,
    coverColor,
    backCoverColor,
    spineColor,
    resolved.spineJointArtwork,
    position,
    orientation,
    props.pivot,
    props.flatSpine,
    props.immediate,
    enableDrag,
    hidden,
    canvases,
    captureFailed,
  ])

  useEffect(() => () => registry.unregister(bookId), [registry, bookId])

  const faceRef = useRef<HTMLSpanElement>(null)
  useLayoutEffect(() => {
    const face = faceRef.current
    const rect = hidden || !scene.ready ? null : scene.coverRects.current[bookId]
    if (!face) return
    if (!rect) {
      face.hidden = true
      return
    }
    face.hidden = false
    face.style.left = `${rect.left}px`
    face.style.top = `${rect.top}px`
    face.style.width = `${rect.width}px`
    face.style.height = `${rect.height}px`
  }, [bookId, hidden, scene])
  const faceWidth = captureSize.width + binding.overhang + binding.jointWidth / 2
  const faceHeight = captureSize.height + 2 * binding.overhang
  const spineWidth = captureSize.thickness + 2 * binding.boardThickness
  const showSources = !canvases || capturedKeyRef.current !== textureKey || captureFailed
  const frontArtwork = props.closedFront ?? (
    <BookCoverArtwork
      image={resolved.coverImage ?? ''}
      imagePosition={resolved.coverImagePosition}
      title={props.bookTitle ?? ''}
      titleContent={resolved.coverTitle}
      label={resolved.coverLabel}
      content={resolved.coverContent}
      author={resolved.coverAuthor ?? props.bookAuthor}
      subtitle={resolved.coverSubtitle}
      publisher={resolved.coverPublisher}
      coverStyle={coverStyle}
      coverLayout={coverLayout}
      color={coverColor}
      fontFamily={resolved.coverFontFamily}
      titleSize={resolved.coverTitleSize}
      titleColor={resolved.coverTitleColor}
      textColor={resolved.coverTextColor}
      accentColor={resolved.coverAccentColor}
      textAlign={resolved.coverTextAlign}
      titleStyle={resolved.coverTitleStyle}
      textured={resolved.textured}
    />
  )
  const backArtwork = props.closedBack ?? (
    <BookBackCoverArtwork
      image={resolved.backCoverImage}
      imagePosition={resolved.backCoverImagePosition}
      label={resolved.backCoverLabel}
      title={resolved.backCoverTitle ?? props.bookTitle}
      subtitle={resolved.backCoverSubtitle}
      content={resolved.backCoverContent}
      author={resolved.backCoverAuthor ?? props.bookAuthor}
      publisher={resolved.backCoverPublisher}
      coverStyle={backCoverStyle}
      coverLayout={(resolved.backCoverLayout ?? coverLayout) as BookCoverLayout}
      color={backCoverColor}
      fontFamily={resolved.backCoverFontFamily ?? resolved.coverFontFamily}
      titleColor={resolved.backCoverTitleColor}
      textColor={resolved.backCoverTextColor}
      accentColor={resolved.backCoverAccentColor}
      textAlign={resolved.backCoverTextAlign}
      titleStyle={resolved.backCoverTitleStyle}
      textured={resolved.backCoverTextured ?? resolved.textured}
    />
  )
  const spineArtwork = props.closedSpine ?? (
    <div
      className={volumeStyles.bindingSpine}
      data-cover-style={coverStyle}
      data-spine-style={spineStyle}
      style={{
        width: '100%',
        height: '100%',
        ...(resolved.spineBackground ? { background: resolved.spineBackground } : {}),
        ...(spineColor ? { backgroundColor: spineColor } : {}),
      }}
    >
      <BookSpineCopy
        title={resolved.spineTitle ?? props.bookTitle}
        subtitle={resolved.spineSubtitle}
        author={resolved.spineAuthor}
        spineStyle={spineStyle}
      />
    </div>
  )

  return (
    <div
      className={[styles.closedBook, props.className].filter(Boolean).join(' ')}
      data-book-closed
      data-book-id={bookId}
      data-book-ready={Boolean(canvases) && (sceneReady || sceneFailed || captureFailed)}
      data-book-pagination-ready={Boolean(canvases) && (sceneReady || sceneFailed || captureFailed)}
      style={{ '--book-color': coverColor } as CSSProperties}
    >
      {showSources && (
        <div className={styles.sources} aria-hidden="true" inert>
          <div ref={frontRef} className={styles.face} style={{ width: faceWidth, height: faceHeight }}>
            {frontArtwork}
          </div>
          <div ref={backRef} className={styles.face} style={{ width: faceWidth, height: faceHeight }}>
            {backArtwork}
          </div>
          <div
            ref={spineRef}
            className={styles.face}
            data-book-spine-texture
            style={{ width: spineWidth, height: faceHeight }}
          >
            {spineArtwork}
          </div>
        </div>
      )}
      <span ref={faceRef} className={styles.coverFace} data-book-cover-face data-book-cover-trigger />
      <button
        type="button"
        data-book-closed-trigger
        aria-label={props.bookTitle ? `选择《${props.bookTitle}》` : '选择这本书'}
        onClick={() => onClick?.()}
        style={{
          position: 'absolute',
          width: 1,
          height: 1,
          overflow: 'hidden',
          clip: 'rect(0 0 0 0)',
        }}
      />
    </div>
  )
}
