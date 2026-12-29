import {
  useId,
  useImperativeHandle,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
  type Ref,
} from 'react'
import { createPortal } from 'react-dom'
import { flushSync } from 'react-dom'
import { BookFlipEngine, type TurnFrame, type BookTurnSoundEvent } from './BookFlipEngine'
import styles from './index.module.less'
import {
  archProfile,
  bendMap,
  foldContact,
  foldRoll,
  inverseWidth,
  MAX_CURL_LIFT_RATIO,
  pageCoordinates,
  paperLighting,
  paperProfile,
  rollProfile,
  stackRise,
} from './bookBend'

// Flat reading still needs a bend for the moving leaf.
const profiles = { left: bendMap('left'), right: bendMap('right'), fold: bendMap('fold') }
const leftLighting = paperLighting('left')
const rightLighting = paperLighting('right')
const spreadFilters = ['left', 'right', 'fold'] as const
const flatFilters = ['fold'] as const

// The reflected leaf follows its source stack until the last part of the turn.
// Share this weight between the painted trim and the displacement field.
function foldLeftShare(from: number, to: number, progress: number, single: boolean) {
  if (single) return 0
  const landing = Math.max(0, (progress - 0.84) / 0.16)
  const weight = landing ** 2 * (3 - 2 * landing)
  return from > to ? 1 - weight : weight
}

export interface FlipPage {
  key: string
  content: ReactNode
  className: string
  density?: 'soft' | 'hard'
}

export interface PageFlipHandle {
  next: () => void
  previous: () => void
  goTo: (page: number, animate?: boolean) => void
  getPage: () => number
  close: () => void
  stop: () => void
}

interface PageFlipRendererProps {
  ref: Ref<PageFlipHandle>
  pages: FlipPage[]
  width: number
  height: number
  single: boolean
  rise?: number
  pitch?: number
  edgeDepth?: number
  startPage: number
  interactive: boolean
  showCorners: boolean
  turnStyle?: 'fold' | 'rotate' | 'slide'
  reducedMotion: boolean
  onFlip: (page: number) => void
  onTurning: (turning: boolean) => void
  onTurnStart?: (event: BookTurnSoundEvent) => void
}

/** Keeps React page content mounted while the local engine moves its page shells. */
export default function PageFlipRenderer({
  ref,
  pages,
  width,
  height,
  single,
  rise = 0,
  pitch = 0,
  edgeDepth = 0,
  startPage,
  interactive,
  showCorners,
  turnStyle = 'fold',
  reducedMotion,
  onFlip,
  onTurning,
  onTurnStart,
}: PageFlipRendererProps) {
  const hostRef = useRef<HTMLDivElement>(null)
  // The head of the paper projects above the stage. Reserve space for
  // that displacement without resizing the page or its layout box.
  const headroom = Math.ceil(rise)
  // A diagonal roll may clear either trim, even with the book at 0°.
  const rollMargin = Math.ceil(width * MAX_CURL_LIFT_RATIO)
  const foldTop = headroom + rollMargin
  const filterHeight = height + foldTop + rollMargin
  const paperBounds = useRef({ headroom, edgeDepth, pitch })
  const filterId = `book-bend-${useId().replaceAll(':', '')}`
  const leftMap = useRef<SVGFEDisplacementMapElement>(null)
  const rightMap = useRef<SVGFEDisplacementMapElement>(null)
  const foldMap = useRef<SVGFEDisplacementMapElement>(null)
  const foldImage = useRef<SVGFEImageElement>(null)
  const landingImage = useRef<SVGFEImageElement>(null)
  const landingWeight = useRef<SVGFEColorMatrixElement>(null)
  const creaseProjection = useRef<SVGFEColorMatrixElement>(null)
  const rollDirection = useRef<SVGFEColorMatrixElement>(null)
  const foldBlend = useRef<SVGFECompositeElement>(null)
  type BendFrame = [from: number, to: number, progress: number, crease?: TurnFrame['crease'], stackProgress?: number]
  const updateBend = useRef<(...frame: BendFrame) => void>(() => {})
  const lastFrame = useRef<BendFrame>([startPage, startPage, 0])
  const engineRef = useRef<BookFlipEngine | null>(null)
  const eventsRef = useRef({ onFlip, onTurning, onTurnStart })
  const startPageRef = useRef(startPage)
  const interactionRef = useRef({ interactive, showCorners })
  const turnStyleRef = useRef(turnStyle)
  turnStyleRef.current = turnStyle
  const [activePage, setActivePage] = useState(startPage)
  startPageRef.current = startPage
  interactionRef.current = { interactive, showCorners }
  const [gutterElement] = useState(() => {
    const element = document.createElement('div')
    element.className = styles.readingBinding
    element.setAttribute('aria-hidden', 'true')
    return element
  })
  const [pageElements] = useState(() =>
    pages.map((page) => {
      const element = document.createElement('div')
      element.className = page.className
      element.dataset.density = page.density ?? 'soft'
      const content = document.createElement('div')
      content.className = 'bookFlipContent'
      element.appendChild(content)
      return element
    })
  )

  useLayoutEffect(() => {
    eventsRef.current = { onFlip, onTurning, onTurnStart }
    engineRef.current?.setInteraction(interactive, showCorners && !reducedMotion)
    engineRef.current?.setTurnStyle(turnStyle)
  })

  useLayoutEffect(() => {
    paperBounds.current = { headroom, edgeDepth, pitch }
    updateBend.current = (from, to, progress, crease, stackProgress = progress) => {
      lastFrame.current = [from, to, progress, crease, stackProgress]
      const book = hostRef.current?.parentElement
      if (!book || (!rise && !crease)) return
      const heightAt = (page: number, left: boolean) => {
        const index = page + (left || single ? 0 : 1)
        if ((single && left) || pageElements[index]?.dataset.density !== 'soft') return 0
        const read = page / Math.max(1, pageElements.length - 1)
        return stackRise(left ? read : 1 - read, rise)
      }
      const interpolate = (left: boolean) =>
        heightAt(from, left) * (1 - stackProgress) + heightAt(to, left) * stackProgress
      const left = interpolate(true)
      const right = interpolate(false)
      book.style.setProperty('--book-left-rise', `${left}px`)
      book.style.setProperty('--book-right-rise', `${right}px`)
      book.style.setProperty('--book-left-incline', String(left / width))
      book.style.setProperty('--book-right-incline', String(right / width))
      leftMap.current?.setAttribute('scale', String(2 * left))
      rightMap.current?.setAttribute('scale', String(2 * right))
      // Both sides of the folded leaf must meet at the crease. Follow
      // the source stack until the crease reaches the gutter, then settle.
      const fromLeft = !single && from > to
      const leftShare = foldLeftShare(from, to, progress, single)
      const fold = (leftValue: number, rightValue: number) => leftValue * leftShare + rightValue * (1 - leftShare)
      // Blend the two displacement fields before sampling the printed page.
      // Filtering the ink twice leaves a stair-step along type and rules.
      const roll = crease && foldRoll(crease, width, height, from > to, progress, foldTop, rollMargin)
      if (roll) {
        creaseProjection.current?.setAttribute('values', roll.projection)
        rollDirection.current?.setAttribute('values', roll.displacement)
        book.style.setProperty('--book-roll-angle', `${roll.lightAngle}rad`)
        book.style.setProperty('--book-roll-start', `${roll.lightStart}px`)
        book.style.setProperty('--book-roll-span', `${roll.span}px`)
        book.style.setProperty('--book-roll-strength', String(roll.envelope))
      }
      // A thick stack still supports the fold as it approaches a thinner
      // one. Let the leaf drop only as the cut itself curves into the spine.
      const distance = crease ? (fromLeft ? width - crease.end.x : crease.end.x) : 0
      const edge = paperProfile(distance / width)
      const support = Math.min(1, edge / paperProfile(1))
      const interpolatedRise = fold(left, right)
      const leafRise = interpolatedRise + Math.max(0, (fromLeft ? left : right) - interpolatedRise) * support
      const base = 2 * leafRise
      const scale = base + (roll?.scale ?? 0)
      const ratio = scale ? base / scale : 1
      foldBlend.current?.setAttribute('k2', String(ratio))
      foldBlend.current?.setAttribute('k3', String(1 - ratio))
      foldMap.current?.setAttribute('scale', String(scale))
      // Keep the sewing fixed on the unturned part of the leaf. Sliding
      // the profile with the flap lifts the hinge and opens a triangular gap.
      foldImage.current?.setAttribute('x', String(fromLeft ? 0 : -width))
      if (crease && rise) {
        // A reflected point twice as far out as the crease lands on the
        // sewing. Round the return there without moving the fixed root.
        const offset = 2 * distance
        landingImage.current?.setAttribute('x', String(fromLeft ? -offset : offset - width))
        // Limit the return curve to the foot of the paper, below the
        // running footer. The green channel is the normalized page height.
        const contact = foldContact(crease, distance, width, height, fromLeft ? right : left, leafRise)
        const slope = contact * Math.min(18, filterHeight / (1.5 * rise))
        landingWeight.current?.setAttribute(
          'values',
          `0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 ${slope} 0 0 ${contact - slope * (1 - rollMargin / filterHeight)}`
        )
        // Stop the specular band at the curved paper edge. The cast shadow
        // remains free to fall below it onto the stack.
        const head = fromLeft ? width - crease.start.x : crease.start.x
        book.style.setProperty('--book-crease-head', `${paperProfile(head / width) * leafRise}px`)
        book.style.setProperty('--book-crease-rise', `${edge * leafRise}px`)
      }
      book.style.setProperty('--book-fold-angle', fromLeft ? '270deg' : '90deg')
      book.style.setProperty('--book-fold-spine', fromLeft ? '100%' : '0%')
    }
    updateBend.current(...lastFrame.current)
  }, [rise, pitch, single, pageElements, width, height, headroom, filterHeight, edgeDepth, foldTop, rollMargin])

  useImperativeHandle(
    ref,
    () => ({
      next: () => engineRef.current?.next(),
      previous: () => engineRef.current?.previous(),
      close: () => engineRef.current?.close(),
      stop: () => engineRef.current?.stop(),
      goTo: (page, animate = true) => {
        // Animated routes render around each committed page; only instant jumps prepare the destination here.
        if ((!animate || reducedMotion) && Math.abs(page - (engineRef.current?.getPage() ?? 0)) > 8) {
          flushSync(() => setActivePage(page))
        }
        engineRef.current?.goTo(page, animate)
      },
      getPage: () => engineRef.current?.getPage() ?? 0,
    }),
    [reducedMotion]
  )

  useLayoutEffect(() => {
    const host = hostRef.current
    if (!host) return
    const book = host.parentElement
    const lastPage = pageElements.length - 1
    let engine: BookFlipEngine | null = null

    // Custom properties invalidate the whole book subtree, so only write real changes.
    const writeVar = (name: string, value: string) => {
      if (!book || book.style.getPropertyValue(name) === value) return
      book.style.setProperty(name, value)
    }
    const positionCover = (openness: number, back = false, moving = false) => {
      writeVar('--book-openness', String(Math.max(0, Math.min(1, openness))))
      writeVar('--book-side', back ? '1' : '0')
      book?.toggleAttribute('data-cover-turning', moving)
    }
    const cutAt = (index: number) => (single || pageElements[index]?.dataset.density === 'soft' ? 'block' : 'none')
    const positionPages = (from: number, to = from, progress = 0, reveal?: string) => {
      const page = from + (to - from) * progress
      writeVar('--book-read-progress', String(Math.max(0, Math.min(1, page / Math.max(1, lastPage)))))
      // The last leaf still owns its cut while peeling off a pastedown.
      // Reveal the board only inside the folded corner. In the reverse
      // direction the exposed board must stay completely free of paper.
      const peeling = !single && !!reveal
      const uncoverLeft = peeling && from > to && pageElements[to]?.dataset.density === 'hard'
      const uncoverRight = peeling && from < to && pageElements[to + 1]?.dataset.density === 'hard'
      writeVar('--book-left-cut', cutAt(uncoverLeft ? from : Math.min(from, to)))
      writeVar('--book-right-cut', cutAt((uncoverRight ? from : Math.max(from, to)) + 1))
      writeVar('--book-left-reveal', uncoverLeft ? reveal : 'none')
      writeVar('--book-right-reveal', uncoverRight ? reveal : 'none')
    }
    const syncFrame = (frame: TurnFrame | null) => {
      book?.toggleAttribute('data-book-animating', !!frame)
      if (!frame) {
        book?.removeAttribute('data-cover-closing')
        const page = engine?.getPage() ?? startPageRef.current
        positionPages(page)
        updateBend.current(page, page, 0)
        positionCover(page > 0 && page < lastPage ? 1 : 0, page === lastPage)
        return
      }
      const { from, to, progress, preview } = frame
      if (!preview && (to === 0 || to === lastPage)) {
        book?.setAttribute('data-cover-closing', to === 0 ? 'front' : 'back')
      } else {
        book?.removeAttribute('data-cover-closing')
      }
      // The paper stack width rides this value, so it has to move every frame;
      // quantising it makes the edge strip jump at the start of a turn.
      // Hover curls a corner without transferring any leaves to the other stack.
      const stackProgress = preview ? 0 : progress
      positionPages(from, to, stackProgress, frame.revealClipPath)
      updateBend.current(from, to, progress, frame.crease, stackProgress)
      if (preview) {
        positionCover(1, to === lastPage || from === lastPage)
      } else if (from === 0 && to > 0) {
        positionCover(progress, false, true)
      } else if (to === 0) {
        positionCover(1 - progress, false, true)
      } else if (to === lastPage) {
        positionCover(1 - progress, true, true)
      } else if (from === lastPage) {
        positionCover(progress, true, true)
      } else {
        positionCover(1)
      }
    }

    engine = new BookFlipEngine({
      host,
      pages: pageElements,
      width,
      height,
      single,
      startPage: startPageRef.current,
      interactive: interactionRef.current.interactive,
      showCorners: interactionRef.current.showCorners && !reducedMotion,
      turnStyle: turnStyleRef.current,
      reducedMotion,
      onPage: (page) => {
        setActivePage(page)
        eventsRef.current.onFlip(page)
      },
      onTurning: (turning) => eventsRef.current.onTurning(turning),
      getPaperBounds: (from, to, progress) => {
        const { headroom, edgeDepth, pitch } = paperBounds.current
        if (!headroom) return { headroom: rollMargin, footroom: rollMargin, foreEdge: 0 }
        const read = (from + (to - from) * progress) / Math.max(1, lastPage)
        const left = foldLeftShare(from, to, progress, single)
        const stack = read * left + (1 - read) * (1 - left)
        return {
          pitch,
          headroom: headroom + rollMargin,
          footroom: rollMargin,
          foreEdge: Math.max(0.7, edgeDepth * stack),
        }
      },
      onFrame: syncFrame,
      onTurnStart: (event) => eventsRef.current.onTurnStart?.(event),
      gutter: gutterElement,
    })
    engineRef.current = engine
    syncFrame(null)

    return () => {
      engine?.destroy()
      engineRef.current = null
      book?.removeAttribute('data-book-animating')
      book?.removeAttribute('data-cover-closing')
      book?.removeAttribute('data-cover-turning')
    }
  }, [width, height, single, reducedMotion, pageElements, gutterElement, rollMargin])

  return (
    <>
      <svg width="0" height="0" aria-hidden="true" style={{ position: 'absolute' }}>
        <defs>
          {(rise > 0 ? spreadFilters : flatFilters).map((side) => (
            <filter
              key={side}
              id={`${filterId}-${side}`}
              filterUnits="userSpaceOnUse"
              x="0"
              y={-foldTop}
              width={width}
              height={filterHeight}
              colorInterpolationFilters="sRGB"
            >
              <feImage
                ref={side === 'fold' ? foldImage : undefined}
                href={profiles[side]}
                x="0"
                y={-foldTop}
                width={side === 'fold' ? 2 * width : width}
                height={filterHeight}
                preserveAspectRatio="none"
                result="profile"
              />
              {side === 'fold' && (
                <>
                  <feImage
                    href={pageCoordinates}
                    y={-foldTop}
                    width={width}
                    height={filterHeight}
                    preserveAspectRatio="none"
                    result="coordinates"
                  />
                  {rise > 0 && !single && (
                    <>
                      <feColorMatrix ref={landingWeight} type="matrix" result="contact" />
                      <feImage
                        ref={landingImage}
                        href={profiles.fold}
                        y={-foldTop}
                        width={2 * width}
                        height={filterHeight}
                        preserveAspectRatio="none"
                      />
                      <feComposite in2="contact" operator="in" />
                      <feBlend in2="profile" mode="darken" result="landing" />
                    </>
                  )}
                  <feColorMatrix in="coordinates" ref={creaseProjection} type="matrix" result="projection" />
                  <feColorMatrix in="projection" values="0 0 0 0 1  0 0 1 0 0  0 0 0 0 0  0 0 0 0 1" result="span" />
                  <feComponentTransfer in="projection" result="distances">
                    <feFuncB type="table" tableValues={inverseWidth} />
                  </feComponentTransfer>
                  {/* Red keeps an absolute curl radius. Green follows the
                      span from the oblique crease to the outer edge. */}
                  <feColorMatrix values="0 0 0 0 .25  0 0 1 0 0  0 0 0 0 0  0 0 0 0 1" />
                  <feComposite in2="distances" operator="arithmetic" k1="4" />
                  <feComponentTransfer>
                    <feFuncR type="table" tableValues={rollProfile} />
                    <feFuncG type="table" tableValues={archProfile} />
                  </feComponentTransfer>
                  <feComposite in2="span" operator="arithmetic" k1="1" />
                  <feGaussianBlur stdDeviation="1.2" edgeMode="duplicate" />
                  <feColorMatrix ref={rollDirection} type="matrix" result="roll" />
                  <feComposite
                    ref={foldBlend}
                    in={rise > 0 && !single ? 'landing' : 'profile'}
                    in2="roll"
                    operator="arithmetic"
                    result="combined"
                  />
                </>
              )}
              <feDisplacementMap
                ref={side === 'left' ? leftMap : side === 'right' ? rightMap : foldMap}
                in="SourceGraphic"
                in2={side === 'fold' ? 'combined' : 'profile'}
                xChannelSelector="R"
                yChannelSelector="G"
              />
            </filter>
          ))}
        </defs>
      </svg>
      <div
        ref={hostRef}
        className={styles.flipHost}
        style={
          {
            '--book-headroom': `${headroom}px`,
            '--book-left-surface-light': leftLighting,
            '--book-right-surface-light': rightLighting,
            '--book-left-bend': `url(#${filterId}-left)`,
            '--book-right-bend': `url(#${filterId}-right)`,
            '--book-fold-bend': `url(#${filterId}-fold)`,
          } as CSSProperties
        }
      />
      {pages.map((page, index) =>
        index < 2 || index >= pages.length - 2 || Math.abs(index - activePage) <= 8
          ? createPortal(page.content, pageElements[index].firstElementChild!, page.key)
          : null
      )}
    </>
  )
}
