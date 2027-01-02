import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import {
  ClosedBookRegistryContext,
  ClosedBookSceneContext,
  type ClosedBookSceneApi,
  type ClosedBookSceneRegistry,
} from './closedBookContext'
import { loadClosedBookScene } from './closedBookEngine'
import type { BookVec3, ClosedBookCoverRect, ClosedBookRecord, InteractiveBookSceneProps } from './closedBookTypes'
import type { ResolvedBookBinding } from './bookStructure'
import styles from './closedBook.module.less'

function sameVec(left: BookVec3, right: BookVec3) {
  return left.x === right.x && left.y === right.y && left.z === right.z
}

function sameBinding(left: ResolvedBookBinding, right: ResolvedBookBinding) {
  if (left === right) return true
  return (
    left.spine === right.spine &&
    left.boardThickness === right.boardThickness &&
    left.overhang === right.overhang &&
    left.jointWidth === right.jointWidth &&
    left.spineBow === right.spineBow &&
    left.bindingCurve === right.bindingCurve &&
    left.spineShoulder === right.spineShoulder &&
    left.spineWall === right.spineWall &&
    left.paperInset === right.paperInset &&
    left.endpaperOverhang === right.endpaperOverhang &&
    left.headband === right.headband &&
    left.ribbon === right.ribbon
  )
}

function sameRecord(left: ClosedBookRecord, right: ClosedBookRecord) {
  return (
    left.id === right.id &&
    left.width === right.width &&
    left.height === right.height &&
    left.depth === right.depth &&
    sameBinding(left.binding, right.binding) &&
    left.paperColor === right.paperColor &&
    left.foreEdgeImage === right.foreEdgeImage &&
    left.coverColor === right.coverColor &&
    left.backCoverColor === right.backCoverColor &&
    left.spineColor === right.spineColor &&
    left.spineJointArtwork === right.spineJointArtwork &&
    sameVec(left.position, right.position) &&
    sameVec(left.orientation, right.orientation) &&
    left.pivot === right.pivot &&
    left.flatSpine === right.flatSpine &&
    left.immediate === right.immediate &&
    left.enableDrag === right.enableDrag &&
    left.hidden === right.hidden &&
    left.canvases === right.canvases &&
    left.captureFailed === right.captureFailed
  )
}

function sameBooks(left: ClosedBookRecord[], right: ClosedBookRecord[]) {
  return left.length === right.length && left.every((book, index) => sameRecord(book, right[index]))
}

let webglSupport: boolean | undefined

/** @internal Reset the cached WebGL probe between tests. */
export function resetClosedBookWebGLSupport() {
  webglSupport = undefined
}

function supportsWebGL() {
  if (webglSupport !== undefined) return webglSupport
  if (typeof document === 'undefined') return false
  try {
    const canvas = document.createElement('canvas')
    const context = canvas.getContext('webgl2') ?? canvas.getContext('webgl')
    webglSupport = Boolean(context)
    context?.getExtension('WEBGL_lose_context')?.loseContext()
    return webglSupport
  } catch {
    webglSupport = false
    return false
  }
}

export default function InteractiveBookScene({
  children,
  className,
  style,
  cameraDistance = 1800,
  cameraPitch = 0,
  cameraYaw = 0,
  interactionRoot,
}: InteractiveBookSceneProps) {
  const hostRef = useRef<HTMLDivElement>(null)
  const booksRef = useRef(new Map<string, ClosedBookRecord>())
  const [books, setBooks] = useState<ClosedBookRecord[]>([])
  const [Scene, setScene] = useState<typeof import('./ClosedBookScene').ClosedBookScene | null>(null)
  const [ready, setReady] = useState(false)
  const [failed, setFailed] = useState(false)
  const coverRects = useRef<Record<string, ClosedBookCoverRect>>({})
  const [size, setSize] = useState({ width: 0, height: 0 })

  const publishScheduled = useRef(false)
  const publishedRef = useRef<ClosedBookRecord[]>([])
  const aliveRef = useRef(true)
  const publish = useCallback(() => {
    if (publishScheduled.current) return
    publishScheduled.current = true
    queueMicrotask(() => {
      publishScheduled.current = false
      if (!aliveRef.current) return
      const next = Array.from(booksRef.current.values())
      if (sameBooks(publishedRef.current, next)) return
      publishedRef.current = next
      setBooks(next)
    })
  }, [])

  useEffect(() => {
    aliveRef.current = true
    return () => {
      aliveRef.current = false
    }
  }, [])

  const register = useCallback(
    (book: ClosedBookRecord) => {
      booksRef.current.set(book.id, book)
      publish()
    },
    [publish]
  )

  const unregister = useCallback(
    (id: string) => {
      booksRef.current.delete(id)
      publish()
    },
    [publish]
  )

  useEffect(() => {
    const host = hostRef.current
    if (!host) return
    const measure = () => {
      const rect = host.getBoundingClientRect()
      const width = Math.max(1, Math.round(rect.width))
      const height = Math.max(1, Math.round(rect.height))
      setSize((current) => (current.width === width && current.height === height ? current : { width, height }))
    }
    measure()
    if (typeof ResizeObserver === 'undefined') {
      window.addEventListener('resize', measure)
      return () => window.removeEventListener('resize', measure)
    }
    const observer = new ResizeObserver(measure)
    observer.observe(host)
    return () => observer.disconnect()
  }, [])

  useEffect(() => {
    if (!supportsWebGL()) {
      setFailed(true)
      return
    }
    let active = true
    loadClosedBookScene()
      .then((module) => {
        if (active) setScene(() => module.ClosedBookScene)
      })
      .catch(() => {
        if (active) setFailed(true)
      })
    return () => {
      active = false
    }
  }, [])

  const registry = useMemo<ClosedBookSceneRegistry>(() => ({ register, unregister }), [register, unregister])
  const api = useMemo<ClosedBookSceneApi>(
    () => ({ register, unregister, coverRects, ready, failed }),
    [register, unregister, ready, failed]
  )

  return (
    <ClosedBookRegistryContext.Provider value={registry}>
      <ClosedBookSceneContext.Provider value={api}>
        <div
          ref={hostRef}
          className={[styles.scene, className].filter(Boolean).join(' ')}
          style={{ ...(style as CSSProperties), pointerEvents: interactionRoot ? 'none' : undefined }}
          data-interactive-book-scene
          data-book-scene-ready={ready}
          data-book-scene-failed={failed}
        >
          {children}
          {Scene && !failed && size.width > 0 && size.height > 0 && (
            <Scene
              books={books}
              width={size.width}
              height={size.height}
              cameraDistance={cameraDistance}
              cameraPitch={cameraPitch}
              cameraYaw={cameraYaw}
              hostRef={hostRef}
              interactionRoot={interactionRoot}
              onReady={() => setReady(true)}
              onPending={() => setReady(false)}
              onFailure={() => {
                setFailed(true)
                setReady(false)
              }}
              coverRects={coverRects}
            />
          )}
          {(failed || !ready) && (
            <div className={styles.fallback} data-book-scene-fallback>
              {books
                .filter((book) => !book.hidden)
                .map((book) => {
                  const spine = Math.abs(Math.sin((book.orientation.y * Math.PI) / 180)) > 0.7
                  const faceWidth = spine ? book.depth + 2 * book.binding.boardThickness : book.width
                  return (
                    <button
                      key={book.id}
                      type="button"
                      className={styles.fallbackBook}
                      data-book-fallback={book.id}
                      aria-label={book.id}
                      style={{
                        left: `calc(50% + ${book.position.x}px)`,
                        top: `calc(50% - ${book.position.y}px)`,
                        width: faceWidth,
                        height: book.height,
                        background: spine ? book.spineColor : book.coverColor,
                      }}
                      onClick={() => book.onClick?.()}
                    />
                  )
                })}
            </div>
          )}
        </div>
      </ClosedBookSceneContext.Provider>
    </ClosedBookRegistryContext.Provider>
  )
}

export type { InteractiveBookSceneProps }
