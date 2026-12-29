import { calculateBookCurl, type BookCurlGeometry, type BookCurlShadow } from './bookCurlGeometry'
import { unprojectPointerFromStage } from './bookOpenGeometry'

type Direction = 'forward' | 'back'
type Corner = 'top' | 'bottom'

interface Point {
  x: number
  y: number
}

export interface TurnFrame {
  from: number
  to: number
  direction: Direction
  progress: number
  preview: boolean
  crease?: BookCurlShadow
  revealClipPath?: string
}

export interface BookTurnSoundEvent {
  kind: 'page' | 'cover'
  sequence: boolean
  duration: number
  /** Progress per second. Fast flicks whoosh; slow drags rustle. */
  velocity?: number
}

export interface BookFlipEngineOptions {
  host: HTMLElement
  pages: HTMLElement[]
  width: number
  height: number
  single: boolean
  startPage: number
  interactive: boolean
  showCorners: boolean
  reducedMotion: boolean
  /** Page-turn rendering: soft fold, whole-leaf rotateY, or a flat slide. */
  turnStyle?: 'fold' | 'rotate' | 'slide'
  onPage: (page: number) => void
  onTurning: (turning: boolean) => void
  getPaperBounds?: (
    from: number,
    to: number,
    progress: number
  ) => { headroom: number; footroom: number; foreEdge: number; pitch?: number }
  onFrame: (frame: TurnFrame | null) => void
  onTurnStart?: (event: BookTurnSoundEvent) => void
  /** Binding gutter layer: above flat spread pages, below the turning leaf. */
  gutter?: HTMLElement
}

interface Turn {
  fromSpread: number
  toSpread: number
  direction: Direction
  corner: Corner
  progress: number
  pointerY: number
  preview: boolean
  front: HTMLElement
  back: HTMLElement
  temporaryFace: HTMLElement | null
  hard: boolean
  slide: boolean
  /** A horizontal pull keeps the bottom edge anchored and the crease vertical. */
  level?: boolean
}

/** Height of the leaf's free corner at mid-turn, as a fraction of the page. */
const CORNER_ARC = 0.42

interface PointerTrack {
  id: number
  kind: string
  start: Point
  direction: Direction
  corner: Corner
  cornerHit: boolean
  /** Mouse grab that started on the outer trim rather than a corner. */
  edgeHit: boolean
  /** Edge interactions turn the whole leaf (rotateY), not a corner fold. */
  whole: boolean
  /** Edge interactions slide the leaf flat instead of folding it. */
  slide: boolean
  /** Middle-band grab: crease stays vertical from head to tail. */
  level: boolean
  tapEligible: boolean
  startedAt: number
  dragging: boolean
  verticalGesture: boolean
}

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value))
const ease = (t: number) => 1 - (1 - t) ** 3
/** A leaf accelerates off the spread and settles onto the next one. */
const easeTurn = (t: number) => (t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2)

/** DOM and input engine for InteractiveBook. React owns each page's content. */
export class BookFlipEngine {
  private readonly options: BookFlipEngineOptions
  private readonly stage: HTMLDivElement
  private readonly shadowMask: HTMLDivElement
  private readonly shadow: HTMLDivElement
  private readonly cast: HTMLDivElement
  private readonly spreads: number[][]
  private spread = 0
  private turn: Turn | null = null
  private pointer: PointerTrack | null = null
  private animationFrame = 0
  private animationToken = 0
  private previewAnimating = false
  private previewTarget: { progress: number; pointerY: number } | null = null
  private turning = false
  private destinationSpread: number | null = null
  private navigationDuration = 900
  private sequential = false
  private destroyed = false
  private interactive: boolean
  private showCorners: boolean
  private turnStyle: 'fold' | 'rotate' | 'slide'

  constructor(options: BookFlipEngineOptions) {
    this.options = options
    this.interactive = options.interactive
    this.showCorners = options.showCorners
    this.turnStyle = options.turnStyle ?? 'fold'
    this.spreads = this.makeSpreads(options.pages.length, options.single)
    this.stage = document.createElement('div')
    this.stage.className = 'bookFlipStage'
    this.stage.style.width = `${options.width * (options.single ? 1 : 2)}px`
    this.stage.style.height = `${options.height}px`
    this.shadowMask = document.createElement('div')
    this.shadowMask.className = 'bookFlipShadowMask'
    this.shadow = document.createElement('div')
    this.shadow.className = 'bookFlipShadow'
    this.shadowMask.appendChild(this.shadow)
    this.cast = document.createElement('div')
    this.cast.className = 'bookFlipCast'
    this.cast.setAttribute('aria-hidden', 'true')
    this.stage.append(...options.pages, ...(options.gutter ? [options.gutter] : []), this.cast, this.shadowMask)
    options.host.appendChild(this.stage)
    this.spread = this.findSpread(options.startPage)
    this.paintStatic()
    this.stage.addEventListener('pointerdown', this.onPointerDown)
    this.stage.addEventListener('pointermove', this.onPointerMove)
    this.stage.addEventListener('pointerup', this.onPointerUp)
    this.stage.addEventListener('pointercancel', this.onPointerCancel)
    this.stage.addEventListener('pointerleave', this.onPointerLeave)
    options.onPage(this.getPage())
    options.onTurning(false)
  }

  getPage(): number {
    return this.spreads[this.spread]?.[0] ?? 0
  }

  setTurnStyle(style: 'fold' | 'rotate' | 'slide'): void {
    this.turnStyle = style
  }

  setInteraction(interactive: boolean, showCorners: boolean): void {
    this.interactive = interactive
    this.showCorners = showCorners
    if ((!interactive || !showCorners) && this.turn?.preview) this.cancelPreview()
  }

  next(): void {
    this.navigate(this.spread + 1, true)
  }

  previous(): void {
    this.navigate(this.spread - 1, true)
  }

  goTo(page: number, animate = true): void {
    if (!Number.isFinite(page) || this.destroyed) return
    this.releasePointer()
    const target = this.findSpread(page)
    if (this.turn) this.cancelTurn()
    this.destinationSpread = null
    if (target === this.spread) return
    if (!animate || this.options.reducedMotion) {
      this.spread = target
      this.paintStatic()
      this.options.onPage(this.getPage())
      return
    }
    const distance = Math.abs(target - this.spread)
    this.sequential = distance > 1
    this.destinationSpread = target
    this.navigationDuration = distance === 1 ? 900 : clamp(2400 / distance, 140, 520)
    this.advanceToDestination()
  }

  stop(): void {
    if (!this.destroyed) {
      this.releasePointer()
      this.cancelTurn()
    }
  }

  /** Fold the current spread shut without visiting any intervening pages. */
  close(): void {
    if (this.destroyed) return
    this.releasePointer()
    if (this.spread === 0 && this.turn && !this.options.reducedMotion) {
      this.destinationSpread = null
      this.sequential = false
      this.animateTo(0, false, 600, () => this.options.onPage(0))
      return
    }
    this.cancelTurn()
    if (this.spread === 0) {
      this.options.onPage(0)
      return
    }
    if (this.options.reducedMotion) {
      this.goTo(0, false)
      return
    }
    if (this.startTurn('back', 'bottom', false, 0)) this.animateTo(1, true, 800)
  }

  destroy(): void {
    if (this.destroyed) return
    this.destroyed = true
    this.destinationSpread = null
    this.cancelAnimation()
    this.stage.removeEventListener('pointerdown', this.onPointerDown)
    this.stage.removeEventListener('pointermove', this.onPointerMove)
    this.stage.removeEventListener('pointerup', this.onPointerUp)
    this.stage.removeEventListener('pointercancel', this.onPointerCancel)
    this.stage.removeEventListener('pointerleave', this.onPointerLeave)
    this.releasePointer()
    this.turn = null
    this.stage.remove()
    this.setTurning(false)
    this.options.onFrame(null)
  }

  private makeSpreads(count: number, single: boolean): number[][] {
    if (single) return Array.from({ length: count }, (_, index) => [index])
    const spreads: number[][] = count ? [[0]] : []
    for (let index = 1; index < count; index += 2) {
      spreads.push(index + 1 < count ? [index, index + 1] : [index])
    }
    return spreads
  }

  private findSpread(page: number): number {
    const index = this.spreads.findIndex((spread) =>
      spread.includes(clamp(Math.trunc(page), 0, this.options.pages.length - 1))
    )
    return index < 0 ? 0 : index
  }

  private navigate(
    target: number,
    animate: boolean,
    corner: Corner = 'bottom',
    whole = this.turnStyle === 'rotate',
    slide = this.turnStyle === 'slide',
    level = this.turnStyle === 'fold'
  ): void {
    if (target < 0 || target >= this.spreads.length || target === this.spread || this.destroyed) return
    this.releasePointer()
    if (this.turn) this.cancelTurn()
    this.destinationSpread = null
    this.sequential = false
    if (!animate || this.options.reducedMotion) {
      this.spread = target
      this.paintStatic()
      this.options.onPage(this.getPage())
      return
    }
    const direction: Direction = target > this.spread ? 'forward' : 'back'
    const turn = this.startTurn(direction, corner, false, undefined, whole, slide, level)
    if (!turn) return
    this.animateTo(1, true, 900)
  }

  private advanceToDestination(): void {
    const target = this.destinationSpread
    if (target === null || this.destroyed) return
    if (target === this.spread) {
      this.destinationSpread = null
      this.setTurning(false)
      return
    }
    const turn = this.startTurn(
      target > this.spread ? 'forward' : 'back',
      'bottom',
      false,
      undefined,
      false,
      false,
      this.turnStyle === 'fold'
    )
    if (!turn) {
      this.destinationSpread = null
      this.setTurning(false)
      return
    }
    const settlingDuration = turn.hard ? 600 : turn.toSpread === target ? 420 : 0
    this.animateTo(1, true, Math.max(this.navigationDuration, settlingDuration))
  }

  private startTurn(
    direction: Direction,
    corner: Corner,
    preview: boolean,
    target?: number,
    whole = false,
    slide = false,
    level = false
  ): Turn | null {
    const toSpread = target ?? this.spread + (direction === 'forward' ? 1 : -1)
    if (toSpread < 0 || toSpread >= this.spreads.length) return null
    if (this.turn) this.cancelTurn()
    const current = this.spreads[this.spread]
    const destination = this.spreads[toSpread]
    const frontIndex = this.options.single
      ? current[0]
      : direction === 'forward'
        ? current[current.length - 1]
        : current[0]
    const backIndex = this.options.single
      ? destination[0]
      : direction === 'forward'
        ? destination[0]
        : destination[destination.length - 1]
    const front = this.options.pages[frontIndex]
    const back = this.options.pages[backIndex]
    if (!front || !back) return null
    const hard = whole || front.dataset.density === 'hard' || back.dataset.density === 'hard'
    // Project a level pull upwards from the foot. Anchoring it at the head
    // magnified the lower corner down past the board on tilted spreads.
    const anchor: Corner = level ? 'bottom' : corner
    const turn: Turn = {
      fromSpread: this.spread,
      toSpread,
      direction,
      corner: anchor,
      progress: 0,
      pointerY: anchor === 'top' ? 0 : this.options.height,
      preview,
      front,
      back,
      temporaryFace: null,
      hard,
      /* Covers always swing on their hinge; page styles never override them. */
      slide: slide && !hard,
      level: level && !hard,
    }
    this.turn = turn
    this.prepareTurn(turn)
    if (!preview) this.setTurning(true)
    this.paintTurn(turn)
    return turn
  }

  private prepareTurn(turn: Turn): void {
    this.paintStatic()
    this.stage.classList.toggle('bookFlipSoftActive', !turn.hard)
    const { width, height, single, pages } = this.options
    const destination = this.spreads[turn.toSpread]
    destination.forEach((index, slot) => {
      const page = pages[index]
      const x = single ? 0 : destination.length === 1 ? (index === 0 ? width : 0) : slot * width
      this.placePage(page, x, height, destination.length === 1 && index === 0 ? 'right' : slot === 0 ? 'left' : 'right')
      page.style.zIndex = '2'
    })
    const from = this.spreads[turn.fromSpread]
    from.forEach((index, slot) => {
      const page = pages[index]
      const x = single ? 0 : from.length === 1 ? (index === 0 ? width : 0) : slot * width
      this.placePage(page, x, height, from.length === 1 && index === 0 ? 'right' : slot === 0 ? 'left' : 'right')
      page.style.zIndex = '3'
    })
    const frontX = single ? 0 : turn.direction === 'forward' ? width : 0
    const backX = single ? 0 : turn.direction === 'forward' ? 0 : width
    this.placePage(turn.front, frontX, height, single || turn.direction === 'forward' ? 'right' : 'left')
    this.placePage(turn.back, backX, height, single || turn.direction === 'back' ? 'right' : 'left')
    if (!turn.hard && !turn.slide) {
      if (single) {
        const temporaryFace = turn.front.cloneNode(true) as HTMLElement
        const originalScrollers = turn.front.querySelectorAll<HTMLElement>('[data-book-scroll]')
        const copiedScrollers = temporaryFace.querySelectorAll<HTMLElement>('[data-book-scroll]')
        originalScrollers.forEach((scroller, index) => {
          copiedScrollers[index].scrollTop = scroller.scrollTop
          copiedScrollers[index].scrollLeft = scroller.scrollLeft
        })
        // The reverse face has no second bookmark.
        temporaryFace.querySelector('[data-book-ribbon]')?.remove()
        temporaryFace.inert = true
        temporaryFace.setAttribute('aria-hidden', 'true')
        temporaryFace.removeAttribute('id')
        temporaryFace.querySelectorAll('[id]').forEach((element) => element.removeAttribute('id'))
        temporaryFace.style.pointerEvents = 'none'
        this.stage.insertBefore(temporaryFace, this.shadowMask)
        this.placePage(temporaryFace, frontX, height, 'right')
        temporaryFace.style.zIndex = '6'
        temporaryFace.classList.add('bookFlipMirrorContent')
        turn.temporaryFace = temporaryFace
      } else {
        turn.back.style.left = `${frontX}px`
        turn.back.classList.add('bookFlipMirrorContent')
      }
      // The folded sheet is allowed to leave the page box; clipping it to the
      // book outline cut the lifted paper short at the edges.
      // A hover only clips the resting sheet. Keep its filter and raster
      // unchanged until a drag actually lifts the page.
      if (!turn.preview) turn.front.classList.add('bookFlipTurning')
      ;(turn.temporaryFace ?? turn.back).classList.add('bookFlipTurning')
    }
    if (single && turn.hard) {
      if (turn.toSpread === 0 || turn.toSpread === this.spreads.length - 1) {
        turn.front.classList.add('bookFlipUnderCover')
      } else if (turn.fromSpread === 0 || turn.fromSpread === this.spreads.length - 1) {
        turn.back.classList.add('bookFlipUnderCover')
      }
    }
    turn.front.classList.remove('--simple')
    turn.back.classList.remove('--simple')
    /* Soft curls leave the spine edge flat, so the leaf stays under the gutter overlay. */
    turn.front.style.zIndex = !turn.hard && !turn.slide ? '3' : '5'
    turn.back.style.zIndex = '6'
    if (!turn.preview) turn.front.style.backfaceVisibility = 'hidden'
    turn.back.style.backfaceVisibility = 'hidden'
    if (!turn.hard && !turn.slide) {
      // Hint the compositor once per turn instead of re-rasterizing the spread twice a frame.
      const fold = turn.temporaryFace ?? turn.back
      this.cast.style.left = fold.style.left
      this.cast.style.width = fold.style.width
      if (!turn.preview) turn.front.style.willChange = 'clip-path, transform'
      fold.style.willChange = 'clip-path, transform'
    }
  }

  private paintTurn(turn: Turn): void {
    const { width, height, single } = this.options
    const p = clamp(turn.progress, 0, 1)
    turn.progress = p
    let curl: BookCurlGeometry | undefined
    if (turn.slide) {
      /* Flat paper: the leaf travels sideways without bending, so the next page
         is uncovered by pure translation and no curl geometry is involved. */
      turn.front.style.clipPath = ''
      turn.back.style.clipPath = ''
      turn.front.style.transformOrigin = ''
      turn.front.style.transform = `translate3d(${turn.direction === 'forward' ? -p * width : p * width}px, 0, 0)`
      turn.front.style.zIndex = '5'
      turn.front.style.visibility = 'visible'
      turn.back.style.transform = ''
      turn.back.style.zIndex = '2'
      this.shadow.style.top = '0'
      this.shadow.style.height = `${height}px`
      this.shadow.style.width = `${Math.max(18, width * 0.12)}px`
      this.shadow.style.filter = 'blur(4px)'
      this.shadow.style.maskImage = 'linear-gradient(to bottom, transparent, #000 10%, #000 90%, transparent)'
      const edge = turn.direction === 'forward' ? width * (single ? 0 : 1) - p * width : p * width
      this.shadow.style.left = `${edge - (turn.direction === 'forward' ? width * 0.06 : 0)}px`
      this.shadow.style.transform = ''
      const slideShade = 0.14 * Math.sin(Math.PI * p) ** 0.6
      this.shadow.style.background = `linear-gradient(to right, transparent, rgb(30 27 22 / ${slideShade}) 45%, transparent)`
    } else if (turn.hard) {
      const angle = 180 * p
      const closingBackCover =
        single &&
        turn.direction === 'forward' &&
        turn.toSpread === this.spreads.length - 1 &&
        turn.back.dataset.density === 'hard'
      const closingFrontCover =
        single && turn.direction === 'back' && turn.toSpread === 0 && turn.back.dataset.density === 'hard'
      turn.front.style.clipPath = ''
      turn.back.style.clipPath = ''
      if (closingBackCover) {
        // The back board swings in from the right; the last inside page stays beneath it.
        turn.front.style.transform = ''
        turn.front.style.zIndex = '2'
        turn.back.style.transformOrigin = '100% 50%'
        turn.back.style.transform = `rotateY(${180 - angle}deg)`
        turn.back.style.zIndex = '5'
        turn.back.style.visibility = 'visible'
      } else if (closingFrontCover) {
        // The front board swings in from the left without lifting the first inside page.
        turn.front.style.transform = ''
        turn.front.style.zIndex = '2'
        turn.back.style.transformOrigin = '0 50%'
        turn.back.style.transform = `rotateY(${-180 + angle}deg)`
        turn.back.style.zIndex = '5'
        turn.back.style.visibility = 'visible'
      } else if (single) {
        turn.front.style.transformOrigin = turn.direction === 'forward' ? '0 50%' : '100% 50%'
        turn.front.style.transform = `rotateY(${turn.direction === 'forward' ? -angle : angle}deg)`
        turn.back.style.transform = ''
        turn.back.style.zIndex = '2'
        turn.back.style.visibility = 'visible'
        turn.front.style.visibility = p < 0.995 ? 'visible' : 'hidden'
      } else if (turn.direction === 'forward') {
        turn.front.style.transformOrigin = '0 50%'
        turn.front.style.transform = `rotateY(${-angle}deg)`
        turn.back.style.transformOrigin = '100% 50%'
        turn.back.style.transform = `rotateY(${180 - angle}deg)`
      } else {
        turn.front.style.transformOrigin = '100% 50%'
        turn.front.style.transform = `rotateY(${angle}deg)`
        turn.back.style.transformOrigin = '0 50%'
        turn.back.style.transform = `rotateY(${-180 + angle}deg)`
      }
      this.shadow.style.left = `${closingBackCover ? width : closingFrontCover ? 0 : turn.direction === 'forward' ? width * (single ? 0 : 1) : width * (single ? 1 : 0)}px`
      this.shadow.style.top = '0'
      /* A wide, blurred band reads as cast light instead of a grey bar; the mask
         fades it out at the head and tail the way a page shadow really falls. */
      this.shadow.style.width = `${Math.max(28, width * 0.22)}px`
      this.shadow.style.height = `${height}px`
      this.shadow.style.filter = 'blur(6px)'
      this.shadow.style.maskImage = 'linear-gradient(to bottom, transparent, #000 12%, #000 88%, transparent)'
      this.shadow.style.transform = `translateX(${turn.direction === 'forward' ? -p * width : p * width}px)`
      const shade = 0.17 * Math.sin(Math.PI * p) ** 0.55
      this.shadow.style.background = `linear-gradient(to right, transparent, rgb(30 27 22 / ${shade * 0.4}) 24%, rgb(30 27 22 / ${shade}) 52%, transparent 100%)`
    } else {
      curl = this.paintSoftTurn(turn)
    }
    const hasShadow = turn.slide || turn.hard || curl?.shadow
    this.shadow.style.display = hasShadow && p > 0.001 && p < 0.999 ? 'block' : 'none'
    this.options.onFrame({
      from: this.spreads[turn.fromSpread][0],
      to: this.spreads[turn.toSpread][0],
      direction: turn.direction,
      progress: p,
      preview: turn.preview,
      crease: curl?.shadow ?? undefined,
      revealClipPath: curl?.revealClipPath,
    })
  }

  private paintSoftTurn(turn: Turn): BookCurlGeometry {
    const { width, height, single } = this.options
    const localX = width * (1 - 2 * turn.progress)
    // The free corner has less room to twist as the sheet comes to rest.
    // Limit the lift continuously, even if the pointer stays far off-axis.
    const edge = turn.corner === 'top' ? 0 : height
    const free = 1 - turn.progress
    const limit = width * free * (0.7 + free)
    const lift = limit > 0 ? limit * Math.tanh((turn.pointerY - edge) / limit) : 0
    const geometry = calculateBookCurl({
      ...this.options.getPaperBounds?.(
        this.spreads[turn.fromSpread][0],
        this.spreads[turn.toSpread][0],
        turn.preview ? 0 : turn.progress
      ),
      pageWidth: width,
      pageHeight: height,
      corner: turn.corner,
      pointer: { x: localX, y: edge + lift },
      direction: turn.direction,
    })
    turn.front.style.clipPath = geometry.frontClipPath
    turn.front.style.transform = ''
    const fold = turn.temporaryFace ?? turn.back
    fold.style.clipPath = geometry.flapClipPath
    fold.style.transformOrigin = '0 0'
    fold.style.transform = geometry.flapTransform
    fold.style.backfaceVisibility = 'visible'
    if (single) {
      turn.back.style.zIndex = '2'
    }
    // The cast shadow follows the flap. Keep the contact shadow on the exposed stack.
    const curl = Math.sin(Math.PI * geometry.progress)
    const offset = Math.min(16, width * 0.045) * curl
    this.cast.style.opacity = String(0.16 * curl)
    this.cast.style.filter = `blur(${4 + offset * 0.5}px)`
    this.cast.style.transform = `translate(${turn.direction === 'forward' ? offset : -offset}px, ${offset * 0.4}px) ${geometry.flapTransform}`
    this.cast.style.setProperty('--fold-outline', geometry.flapClipPath)
    if (!geometry.shadow) return geometry
    this.shadow.style.left = `${geometry.shadow.center.x + (single ? 0 : turn.direction === 'forward' ? width : 0)}px`
    this.shadow.style.top = `${geometry.shadow.center.y}px`
    const breadth = Math.min(76, width * 0.22) * (0.55 + 0.45 * curl)
    this.shadow.style.width = `${clamp(geometry.shadow.length * 0.2, 6, Math.max(6, breadth))}px`
    this.shadow.style.height = `${geometry.shadow.length + 2}px`
    this.shadow.style.transform = `translate(-50%, -50%) rotate(${geometry.shadow.angle - Math.PI / 2}rad)`
    this.shadow.style.setProperty('--fold-strength', String(Math.min(1, Math.sqrt(curl * 2.5))))
    this.shadow.style.setProperty('--fold-direction', turn.direction === 'forward' ? '90deg' : '270deg')
    this.shadow.style.background = ''
    this.shadow.style.maskImage = ''
    this.shadow.style.filter = ''
    return geometry
  }

  private paintStatic(): void {
    const { pages, width, height, single } = this.options
    this.stage.classList.remove('bookFlipSoftActive')
    const spread = this.spreads[this.spread] ?? []
    pages.forEach((page, index) => {
      // Never hide a page that stays on screen: toggling display forces the browser to
      // throw away its raster, which shows up as a repaint right after a turn.
      const visible = spread.includes(index)
      page.style.visibility = ''
      page.style.transform = ''
      page.style.transformOrigin = ''
      page.style.clipPath = ''
      page.style.backfaceVisibility = ''
      page.style.willChange = ''
      page.classList.remove(
        '--left',
        '--right',
        '--simple',
        'bookFlipMirrorContent',
        'bookFlipTurning',
        'bookFlipUnderCover'
      )
      page.inert = !visible
      page.setAttribute('aria-hidden', String(!visible))
      if (visible) return
      page.style.display = 'none'
      page.style.zIndex = ''
    })
    spread.forEach((index, slot) => {
      const x = single ? 0 : spread.length === 1 ? (index === 0 ? width : 0) : slot * width
      const side = single ? 'right' : spread.length === 1 && index === 0 ? 'right' : slot === 0 ? 'left' : 'right'
      this.placePage(pages[index], x, height, side)
      pages[index].classList.add('--simple')
      pages[index].style.zIndex = '1'
    })
    this.shadow.style.display = 'none'
    if (!this.turn) this.options.onFrame(null)
  }

  private placePage(page: HTMLElement, x: number, height: number, side: 'left' | 'right'): void {
    page.style.display = 'block'
    page.style.position = 'absolute'
    page.style.left = `${x}px`
    page.style.top = '0'
    page.style.width = `${this.options.width}px`
    page.style.height = `${height}px`
    page.classList.toggle('--left', side === 'left')
    page.classList.toggle('--right', side === 'right')
  }

  /** Free-corner height while the leaf is airborne; both ends sit flat. */
  private cornerArc(progress: number, corner: Corner): number {
    const height = this.options.height
    const swing = Math.sin(Math.PI * clamp(progress, 0, 1)) * height * CORNER_ARC
    return corner === 'top' ? swing : height - swing
  }

  private animateTo(target: number, commit: boolean, duration: number, onCancel?: () => void, velocity?: number): void {
    const turn = this.turn
    if (!turn) return
    this.cancelAnimation()
    const token = this.animationToken
    const begin = performance.now()
    const start = turn.progress
    const startY = turn.pointerY
    const cornerY = turn.corner === 'top' ? 0 : this.options.height
    const actualDuration = Math.max(80, duration * Math.abs(target - start))
    if (commit)
      this.options.onTurnStart?.({
        kind: turn.hard ? 'cover' : 'page',
        sequence: this.sequential,
        duration: actualDuration,
        ...(turn.hard ? {} : { velocity: velocity ?? Math.abs(target - start) / (actualDuration / 1000) }),
      })
    const tick = (now: number) => {
      if (this.destroyed || token !== this.animationToken || this.turn !== turn) return
      const t = clamp((now - begin) / actualDuration, 0, 1)
      const interpolation = turn.hard ? ease(t) : easeTurn(t)
      const progress = start + (target - start) * interpolation
      // A delayed frame must not skip the hinge and its attached reading layers.
      // Keep the case and decorations on the same bounded presentation progress.
      turn.progress = turn.hard ? clamp(progress, turn.progress - 0.1, turn.progress + 0.1) : progress
      if (turn.hard) {
        turn.pointerY = startY + (cornerY - startY) * interpolation
      } else {
        // A lifted corner swings up over the spine and settles back down. Keeping
        // the corner off the page's own edge turns the crease into a diagonal
        // fold instead of a door swinging on the spine.
        if (!turn.level) {
          const arc = this.cornerArc(turn.progress, turn.corner)
          turn.pointerY = clamp(startY + arc - this.cornerArc(start, turn.corner), 0, this.options.height)
        }
      }
      this.paintTurn(turn)
      if (t < 1 || Math.abs(turn.progress - target) > 0.0001) {
        this.animationFrame = requestAnimationFrame(tick)
      } else if (commit) {
        this.finishTurn()
      } else {
        this.cancelTurn()
        onCancel?.()
      }
    }
    this.animationFrame = requestAnimationFrame(tick)
  }

  private finishTurn(): void {
    const turn = this.turn
    if (!turn) return
    this.cancelAnimation()
    this.spread = turn.toSpread
    turn.temporaryFace?.remove()
    this.turn = null
    this.paintStatic()
    this.options.onPage(this.getPage())
    if (this.destinationSpread !== null) this.advanceToDestination()
    else this.setTurning(false)
  }

  private cancelTurn(): void {
    this.destinationSpread = null
    this.sequential = false
    this.cancelAnimation()
    this.turn?.temporaryFace?.remove()
    this.turn = null
    this.paintStatic()
    this.setTurning(false)
  }

  private releasePointer(): void {
    const pointer = this.pointer
    this.pointer = null
    if (pointer && this.stage.hasPointerCapture(pointer.id)) this.stage.releasePointerCapture(pointer.id)
  }

  private cancelPreview(): void {
    if (this.turn?.preview && (!this.animationFrame || this.previewAnimating)) this.animateTo(0, false, 180)
  }

  private cancelAnimation(): void {
    this.animationToken++
    cancelAnimationFrame(this.animationFrame)
    this.animationFrame = 0
    this.previewAnimating = false
    this.previewTarget = null
  }

  private updatePreview(turn: Turn, point: Point): void {
    const { width, height, single } = this.options
    const outerEdge = width * (single ? 1 : 2)
    const distanceFromEdge = turn.direction === 'forward' ? outerEdge - point.x : point.x
    const minPull = Math.min(18, width * 0.06)
    const maxPull = Math.min(28, width * 0.09)
    const pull = clamp(minPull + distanceFromEdge * 0.12, minPull, maxPull)
    const minCornerInset = Math.min(20, height * 0.06)
    const maxCornerInset = Math.min(28, height * 0.08)
    const verticalDistance = turn.corner === 'top' ? point.y : height - point.y
    const cornerInset = clamp(verticalDistance, minCornerInset, maxCornerInset)
    const target = {
      progress: pull / (2 * width),
      pointerY: turn.corner === 'top' ? cornerInset : height - cornerInset,
    }

    if (this.previewAnimating) {
      this.previewTarget = target
      return
    }
    if (
      !this.animationFrame &&
      Math.abs(turn.progress - target.progress) < 0.0001 &&
      Math.abs(turn.pointerY - target.pointerY) < 0.1
    )
      return

    // A returning corner can resume from its current pose instead of restarting flat.
    this.cancelAnimation()
    this.previewTarget = target
    this.previewAnimating = true
    const token = this.animationToken
    let previous = performance.now()
    const tick = (now: number) => {
      if (this.destroyed || token !== this.animationToken || this.turn !== turn || !this.previewTarget) return
      const follow = ease(clamp((now - previous) / 150, 0, 1))
      turn.progress += (this.previewTarget.progress - turn.progress) * follow
      turn.pointerY += (this.previewTarget.pointerY - turn.pointerY) * follow
      previous = now
      const settled =
        Math.abs(turn.progress - this.previewTarget.progress) < 0.0001 &&
        Math.abs(turn.pointerY - this.previewTarget.pointerY) < 0.1
      if (settled) {
        turn.progress = this.previewTarget.progress
        turn.pointerY = this.previewTarget.pointerY
      }
      this.paintTurn(turn)
      if (settled) {
        this.animationFrame = 0
        this.previewAnimating = false
        this.previewTarget = null
      } else {
        this.animationFrame = requestAnimationFrame(tick)
      }
    }
    this.animationFrame = requestAnimationFrame(tick)
  }

  private setTurning(turning: boolean): void {
    if (!turning) this.sequential = false
    if (this.turning === turning) return
    this.turning = turning
    this.options.onTurning(turning)
  }

  private point(event: PointerEvent): Point {
    return unprojectPointerFromStage(this.stage, event.clientX, event.clientY)
  }

  private hitCorner(point: Point): { direction: Direction; corner: Corner } | null {
    const { width, height, single } = this.options
    const totalWidth = width * (single ? 1 : 2)
    const reach = clamp(width * 0.16, 36, 64)
    if (point.x < 0 || point.x > totalWidth || point.y < 0 || point.y > height) return null
    if (point.y > reach && point.y < height - reach) return null
    const direction = point.x < reach ? 'back' : point.x > totalWidth - reach ? 'forward' : null
    if (!direction) return null
    const target = this.spread + (direction === 'forward' ? 1 : -1)
    if (target < 0 || target >= this.spreads.length) return null
    return { direction, corner: point.y < height / 2 ? 'top' : 'bottom' }
  }

  /** The full outer trim is grabbable, not just the corners: a drag that starts
   *  on either book edge turns the leaf from the nearest corner. */
  private hitEdge(point: Point): { direction: Direction; corner: Corner } | null {
    const { width, height, single } = this.options
    const totalWidth = width * (single ? 1 : 2)
    const reach = 28
    if (point.y < 0 || point.y > height || point.x < -reach || point.x > totalWidth + reach) return null
    const direction = point.x <= reach ? 'back' : point.x >= totalWidth - reach ? 'forward' : null
    if (!direction) return null
    const target = this.spread + (direction === 'forward' ? 1 : -1)
    if (target < 0 || target >= this.spreads.length) return null
    return { direction, corner: point.y < height / 2 ? 'top' : 'bottom' }
  }

  private hitTurnArea(point: Point): Direction | null {
    const { width, height, single } = this.options
    const totalWidth = width * (single ? 1 : 2)
    if (point.x < 0 || point.x > totalWidth || point.y < 0 || point.y > height) return null
    const reach = width / 3
    const direction = point.x <= reach ? 'back' : point.x >= totalWidth - reach ? 'forward' : null
    if (!direction) return null
    const target = this.spread + (direction === 'forward' ? 1 : -1)
    return target >= 0 && target < this.spreads.length ? direction : null
  }

  private excludedTarget(event: PointerEvent): boolean {
    const target = event.target
    if (!(target instanceof Element)) return false
    if (
      target.closest(
        'button, a, input, textarea, select, [contenteditable="true"], [data-book-selectable], [data-book-pan="true"]'
      )
    )
      return true
    return event.pointerType !== 'touch' && this.scrollableTarget(event.target)
  }

  private scrollableTarget(target: EventTarget | null): boolean {
    const scroller = target instanceof Element ? target.closest<HTMLElement>('[data-book-scroll]') : null
    return !!scroller && scroller.scrollHeight > scroller.clientHeight + 1
  }

  /** The trim shows an open hand; the grab itself switches to a closed hand. */
  private updateEdgeCursor(point: Point): void {
    const edge = this.interactive ? this.hitEdge(point) : null
    this.stage.classList.toggle('bookFlipEdgeHover', !!edge)
  }

  private onPointerDown = (event: PointerEvent): void => {
    if (!this.interactive || this.turning || this.destroyed || event.button !== 0 || !event.isPrimary) return
    if (this.excludedTarget(event)) return
    const point = this.point(event)
    const cornerHit = this.hitCorner(point)
    /* Touch keeps its swipe model; a mouse can also grab the flat trim. A trim
       grab lifts the whole leaf (swipe path), it is not a corner fold. */
    const edgeHit = cornerHit ? null : event.pointerType === 'touch' ? null : this.hitEdge(point)
    const corner = cornerHit ?? edgeHit
    const tapDirection = this.hitTurnArea(point)
    if (!corner && !tapDirection && event.pointerType !== 'touch') return
    const direction =
      corner?.direction ??
      tapDirection ??
      (point.x < this.options.width * (this.options.single ? 0.5 : 1) ? 'back' : 'forward')
    this.pointer = {
      id: event.pointerId,
      kind: event.pointerType,
      start: point,
      direction,
      corner: corner?.corner ?? (point.y < this.options.height / 2 ? 'top' : 'bottom'),
      cornerHit: !!cornerHit,
      edgeHit: !!edgeHit,
      whole: !!edgeHit && this.turnStyle === 'rotate',
      slide: !!edgeHit && this.turnStyle === 'slide',
      level:
        this.turnStyle === 'fold' &&
        !cornerHit &&
        Math.abs(point.y - this.options.height / 2) < this.options.height * 0.25,
      tapEligible: (!!corner || !!tapDirection) && !this.scrollableTarget(event.target),
      startedAt: performance.now(),
      dragging: false,
      verticalGesture: false,
    }
    if (corner || event.pointerType === 'touch') this.stage.setPointerCapture(event.pointerId)
    if (corner && event.pointerType !== 'touch') event.preventDefault()
  }

  private onPointerMove = (event: PointerEvent): void => {
    const point = this.point(event)
    const pointer = this.pointer
    if (!pointer) this.updateEdgeCursor(point)
    if (pointer && pointer.id === event.pointerId) {
      if (pointer.verticalGesture) return
      const dx = point.x - pointer.start.x
      const dy = point.y - pointer.start.y
      if (!pointer.dragging && Math.hypot(dx, dy) > 5) {
        pointer.tapEligible = false
        // Outside the corners, mouse drags remain text selection rather than paper grabs.
        if (pointer.kind !== 'touch' && !pointer.cornerHit && !pointer.edgeHit) return
        if (pointer.kind === 'touch' && Math.abs(dy) > Math.abs(dx)) {
          pointer.verticalGesture = true
          this.cancelPreview()
          return
        }
        // Lock horizontal intent without taking native vertical scrolling away.
        if (!pointer.cornerHit && (Math.abs(dx) < (pointer.edgeHit ? 8 : 12) || Math.abs(dx) < Math.abs(dy) * 1.25))
          return
        const direction = pointer.cornerHit ? pointer.direction : dx < 0 ? 'forward' : 'back'
        pointer.direction = direction
        if (!this.startTurn(direction, pointer.corner, false, undefined, pointer.whole, pointer.slide, pointer.level))
          return
        pointer.dragging = true
        this.stage.classList.add('bookFlipGrabbing')
      }
      if (pointer.dragging && this.turn) {
        event.preventDefault()
        if (!pointer.cornerHit) {
          // A swipe starts where the finger lands, not at the book's outer edge.
          const distance = pointer.direction === 'forward' ? -dx : dx
          const span = pointer.whole || pointer.slide ? this.options.width : 2 * this.options.width
          this.turn.progress = clamp(distance / span, 0, 1)
          if (!pointer.level) {
            const lift = Math.min(24, Math.max(0, distance) * 0.4)
            const cornerY = pointer.corner === 'top' ? lift : this.options.height - lift
            this.turn.pointerY = clamp(cornerY + dy * 0.2, 0, this.options.height)
          }
        } else {
          // Keep the half-page commit distance, then let the corner
          // follow the pointer across the binding up to the opposite trim.
          const totalWidth = this.options.width * (this.options.single ? 1 : 2)
          const distance = pointer.direction === 'forward' ? totalWidth - point.x : point.x
          const pull = distance / this.options.width
          const beyond = pull - 0.5
          this.turn.progress =
            !this.options.single && !this.turn.hard && !this.turn.slide && beyond > 0
              ? 1 - 0.5 * (1 - Math.min(1, beyond / 1.5)) ** 3
              : clamp(pull, 0, 1)
          if (!pointer.level) this.turn.pointerY = clamp(point.y, 0, this.options.height)
        }
        this.paintTurn(this.turn)
      }
      return
    }
    if (
      !this.interactive ||
      !this.showCorners ||
      this.options.reducedMotion ||
      event.pointerType === 'touch' ||
      this.turning
    )
      return
    const corner = this.hitCorner(point)
    const closesBackCover =
      corner?.direction === 'forward' &&
      this.spread === this.spreads.length - 2 &&
      this.options.pages.at(-1)?.dataset.density === 'hard'
    const closesFrontCover =
      corner?.direction === 'back' && this.spread === 1 && this.options.pages[0]?.dataset.density === 'hard'
    if (
      !corner ||
      closesFrontCover ||
      closesBackCover ||
      this.getPage() === 0 ||
      this.getPage() === this.options.pages.length - 1
    ) {
      this.cancelPreview()
      return
    }
    if (this.turn?.preview && this.turn.direction === corner.direction && this.turn.corner === corner.corner) {
      this.updatePreview(this.turn, point)
      return
    }
    const turn = this.startTurn(corner.direction, corner.corner, true)
    if (turn) this.updatePreview(turn, point)
  }

  private onPointerUp = (event: PointerEvent): void => {
    const pointer = this.pointer
    if (!pointer || pointer.id !== event.pointerId) return
    this.pointer = null
    this.stage.classList.remove('bookFlipGrabbing')
    if (this.stage.hasPointerCapture(event.pointerId)) this.stage.releasePointerCapture(event.pointerId)
    const point = this.point(event)
    const dx = point.x - pointer.start.x
    const dy = point.y - pointer.start.y
    if (
      !pointer.dragging &&
      (pointer.verticalGesture || (pointer.kind === 'touch' && Math.abs(dy) > 5 && Math.abs(dy) > Math.abs(dx)))
    )
      return
    const distanceToTurn = clamp(this.options.width * 0.18, 36, 64)
    const flick = Math.abs(dx) >= 35 && performance.now() - pointer.startedAt < 300
    const swipe =
      pointer.kind === 'touch' && Math.abs(dx) > Math.abs(dy) * 1.25 && (Math.abs(dx) >= distanceToTurn || flick)
    if (pointer.dragging && this.turn) {
      const swipeMatchesTurn = swipe && (dx < 0 ? 'forward' : 'back') === this.turn.direction
      const edgeFlick = pointer.edgeHit && flick && Math.abs(dx) >= 60
      const commit =
        pointer.kind === 'touch' && !pointer.cornerHit
          ? swipeMatchesTurn
          : this.turn.progress >= (pointer.edgeHit ? 0.3 : 0.5) || swipeMatchesTurn || edgeFlick
      const speed = Math.abs(this.turn.progress) / Math.max(0.05, (performance.now() - pointer.startedAt) / 1000)
      this.animateTo(commit ? 1 : 0, commit, 700, undefined, speed)
    } else if (pointer.tapEligible && Math.hypot(dx, dy) <= 5 && !window.getSelection()?.toString()) {
      this.navigate(
        this.spread + (pointer.direction === 'forward' ? 1 : -1),
        true,
        pointer.corner,
        this.turnStyle === 'rotate',
        this.turnStyle === 'slide'
      )
    } else if (swipe) {
      const direction = dx < 0 ? 'forward' : 'back'
      this.navigate(this.spread + (direction === 'forward' ? 1 : -1), true, pointer.corner)
    }
  }

  private onPointerCancel = (event: PointerEvent): void => {
    if (this.pointer?.id !== event.pointerId) return
    this.pointer = null
    if (this.stage.hasPointerCapture(event.pointerId)) this.stage.releasePointerCapture(event.pointerId)
    if (this.turn) this.animateTo(0, false, 180)
  }

  private onPointerLeave = (): void => {
    this.stage.classList.remove('bookFlipEdgeHover')
    if (this.pointer?.kind === 'mouse' && !this.pointer.cornerHit) this.pointer = null
    if (!this.pointer) this.cancelPreview()
  }
}
