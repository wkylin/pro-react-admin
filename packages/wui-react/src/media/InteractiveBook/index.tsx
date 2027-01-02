import React, {
  useState,
  useEffect,
  useRef,
  useCallback,
  useId,
  useMemo,
  useLayoutEffect,
  useImperativeHandle,
  type Ref,
} from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { clsx } from 'clsx'
import {
  ChevronLeft,
  ChevronRight,
  RefreshCcw,
  Rotate3D,
  SlidersHorizontal,
  PanelBottomOpen,
  Volume2,
  VolumeX,
  X,
  BookOpen,
} from 'lucide-react'
import type * as pdfjs from 'pdfjs-dist'
import { loadPdfEngine } from './pdfEngine'
import { useBookArchive } from './useBookArchive'
import type { BookArchiveFormat, BookChapter } from './bookArchive'
export type { BookArchiveFormat } from './bookArchive'
import { BookTurnAudio } from './BookTurnAudio'
import {
  BookReadingSettingsPanel,
  bookReadingFonts,
  type BookReadingPreferences,
  type BookReadingSettings,
  type BookReadingSettingsExtraContext,
} from './BookReadingSettings'
export type {
  BookReadingPreferences,
  BookReadingSettings,
  BookReadingSettingsExtraContext,
} from './BookReadingSettings'
import type { BookTurnSoundEvent } from './BookFlipEngine'
import { dragClosedBookOrientation } from './bookDrag'
import { loadHardcoverEngine } from './hardcoverEngine'
import ClosedInteractiveBook from './ClosedInteractiveBook'
import type { HardcoverSnapshot } from './HardcoverScene'
import {
  BookBackCoverArtwork,
  BookCoverArtwork,
  BookPageBlock,
  BookSpineCopy,
  BookTurnover3D,
  type BookCoverLayout,
  type BookSpineStyle,
  type BookCoverStyle,
} from './BookVolume'
import PageFlipRenderer, { type FlipPage, type PageFlipHandle } from './PageFlipRenderer'
import {
  BookMatterPage,
  getMatterContent,
  frontMatterKinds,
  matterLabels,
  type BookMatterKind,
  type BookPublicationInfo,
  type BookResolvedFrontMatterOptions,
  type BookResolvedBackMatterOptions,
} from './BookMatter'
export type {
  BookPublicationInfo,
  BookFrontMatterOptions,
  BookBackMatterOptions,
  BookBindingPageOptions,
  BookFrontMatterSection,
  BookBackMatterSection,
} from './BookMatter'
import { bookRise } from './bookBend'
import { clampOpenTilt, resolveOpenStackDepth, resolveOpenTiltRange } from './bookOpenGeometry'
import { createBookLayout, resolveBookBinding, type BookBindingOptions } from './bookStructure'
export type { BookBindingOptions, BookRibbonOptions } from './bookStructure'
import {
  BookJacketFlap,
  BookJacketSurface,
  resolveBookJacketLayout,
  resolveBookJacketPosition,
  resolveBookJacketArtwork,
  type BookDustJacketOptions,
} from './BookDustJacket'
import { BookJacketRulers } from './BookJacketRulers'
import rulerStyles from './bookJacketRulers.module.less'
import { BookRibbon } from './BookRibbonView'
import { OpenBookVolume } from './OpenBookVolume'
export type { BookDustJacketOptions, BookJacketFlapOptions } from './BookDustJacket'
import styles from './index.module.less'
import { PageFlow, useBookPagination, type PageSlice, type PaginationSource } from './bookPagination'
import { bookTitleParts } from './bookTitle'
import { resolveBookDesignFields, type BookDesignOptions } from './bookDesign'
import { resolvePageBackground } from './bookPageBackground'
import { isDarkPaperColor } from './bookPaperTone'
export type {
  BookDesignOptions,
  BookCoverDesign,
  BookSpineDesign,
  BookPaperDesign,
  BookBindingPageDesignDefaults,
} from './bookDesign'

const EMPTY_PAGES: BookPage[] = []
const noop = () => {}

function cn(...inputs: (string | undefined | null | false)[]) {
  return clsx(inputs)
}

/** Framer Motion's useReducedMotion only reads the media query once per mount. */
function usePrefersReducedMotion() {
  const [reducedMotion, setReducedMotion] = useState(
    () =>
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
  )
  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return
    const media = window.matchMedia('(prefers-reduced-motion: reduce)')
    const update = () => setReducedMotion(media.matches)
    update()
    media.addEventListener?.('change', update)
    return () => media.removeEventListener?.('change', update)
  }, [])
  return reducedMotion
}

const keyboardBooks = new Set<HTMLElement>()

function normalizeAngle(angle: number) {
  return ((((angle + 180) % 360) + 360) % 360) - 180
}

function getCoverBaseColor(style: BookCoverStyle) {
  if (style === 'classic') return '#17181d'
  if (style === 'leather') return '#70282d'
  if (style === 'golden-jacket') return '#e5a21b'
  if (style === 'editorial-orange') return '#efeee8'
  return '#17213a'
}

function getVerticalPagePadding(padding: string | undefined, pageWidth: number) {
  const defaultTop = 14
  const defaultBottom = 10
  if (!padding) return defaultTop + defaultBottom

  const values = padding.split(/\s+/).filter(Boolean)
  if (!values.length) return defaultTop + defaultBottom
  const parseLength = (value: string, fallback: number) => {
    const match = value.match(/^(-?(?:\d+(?:\.\d*)?|\.\d+))(px|rem|em|%)?$/i)
    if (!match) return fallback
    const amount = Number(match[1])
    const unit = match[2]?.toLowerCase()
    const pixels = unit === 'rem' || unit === 'em' ? amount * 16 : unit === '%' ? (amount * pageWidth) / 100 : amount
    return Math.max(0, pixels)
  }

  const top = parseLength(values[0], defaultTop)
  const bottomValue = values.length === 1 ? values[0] : values.length === 2 ? values[0] : values[2]
  const bottom = parseLength(bottomValue, defaultBottom)
  return top + bottom
}

function scalePagePadding(pageWidth: number, ratio: number, min: number, max: number) {
  return `${Math.round(Math.min(max, Math.max(min, pageWidth * ratio)))}px`
}

function normalizePagePaddingValue(value: string | number | undefined, fallback: string) {
  if (typeof value === 'number') return `${Math.max(0, value)}px`
  return value?.trim() || fallback
}

function boundedSetting(value: number | undefined, min: number, max: number) {
  return value !== undefined && Number.isFinite(value) ? Math.min(max, Math.max(min, value)) : undefined
}

// Custom JSX and responsive paper styles can have different defaults. Read the
// printed page (or its measurement copy) when opening the controls.
function sampleReadingStyle(container: HTMLElement) {
  const selector = '[data-book-source-face] [data-book-flow]'
  const flow =
    container.querySelector(`.bookFlipStage > [aria-hidden="false"] ${selector}`) ?? container.querySelector(selector)
  const paragraph = flow?.querySelector('p + p') ?? flow?.querySelector('p')
  const sample = paragraph ?? flow
  const result: Partial<BookReadingPreferences> = {}
  if (sample) {
    const css = getComputedStyle(sample)
    const px = Number.parseFloat(css.fontSize)
    const leading = Number.parseFloat(css.lineHeight)
    if (px > 0) result.fontSize = Math.round(px)
    if (px > 0 && leading > 0) result.lineHeight = Number((leading / px).toFixed(2))
    const family = css.fontFamily.split(',')[0]
    if (/songti|simsun|宋体|noto serif|source han serif/i.test(family)) result.font = 'song'
    else if (/kaiti|kai ti|楷体/i.test(family)) result.font = 'kai'
    else if (/pingfang|yahei|heiti|黑体|noto sans/i.test(family)) result.font = 'hei'
    if (css.textAlign === 'justify') result.align = 'justify'
    if (paragraph?.parentElement) {
      const gap = Number.parseFloat(getComputedStyle(paragraph.parentElement).rowGap) || 0
      result.paragraphSpacing = Math.round(gap + (Number.parseFloat(css.marginBlockStart) || 0))
    }
  }
  const surface =
    flow?.closest('[data-book-source-face]') ??
    container.querySelector('.bookFlipStage [aria-hidden="false"] [data-book-media-layout]')
  if (surface) {
    const padding = Number.parseFloat(getComputedStyle(surface).paddingTop)
    if (Number.isFinite(padding)) result.padding = padding
  }
  return result
}

export interface BookPage {
  title?: string
  content: React.ReactNode
  backContent?: React.ReactNode
  pageNumber: number
  /** 正、反面纸张背景（CSS background）；数组优先为实际分页选择尚未用过的背景。 */
  background?: string | readonly string[]
  backBackground?: string | readonly string[]
}

/** 0 基源页索引与源页流内容中的字符偏移。 */
export interface BookSourceLocation {
  index: number
  offset: number
}

export interface InteractiveBookProps {
  /** 可选的调用方 Worker；默认自动加载与 PDF.js 同版本的 Worker。 */
  pdfWorker?: InstanceType<typeof pdfjs.PDFWorker>
  pageTurnSound?: string
  /** 按书籍部位统一配置装帧。 */
  design?: BookDesignOptions
  bookTitle?: string
  bookAuthor?: string
  pages?: BookPage[]
  /** EPUB 图文书或 CBZ/CBR 漫画包，接受本地文件或 URL。 */
  bookFile?: File | string
  /** 地址没有文件扩展名时指定格式。默认从文件名或 URL 路径识别。 */
  bookFormat?: BookArchiveFormat
  /**
   * 图片模式：传入图片 URL 数组，每张图片对应书的一面。
   * 两张图片组成一个书页（正面 + 背面），即 pageImages[0] 和 pageImages[1] 是第一个书页，以此类推。
   * 传入后会忽略 pages 中的 content/backContent，改为渲染图片。
   */
  pageImages?: string[]
  /**
   * PDF 模式：传入 PDF 文件的 URL。
   * 使用 PDF.js 渲染，每两页 PDF 组成一个书页（正面 + 背面）。
   * 优先级：pdfUrl > bookFile > pageImages > pages（JSX 内容）。
   */
  pdfUrl?: string
  className?: string
  width?: number | string
  height?: number | string
  /** 合起时显示调整护封位置和高度的刻度尺，默认关闭。 */
  showJacketRulers?: boolean
  /** 通过刻度尺调整时通知调用方完整护封配置。 */
  onDustJacketChange?: (jacket: BookDustJacketOptions) => void
  /** 合起时的初始垂直倾斜角（deg），默认 4；支持任意有限角度。 */
  tilt?: number
  /** 合起时的初始水平旋转角（deg），默认 24；支持任意有限角度。 */
  rotation?: number
  /** 翻开阅读时的垂直俯仰角（deg），默认 0；限制在 openTiltRange 内。 */
  openTilt?: number
  /** 阅读倾角滑块的最小值和最大值（deg），默认 [0, 36]。 */
  openTiltRange?: readonly [number, number]
  /** 工具栏调节翻开倾角时通知调用方 */
  onOpenTiltChange?: (tilt: number) => void
  /** 是否在翻开态底部工具栏显示倾角调节；默认随 showNavigation 开启 */
  showOpenTiltControl?: boolean
  /** 启用合起时的 3D 拖动与视角快捷按钮，默认 true */
  enable3DViewControls?: boolean
  /** 是否显示合起时的视角快捷按钮；隐藏后仍可拖动旋转，默认 true */
  showViewControls?: boolean
  /** 每张目录页显示的章节数上限，默认 6；页面较矮时会自动减少 */
  contentsPerPage?: number
  /** 出版信息；缺失字段不显示，出版者默认沿用 coverPublisher。 */
  publication?: BookPublicationInfo
  /** 分页或封面准备期间的占位内容；自定义内容应包含 role="status" 加载提示。 */
  loadingContent?: React.ReactNode
  /** 正文页序号，与 onPageChange 使用同一套从 0 开始的正文索引。 */
  page?: number
  /** 初次打开时落在的正文页；page 存在时忽略。 */
  defaultPage?: number
  /** 纸纹，CSS background-image 值，例如 url(...) 或渐变。不打包贴图。 */
  paperTexture?: string
  /** 书槽阴影颜色。 */
  spineShadowColor?: string
  onFlipStart?: (event: BookTurnSoundEvent) => void
  onFlipEnd?: (page: number) => void
  ref?: Ref<InteractiveBookHandle>
  onPageChange?: (pageIndex: number) => void
  enableKeyboard?: boolean
  /** 是否显示底部导航栏，默认 true */
  showNavigation?: boolean
  /** 展开时在阅读工具栏提供排版、纸张与工具栏显示设置，默认 true。 */
  showReadingSettings?: boolean
  /** 受控阅读设置覆盖项；未传时由组件内部状态维护。 */
  readingSettings?: BookReadingSettings
  /** 阅读设置面板修改时触发；参数为本次变更的字段。 */
  onReadingSettingsChange?: (patch: BookReadingSettings) => void
  /** 翻页渲染方式变化（工具栏切换）时通知调用方。 */
  onPageTurnStyleChange?: (style: 'fold' | 'rotate' | 'slide') => void
  /** 翻页音效开关变化（工具栏切换）时通知调用方。 */
  onSoundChange?: (enabled: boolean) => void
  /** 是否减少翻页与开合动画；系统 prefers-reduced-motion 始终生效。 */
  reducedMotion?: boolean
  /** 阅读设置面板底部扩展内容，用于注入宿主应用级设置。 */
  readingSettingsExtra?: React.ReactNode | ((context: BookReadingSettingsExtraContext) => React.ReactNode)
  /** 阅读设置面板打开/关闭时通知调用方。 */
  onReadingSettingsOpenChange?: (open: boolean) => void
  /** 受控精确源位置（源页索引 + 字符偏移）；传入后按该位置换页与重排定位。 */
  readingLocation?: BookSourceLocation
  /** 可见页变化时汇报源位置；completed 表示当前跨页已到正文末尾。 */
  onReadingLocationChange?: (location: BookSourceLocation, completed: boolean) => void
  /** 是否启用悬停书角的预卷页效果，默认 true */
  showCornerFlip?: boolean
  /**
   * 翻动中的纸页是否按书的轮廓裁剪，默认 true。
   * 设为 false 时纸页可以完全翻出书本轮廓（方便对比“不裁剪”的物理效果）。
   */
  clipLeaves?: boolean
  /** 是否启用翻页音效，默认 true */
  enableSound?: boolean
  /** 自定义音效文件 URL；未提供时无音效 */
  soundSrc?: string
  /**
   * 翻页渲染方式：
   * - 'rotate': 整页绕书脊 3D 翻转（默认）
   * - 'fold': 原来的柔性折页（卷角式）
   * - 'slide': 整页平移，不产生弧度，像抽换一张纸
   */
  pageTurnStyle?: 'fold' | 'rotate' | 'slide'
  /** 打开书籍的音效 URL；未提供时使用内置合成音 */
  openSound?: string
  /** 合上书籍的音效 URL；未提供时使用内置合成音 */
  closeSound?: string
  /**
   * 翻页模式：
   * - 'double': 双页模式（传统书籍展开，左右各一页）
   * - 'single': 单页模式（每次显示一页，适合移动端）
   * - 'auto': 窄屏或容器放不下完整双页时使用单页模式
   * 默认 'auto'
   */
  mode?: 'single' | 'double' | 'auto'
  /** 初始是否打开书籍（直接显示内页），默认 false */
  defaultOpen?: boolean
  /** 外部请求打开内页或合回封面；整书翻到封面后可再次点击封面阅读 */
  open?: boolean
  /** 可选：接管封面点击以在独立阅读层中打开；设置后预览保持合起。 */
  onOpenRequest?: () => void
  /** 书籍关闭时的回调（用户点击关闭按钮时触发） */
  onClose?: () => void
  /**
   * 只渲染合上的精装书，不进入阅读，也不创建阅读器 DOM。
   * 多本书应放进 InteractiveBookScene，共用一个 WebGL 场景。
   */
  closed?: boolean
  /** 合上的书在场景中的编号，点击时由场景识别。 */
  bookId?: string
  /** 合上的书在场景中的位置，单位 px，Y 向上。默认场景中心。 */
  position?: { x?: number; y?: number; z?: number }
  /**
   * 合上的书的三轴朝向，单位 deg。
   * x 为俯仰，y 为偏航（0 封面朝向镜头，90 书脊朝向镜头），z 为侧倾。
   * 未传时沿用 tilt 与 rotation，其中偏航为 -rotation。
   */
  orientation?: { x?: number; y?: number; z?: number }
  /** 合上的书的旋转轴心。center 为书心，binding 为前封左侧书脊边。默认 center。 */
  pivot?: 'center' | 'binding'
  /** 合上的书的书脊使用不受光照的原色。默认 false。 */
  flatSpine?: boolean
  /** 合上预览的相机距离，单位 px。默认 1800。距离越大，透视越弱。 */
  cameraDistance?: number
  /**
   * 合上的书绘制贴图时使用的宽度，单位 px。
   * 未传时跟随 width。显示宽度变化而这个值不变时，沿用已有贴图。
   */
  captureWidth?: number
  /**
   * 合上的书绘制贴图时使用的高度，单位 px。
   * 未传时跟随 height。显示高度变化而这个值不变时，沿用已有贴图。
   */
  captureHeight?: number
  /**
   * 合上的书绘制贴图时使用的厚度，单位 px，范围 6–240。
   * 未传时跟随纸张厚度。显示厚度变化而这个值不变时，沿用已有贴图。
   */
  captureThickness?: number
  /** 合上的书立即跟随姿态，不做缓动。默认 false。 */
  immediate?: boolean
  /** 合上的书是否允许拖动旋转。默认跟随 enable3DViewControls。 */
  enableDrag?: boolean
  /** 合上的书暂时不绘制，但仍保留在场景中并预先准备贴图。 */
  hidden?: boolean
  /** 合上的书的自定义封面画面。 */
  closedFront?: React.ReactNode
  /** 合上的书的自定义封底画面。 */
  closedBack?: React.ReactNode
  /** 合上的书的自定义书脊画面。 */
  closedSpine?: React.ReactNode
  /**
   * 自定义封面、封底或书脊画面变化时更新这个键，合上的书会重新绘制贴图。
   * 默认画面会根据书名、封面图和装帧字段自动重绘。
   */
  closedArtworkKey?: string
  /** 点击合上的书时通知调用方。未传时沿用 onOpenRequest。 */
  onBookClick?: () => void
  /** 拖动合上的书结束后汇报朝向。 */
  onOrientationChange?: (orientation: { x: number; y: number; z: number }) => void
}

export interface InteractiveBookHandle {
  nextPage: () => void
  prevPage: () => void
  /** 翻到正文页。page 与 onPageChange 一样，0 是第一张正文。 */
  flipTo: (page: number) => void
  /** 在正文中打开阅读设置。可传入触发元素，在面板关闭后恢复焦点。 */
  openReadingSettings: (trigger?: HTMLElement) => void
  /** 关闭组件内置阅读设置面板。 */
  closeReadingSettings: () => void
  /** 按精确源位置跳转；成功返回 true。 */
  flipToSource: (location: BookSourceLocation) => boolean
}

/** @internal Values resolved from design for rendering. */
export interface InteractiveBookRenderProps extends InteractiveBookProps {
  coverImage?: string
  /** 封面图片裁切位置，CSS object-position 值 */
  coverImagePosition?: string
  /** 封面标签、主标题下方简介、作者与出版信息 */
  coverLabel?: React.ReactNode
  coverContent?: React.ReactNode
  coverAuthor?: React.ReactNode
  /** 封底图片 URL，铺满整个封底 */
  backCoverImage?: string
  /** 封底图片裁切位置，CSS object-position 值 */
  backCoverImagePosition?: string
  /** 封底标签、标题、副标题、简介、作者与出版信息 */
  backCoverLabel?: React.ReactNode
  backCoverTitle?: React.ReactNode
  backCoverSubtitle?: React.ReactNode
  backCoverContent?: React.ReactNode
  backCoverAuthor?: React.ReactNode
  backCoverPublisher?: React.ReactNode
  /** 封底可独立设置装帧、排版与颜色；未设置时沿用封面 */
  backCoverStyle?: BookCoverStyle
  backCoverLayout?: BookCoverLayout
  backCoverColor?: string
  backCoverFontFamily?: string
  backCoverTitleColor?: string
  backCoverTextColor?: string
  backCoverAccentColor?: string
  backCoverTextAlign?: 'left' | 'center' | 'right'
  backCoverTitleStyle?: React.CSSProperties
  /** 是否单独显示封底纸纹；未设置时沿用 textured */
  backCoverTextured?: boolean
  /** 自定义封面标题排版；书脊、内封和无障碍名称仍使用 bookTitle */
  coverTitle?: React.ReactNode
  /** 封面标题下方的副标题与出版信息 */
  coverSubtitle?: React.ReactNode
  coverPublisher?: React.ReactNode
  /** 封面装帧：插画、黑金精装、酒红皮革、金色书衣或橙白编辑风 */
  coverStyle?: BookCoverStyle
  /** 封面排版布局；titleStyle 可进一步覆盖标题字体与位置 */
  coverLayout?: BookCoverLayout
  coverFontFamily?: string
  coverTitleSize?: number | string
  coverTitleColor?: string
  coverTextColor?: string
  coverAccentColor?: string
  coverTextAlign?: 'left' | 'center' | 'right'
  coverTitleStyle?: React.CSSProperties
  /** 书脊文案默认使用 bookTitle，可单独添加副标题和作者 */
  spineTitle?: React.ReactNode
  spineSubtitle?: React.ReactNode
  spineAuthor?: React.ReactNode
  spineColor?: string
  /** 书脊背景，接受 CSS background；作用于 3D 与 CSS 预览。 */
  spineBackground?: string
  spineTextColor?: string
  spineAccentColor?: string
  /** 书脊装饰：auto 按装帧匹配，也可选光滑、压纹、横带、古典或极简 */
  spineStyle?: BookSpineStyle
  /** 将书脊纹样延伸到精装书槽，默认关闭。 */
  spineJointArtwork?: boolean | 'spine' | 'cover'
  /** 合书时书口的插画，3D 与 CSS 预览共用；未提供或加载失败时显示纸页纹理。 */
  foreEdgeImage?: string
  /** 合起时的纸张厚度（px），默认 28，范围 6–240 */
  thickness?: number
  /** 精装封壳、飘口、书槽、堵头布和书签带。 */
  binding?: BookBindingOptions
  /** 可选的独立纸质护封，含前后勒口；默认不附带。 */
  dustJacket?: false | BookDustJacketOptions
  /** 封面、书脊与封底的基础装帧颜色；未设置时按 coverStyle 选择 */
  coverColor?: string
  /** 内页边距，接受 CSS padding 简写或 px 数值；默认值随书页宽度按比例缩放 */
  pagePadding?: string | number
  /** 内页水平边距；外侧与书脊侧可分别设置，支持 px 数值或 CSS 长度。pagePadding 设置后优先使用 pagePadding */
  pageSidePadding?: { outer?: string | number; gutter?: string | number }
  /** 内页字体，可传 CSS font-family 字体栈 */
  fontFamily?: string
  /** 内页纸张颜色 */
  paperColor?: string
  /** 正文、目录和装帧页的默认背景，接受 CSS background。 */
  pageBackground?: string
  /** 内页文字颜色 */
  textColor?: string
  /** 页眉、页码等次要文字颜色 */
  mutedColor?: string
  /** 内页分隔线和纸张边缘颜色 */
  ruleColor?: string
  /** @internal 纸张弧面与中缝曲率强度，从 design.paper.curvature 解析。 */
  paperCurvature?: number
  /** @internal 中缝沟槽强度，从 design.paper.gutterDepth 解析。 */
  paperGutterDepth?: number
  /** 默认生成封面内页、前环衬、前扉页、扉页、版权与卷首页；insideCover/endpaper 可自定义装帧，false 关闭。 */
  frontMatter?: false | BookResolvedFrontMatterOptions
  /** 默认生成后记、版本记录、后环衬与封底内页；insideCover/endpaper 可自定义装帧，false 使用简略的阅读结束页。 */
  backMatter?: false | BookResolvedBackMatterOptions
  /** 是否显示封面纸纹，默认 false */
  textured?: boolean
}

// ─── 图片懒加载组件 ────────────────────────────────
// 仅当页面接近当前翻到的位置时才加载图片，避免几百张图片同时请求
const PRELOAD_RANGE = 2 // 预加载当前页 ±2 范围的图片

const LazyPageImage: React.FC<{
  src?: string
  shouldLoad: boolean
  alt?: string
  loadingText?: string
  failureMessage?: string
  fit?: 'contain' | 'cover'
}> = ({ src, shouldLoad, alt = '', loadingText = '加载中...', failureMessage, fit = 'contain' }) => {
  const [loaded, setLoaded] = useState(false)
  const [error, setError] = useState(false)

  if (!shouldLoad || !src || failureMessage) {
    return (
      <div
        className={styles.imgPlaceholder}
        style={{
          width: '100%',
          height: '100%',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          background: 'var(--wui-bg-subtle)',
          color: 'var(--wui-text-muted)',
          fontSize: 13,
        }}
      >
        {failureMessage ?? (shouldLoad ? loadingText : '')}
      </div>
    )
  }

  return (
    <div style={{ width: '100%', height: '100%', position: 'relative', overflow: 'hidden' }}>
      {!loaded && !error && (
        <div
          className={styles.imgPlaceholder}
          style={{
            position: 'absolute',
            inset: 0,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            background: 'var(--wui-bg-subtle)',
            color: 'var(--wui-text-muted)',
            fontSize: 14,
          }}
        >
          {loadingText}
        </div>
      )}
      {error ? (
        <div
          style={{
            width: '100%',
            height: '100%',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            background: 'var(--wui-bg-subtle)',
            color: 'var(--wui-text-muted)',
            fontSize: 13,
          }}
        >
          图片加载失败
        </div>
      ) : (
        <img
          src={src}
          alt={alt}
          loading="lazy"
          decoding="async"
          onLoad={() => setLoaded(true)}
          onError={() => setError(true)}
          style={{
            width: '100%',
            height: '100%',
            objectFit: fit,
            opacity: loaded ? 1 : 0,
            transition: 'opacity 0.3s ease',
          }}
          draggable={false}
        />
      )}
    </div>
  )
}

type PdfLoadingTask = ReturnType<typeof pdfjs.getDocument>
type PdfDocumentProxy = Awaited<PdfLoadingTask['promise']>
type PdfLoadState = {
  images: Array<string | undefined>
  pageCount: number
  loading: boolean
  error: string | null
  pageErrors: Record<number, string>
}

const PDF_PRELOAD_AHEAD = 2

// Load PDF metadata once, then rasterize the visible pages and the next two pages on demand.
function usePdfToImages(
  pdfUrl: string | undefined,
  renderWidth: number | undefined,
  currentPageIndex: number,
  singlePage: boolean,
  pdfWorker?: InstanceType<typeof pdfjs.PDFWorker>
) {
  const [state, setState] = useState<PdfLoadState>({
    images: [],
    pageCount: 0,
    loading: false,
    error: null,
    pageErrors: {},
  })
  const documentRef = useRef<{ url: string; pdf: PdfDocumentProxy; loadingTask: PdfLoadingTask } | null>(null)
  const imageCacheRef = useRef(new Map<number, { width: number; src: string }>())
  const renderTasksRef = useRef(new Map<number, { width: number; cancel: () => void }>())

  useEffect(() => {
    let cancelled = false
    let loadingTask: PdfLoadingTask | null = null
    const renderTasks = renderTasksRef.current
    const imageCache = imageCacheRef.current

    for (const task of renderTasksRef.current.values()) task.cancel()
    renderTasksRef.current.clear()
    for (const cachedImage of imageCacheRef.current.values()) URL.revokeObjectURL(cachedImage.src)
    imageCacheRef.current.clear()
    documentRef.current = null
    queueMicrotask(() => {
      if (!cancelled) {
        setState({
          images: [],
          pageCount: 0,
          loading: !!pdfUrl,
          error: null,
          pageErrors: {},
        })
      }
    })

    if (!pdfUrl) {
      return () => {
        cancelled = true
      }
    }

    const loadDocument = async () => {
      let lastError: unknown
      for (const candidate of [pdfUrl]) {
        if (cancelled) return
        const engine = await loadPdfEngine()
        if (cancelled) return
        const task = engine.getDocument({ url: candidate, worker: pdfWorker })
        loadingTask = task
        try {
          const pdf = await task.promise
          if (cancelled) {
            void task.destroy().catch(() => {})
            return
          }
          documentRef.current = { url: pdfUrl, pdf, loadingTask: task }
          setState({
            images: Array.from({ length: pdf.numPages }),
            pageCount: pdf.numPages,
            loading: false,
            error: null,
            pageErrors: {},
          })
          return
        } catch (error) {
          lastError = error
          try {
            await task.destroy()
          } catch {
            // The failed loading task may already be destroyed by PDF.js.
          }
        }
      }

      if (!cancelled) {
        console.error('[InteractiveBook] PDF document load failed:', lastError)
        setState({
          images: [],
          pageCount: 0,
          loading: false,
          error: lastError instanceof Error ? lastError.message : String(lastError ?? 'Unknown PDF error'),
          pageErrors: {},
        })
      }
    }

    void loadDocument().catch((error) => {
      if (!cancelled)
        setState({
          images: [],
          pageCount: 0,
          loading: false,
          error: error instanceof Error ? error.message : String(error),
          pageErrors: {},
        })
    })
    return () => {
      cancelled = true
      for (const task of renderTasks.values()) task.cancel()
      renderTasks.clear()
      for (const cachedImage of imageCache.values()) URL.revokeObjectURL(cachedImage.src)
      imageCache.clear()
      if (documentRef.current?.url === pdfUrl) {
        const task = documentRef.current.loadingTask
        documentRef.current = null
        void task.destroy().catch(() => {})
      } else if (loadingTask) {
        void loadingTask.destroy().catch(() => {})
      }
    }
  }, [pdfUrl, pdfWorker])

  useEffect(() => {
    const loadedDocument = documentRef.current
    if (!pdfUrl || loadedDocument?.url !== pdfUrl || state.pageCount === 0) return

    const pageCount = Math.min(state.pageCount, loadedDocument.pdf.numPages)
    const startIndex = Math.max(0, Math.min(pageCount - 1, Math.floor(currentPageIndex)))
    const visibleCount = singlePage ? 1 : 2
    const requestEnd = Math.min(pageCount, startIndex + visibleCount + PDF_PRELOAD_AHEAD)
    const requestedIndices = Array.from({ length: requestEnd - startIndex }, (_, offset) => startIndex + offset)
    const keepStart = Math.max(0, startIndex - PDF_PRELOAD_AHEAD)
    const keepIndices = new Set(Array.from({ length: requestEnd - keepStart }, (_, offset) => keepStart + offset))
    const visibleIndices = requestedIndices.slice(0, Math.min(visibleCount, requestedIndices.length))
    const width = Math.max(1, Math.floor(renderWidth ?? 1))
    let cancelled = false

    for (const [index, task] of renderTasksRef.current) {
      if (!keepIndices.has(index) || task.width !== width) {
        task.cancel()
        renderTasksRef.current.delete(index)
      }
    }
    for (const [index, cachedImage] of imageCacheRef.current) {
      if (!keepIndices.has(index) || cachedImage.width !== width) {
        imageCacheRef.current.delete(index)
        URL.revokeObjectURL(cachedImage.src)
      }
    }

    setState((previous) => {
      if (previous.pageCount !== pageCount) return previous
      const images = previous.images.slice()
      let changed = false
      for (let index = 0; index < images.length; index += 1) {
        const cachedImage = keepIndices.has(index) ? imageCacheRef.current.get(index) : undefined
        const nextImage = cachedImage?.width === width ? cachedImage.src : undefined
        if (images[index] !== nextImage) {
          images[index] = nextImage
          changed = true
        }
      }
      return changed ? { ...previous, images } : previous
    })

    const renderRequestedPages = async () => {
      const pendingImages = new Map<number, string>()
      const pendingErrors = new Map<number, string>()
      const publishResults = () => {
        if (cancelled || (pendingImages.size === 0 && pendingErrors.size === 0)) return
        const renderedImages = [...pendingImages]
        const renderErrors = [...pendingErrors]
        pendingImages.clear()
        pendingErrors.clear()
        setState((previous) => {
          if (previous.pageCount !== pageCount) return previous
          const images = previous.images.slice()
          const pageErrors = { ...previous.pageErrors }
          for (const [index, src] of renderedImages) {
            if (keepIndices.has(index)) images[index] = src
            delete pageErrors[index]
          }
          for (const [index, message] of renderErrors) pageErrors[index] = message
          return { ...previous, images, pageErrors }
        })
      }
      const publishWhenVisibleReady = () => {
        if (
          visibleIndices.every(
            (visibleIndex) => imageCacheRef.current.has(visibleIndex) || pendingErrors.has(visibleIndex)
          )
        ) {
          publishResults()
        }
      }

      for (const index of requestedIndices) {
        if (cancelled) return
        const cachedImage = imageCacheRef.current.get(index)
        if (cachedImage?.width === width) continue

        let page: Awaited<ReturnType<PdfDocumentProxy['getPage']>> | null = null
        let canvas: HTMLCanvasElement | null = null
        let renderTask: ReturnType<Awaited<ReturnType<PdfDocumentProxy['getPage']>>['render']> | null = null
        let taskEntry: { width: number; cancel: () => void } | null = null
        try {
          page = await loadedDocument.pdf.getPage(index + 1)
          if (cancelled) return
          const baseViewport = page.getViewport({ scale: 1 })
          const scale = Math.min(3, Math.max(0.25, (width / baseViewport.width) * 2))
          const viewport = page.getViewport({ scale })
          canvas = document.createElement('canvas')
          canvas.width = Math.ceil(viewport.width)
          canvas.height = Math.ceil(viewport.height)
          const context = canvas.getContext('2d', { alpha: false })
          if (!context) throw new Error('无法创建 PDF 页面画布')
          context.fillStyle = '#fdfbf7'
          context.fillRect(0, 0, canvas.width, canvas.height)
          renderTask = page.render({ canvas, canvasContext: context, viewport })
          taskEntry = { width, cancel: () => renderTask?.cancel() }
          renderTasksRef.current.set(index, taskEntry)
          await renderTask.promise
          if (cancelled) return

          const blob = await new Promise<Blob>((resolve, reject) => {
            canvas?.toBlob(
              (result) => (result ? resolve(result) : reject(new Error('PDF 页面图片编码失败'))),
              'image/webp',
              0.92
            )
          })
          if (cancelled) return
          const src = URL.createObjectURL(blob)
          imageCacheRef.current.set(index, { width, src })
          pendingImages.set(index, src)
          pendingErrors.delete(index)
          publishWhenVisibleReady()
        } catch (error) {
          if (!cancelled && !(error instanceof Error && error.name === 'RenderingCancelledException')) {
            pendingErrors.set(index, error instanceof Error ? error.message : String(error))
            publishWhenVisibleReady()
          }
        } finally {
          if (taskEntry && renderTasksRef.current.get(index) === taskEntry) renderTasksRef.current.delete(index)
          page?.cleanup()
          if (canvas) {
            canvas.width = 0
            canvas.height = 0
          }
        }
      }
      publishResults()
    }

    void renderRequestedPages()
    const renderTasks = renderTasksRef.current
    return () => {
      cancelled = true
      for (const index of requestedIndices) {
        const task = renderTasks.get(index)
        if (task?.width === width) {
          task.cancel()
          renderTasks.delete(index)
        }
      }
    }
  }, [pdfUrl, renderWidth, currentPageIndex, singlePage, state.pageCount])

  return {
    pdfImages: state.images,
    pdfPageCount: state.pageCount,
    pdfLoading: state.loading,
    pdfError: state.error,
    pdfPageErrors: state.pageErrors,
  }
}

// ─── 预加载 hook：提前把相邻页的图片载入浏览器缓存 ──
function useImagePreloader(images: string[] | undefined, currentPageIndex: number, singlePage = false) {
  useEffect(() => {
    if (!images?.length) return
    const step = singlePage ? 1 : 2
    const start = Math.max(0, currentPageIndex - PRELOAD_RANGE) * step
    const end = Math.min(images.length, (currentPageIndex + PRELOAD_RANGE + 1) * step)
    const pending = images
      .slice(start, end)
      .filter(Boolean)
      .map((src) => {
        const image = new Image()
        image.src = src
        return image
      })
    return () => {
      for (const image of pending) image.removeAttribute('src')
    }
  }, [images, currentPageIndex, singlePage])
}

export default function InteractiveBook(props: InteractiveBookProps) {
  if (props.closed) return <ClosedInteractiveBook {...props} closed />
  if (props.bookFile !== undefined && !props.pdfUrl) return <ArchiveReader source={props.bookFile} options={props} />
  return <BookReader {...props} />
}

function ArchiveReader({ source, options }: { source: File | string; options: InteractiveBookProps }) {
  const result = useBookArchive(source, options.bookFormat)
  if (!result?.data) {
    return (
      <div className={cn(styles.container, options.className)} data-interactive-book aria-busy={!result}>
        <div
          className={styles.emptyState}
          role={result ? 'alert' : 'status'}
          style={{ minHeight: options.height ?? 500 }}
        >
          {result ? (
            <>
              <strong>书籍加载失败</strong>
              <small>{result.error}</small>
            </>
          ) : (
            (options.loadingContent ?? '正在读取书籍…')
          )}
        </div>
      </div>
    )
  }
  const { title, author, chapters, pageImages } = result.data
  return (
    <BookReader
      {...options}
      pages={EMPTY_PAGES}
      epubChapters={chapters}
      pageImages={pageImages}
      bookTitle={options.bookTitle ?? title}
      bookAuthor={options.bookAuthor ?? author}
    />
  )
}

function BookReader(props: InteractiveBookProps & { epubChapters?: BookChapter[] }) {
  const { epubChapters } = props
  const resolvedDesign = useMemo(() => resolveBookDesignFields(props.design), [props.design])
  const resolvedProps: InteractiveBookRenderProps & { epubChapters?: BookChapter[] } = {
    ...props,
    ...resolvedDesign,
  }
  const mediaLayout = props.design?.paper?.mediaLayout ?? 'inset'
  const mediaFit = props.design?.paper?.mediaFit ?? (mediaLayout === 'full' ? 'cover' : 'contain')
  const matterBackgrounds = props.design?.paper?.matterBackgrounds
  const {
    coverImage = '',
    coverImagePosition,
    coverLabel,
    coverContent,
    coverAuthor,
    backCoverImage,
    backCoverImagePosition,
    backCoverLabel,
    backCoverTitle,
    backCoverSubtitle,
    backCoverContent,
    backCoverAuthor,
    backCoverPublisher,
    backCoverStyle,
    backCoverLayout,
    backCoverColor,
    backCoverFontFamily,
    backCoverTitleColor,
    backCoverTextColor,
    backCoverAccentColor,
    backCoverTextAlign,
    backCoverTitleStyle,
    backCoverTextured,
    bookTitle = '',
    coverTitle,
    coverSubtitle,
    coverPublisher,
    coverStyle = 'illustrated',
    coverLayout = 'standard',
    coverFontFamily,
    coverTitleSize,
    coverTitleColor,
    coverTextColor,
    coverAccentColor,
    coverTextAlign,
    coverTitleStyle,
    spineTitle,
    spineSubtitle,
    spineAuthor,
    spineColor,
    spineBackground,
    spineTextColor,
    spineAccentColor,
    spineStyle = 'auto',
    spineJointArtwork = false,
    foreEdgeImage,
    bookAuthor = '',
    pages = EMPTY_PAGES,
    className,
    width = 350,
    height = 500,
    thickness = 28,
    binding,
    dustJacket: dustJacketProp = false,
    showJacketRulers = false,
    onDustJacketChange,
    coverColor,
    tilt = 4,
    rotation = 24,
    openTilt,
    openTiltRange,
    onOpenTiltChange,
    showOpenTiltControl: showOpenTiltControlProp,
    enable3DViewControls = true,
    showViewControls = true,
    pagePadding,
    pageSidePadding,
    fontFamily,
    paperColor,
    pageBackground,
    textColor,
    mutedColor,
    ruleColor,
    contentsPerPage = 6,
    publication,
    frontMatter: configuredFrontMatter,
    backMatter: configuredBackMatter,
    textured = false,
    loadingContent,
    pageImages,
    pdfUrl,
    page: controlledPage,
    defaultPage,
    paperTexture,
    paperCurvature,
    paperGutterDepth,
    spineShadowColor,
    onFlipStart,
    onFlipEnd,
    ref,
    onPageChange,
    enableKeyboard = true,
    showNavigation = true,
    showReadingSettings = true,
    readingSettings,
    onReadingSettingsChange,
    onPageTurnStyleChange,
    onSoundChange,
    reducedMotion: reducedMotionProp,
    readingSettingsExtra,
    onReadingSettingsOpenChange,
    readingLocation,
    onReadingLocationChange,
    showCornerFlip = true,
    clipLeaves = true,
    enableSound = true,
    soundSrc,
    pageTurnSound,
    openSound,
    closeSound,
    pageTurnStyle = 'fold',
    pdfWorker,
    mode = 'auto',
    defaultOpen = false,
    open: controlledOpen,
    onOpenRequest,
    onClose,
    cameraDistance,
    flatSpine = false,
    pivot = 'center',
  } = resolvedProps
  const prefersReducedMotion = usePrefersReducedMotion()
  const [reducedMotionOverride, setReducedMotionOverride] = useState(reducedMotionProp ?? false)
  useEffect(() => {
    setReducedMotionOverride(reducedMotionProp ?? false)
  }, [reducedMotionProp])
  const reducedMotion = prefersReducedMotion || reducedMotionOverride
  const [readerOverrides, setReaderOverrides] = useState<Partial<BookReadingPreferences>>({})
  const [readingSample, setReadingSample] = useState<Partial<BookReadingPreferences>>({})
  const [settingsOpen, setSettingsOpen] = useState(false)
  const settingsId = useId()
  const settingsTrigger = useRef<HTMLButtonElement>(null)
  const settingsOpener = useRef<HTMLElement | null>(null)
  const closeSettings = useCallback((restoreFocus = false) => {
    if (restoreFocus) {
      const opener = settingsOpener.current
      const target = opener?.isConnected && !opener.closest('[inert], :disabled') ? opener : settingsTrigger.current
      target?.focus({ preventScroll: true })
    }
    settingsOpener.current = null
    setSettingsOpen(false)
  }, [])
  const activeReadingSettings = readingSettings ?? readerOverrides
  const applyReadingSettings = useCallback(
    (patch: BookReadingSettings) => {
      if (readingSettings === undefined) {
        setReaderOverrides((overrides) => ({ ...overrides, ...patch }))
      }
      onReadingSettingsChange?.(patch)
    },
    [readingSettings, onReadingSettingsChange]
  )
  const previousSettingsOpen = useRef(settingsOpen)
  useEffect(() => {
    if (previousSettingsOpen.current === settingsOpen) return
    previousSettingsOpen.current = settingsOpen
    onReadingSettingsOpenChange?.(settingsOpen)
  }, [settingsOpen, onReadingSettingsOpenChange])
  const paperDesign = props.design?.paper
  const bodyFont = activeReadingSettings.font ? bookReadingFonts[activeReadingSettings.font] : fontFamily
  const bodyFontSize = boundedSetting(activeReadingSettings.fontSize ?? paperDesign?.fontSize, 12, 32)
  const bodyLineHeight = boundedSetting(activeReadingSettings.lineHeight ?? paperDesign?.lineHeight, 1.2, 2.4)
  const bodyParagraphSpacing = boundedSetting(
    activeReadingSettings.paragraphSpacing ?? paperDesign?.paragraphSpacing,
    0,
    32
  )
  const bodyAlign = activeReadingSettings.align ?? paperDesign?.textAlign
  const bodyTypography = {
    fontFamily: bodyFont,
    fontSize: bodyFontSize,
    lineHeight: bodyLineHeight,
    paragraphSpacing: bodyParagraphSpacing,
    textAlign: bodyAlign,
  }
  const activeTypography = Object.entries(bodyTypography)
    .filter(([, value]) => value !== undefined)
    .map(([key]) => key)
    .join(' ')
  const bookDepth = Number.isFinite(thickness) ? Math.min(240, Math.max(6, thickness)) : 28
  const resolvedPaperCurvature = boundedSetting(activeReadingSettings.curvature ?? paperCurvature, 0, 1) ?? 0.55
  const readingEdgeDepth = Math.min(14, Math.max(3.5, bookDepth * 0.28))
  // Keep closed-preview fitting independent of the inset reading fore-edge artwork.
  const paperEdgeSpace = Math.ceil(Math.min(36, bookDepth * 0.65)) + 20
  const resolvedCoverColor = coverColor ?? getCoverBaseColor(coverStyle)
  const resolvedBackCoverColor = backCoverColor ?? coverColor ?? getCoverBaseColor(backCoverStyle ?? coverStyle)
  const resolvedBackCoverTitle = backCoverTitle === undefined ? bookTitle : backCoverTitle
  const resolvedBackCoverAuthor = backCoverAuthor === undefined ? bookAuthor : backCoverAuthor
  const resolvedCoverAuthor = coverAuthor === undefined ? bookAuthor : coverAuthor
  const resolvedSpineTitle = spineTitle ?? bookTitle
  const resolvedSpineTextColor =
    spineTextColor ??
    (coverStyle === 'illustrated'
      ? '#f4f7fd'
      : coverStyle === 'golden-jacket'
        ? '#842c2e'
        : coverStyle === 'editorial-orange'
          ? '#4b2b29'
          : '#f1e4bc')
  const resolvedSpineAccentColor =
    spineAccentColor ??
    coverAccentColor ??
    (coverStyle === 'golden-jacket' ? '#8c3030' : coverStyle === 'editorial-orange' ? '#ef5b25' : '#d2ae62')
  const rawCoverTitleSize = typeof coverTitleSize === 'number' ? `${coverTitleSize}px` : coverTitleSize?.trim()
  const coverTitleSizeValue =
    rawCoverTitleSize && /^\d+(?:\.\d+)?$/.test(rawCoverTitleSize) ? `${rawCoverTitleSize}px` : rawCoverTitleSize
  const bookTilt = Number.isFinite(tilt) ? tilt : 4
  const bookRotation = Number.isFinite(rotation) ? rotation : 24
  const [minOpenTilt, maxOpenTilt] = resolveOpenTiltRange(openTiltRange)
  const [openTiltValue, setOpenTiltValue] = useState(() => clampOpenTilt(openTilt, [minOpenTilt, maxOpenTilt]))
  const previousOpenTilt = useRef(openTilt)
  const userAdjustedOpenTilt = useRef(false)
  useEffect(() => {
    const changed = !Object.is(previousOpenTilt.current, openTilt)
    previousOpenTilt.current = openTilt
    if (changed) userAdjustedOpenTilt.current = false
    const preserveCurrent = userAdjustedOpenTilt.current
    setOpenTiltValue((current) => clampOpenTilt(preserveCurrent ? current : openTilt, [minOpenTilt, maxOpenTilt]))
  }, [openTilt, minOpenTilt, maxOpenTilt])
  const showOpenTiltControl = showOpenTiltControlProp ?? showNavigation
  const openStackDepth = resolveOpenStackDepth(bookDepth)
  const applyOpenTilt = (next: number) => {
    const tiltValue = clampOpenTilt(next, [minOpenTilt, maxOpenTilt])
    userAdjustedOpenTilt.current = true
    setOpenTiltValue(tiltValue)
    onOpenTiltChange?.(tiltValue)
  }
  const [jacketEdits, setJacketEdits] = useState<{
    sourceHeight: BookDustJacketOptions['height']
    sourcePosition: BookDustJacketOptions['position']
    height: BookDustJacketOptions['height']
    position: BookDustJacketOptions['position']
  } | null>(null)
  const [jacketRulerUsed, setJacketRulerUsed] = useState(false)
  const jacketEditsMatch =
    !!dustJacketProp &&
    !!jacketEdits &&
    Object.is(jacketEdits.sourceHeight, dustJacketProp.height) &&
    Object.is(jacketEdits.sourcePosition, dustJacketProp.position)
  const dustJacket = dustJacketProp
    ? { ...dustJacketProp, ...(jacketEditsMatch ? { height: jacketEdits.height, position: jacketEdits.position } : {}) }
    : false
  const [previewAngles, setPreviewAngles] = useState(() => ({ pitch: bookTilt, yaw: -bookRotation, roll: 0 }))
  const [meshReady, setMeshReady] = useState(false)
  const [meshFailed, setMeshFailed] = useState(false)
  const [jacketDetached, setJacketDetached] = useState(false)
  /* The toolbar exposes the effect switch; the prop only seeds it. */
  const [soundEnabled, setSoundEnabled] = useState(enableSound)
  /* Same for the page-turn rendering: the toolbar can swap it live. */
  const [pageTurn, setPageTurn] = useState<'fold' | 'rotate' | 'slide'>(pageTurnStyle)
  useEffect(() => {
    setPageTurn(pageTurnStyle)
  }, [pageTurnStyle])
  useEffect(() => {
    setSoundEnabled(enableSound)
  }, [enableSound])
  const changePageTurn = (next: 'fold' | 'rotate' | 'slide') => {
    setPageTurn(next)
    onPageTurnStyleChange?.(next)
  }
  const changeSound = (next: boolean) => {
    if (next) bookAudio.unlock()
    else bookAudio.stop()
    setSoundEnabled(next)
    onSoundChange?.(next)
  }
  const [jacketUpdating, setJacketUpdating] = useState(false)
  /* Set synchronously by the jacket controls: the texture MutationObserver fires
     before React re-renders, so state alone is too late to keep the case painted. */
  const jacketToggleRef = useRef(false)
  const jacketToggleTimerRef = useRef(0)
  const markJacketToggle = () => {
    jacketToggleRef.current = true
    window.clearTimeout(jacketToggleTimerRef.current)
    /* Safety: if the capture never settles, stop suppressing the pending state. */
    jacketToggleTimerRef.current = window.setTimeout(() => {
      jacketToggleRef.current = false
    }, 2000)
  }
  /* The jacket texture is a DOM capture; re-cutting it on every slider tick
     cancelled the previous capture and the art only landed after the drag.
     Geometry follows live, the texture settles shortly after the drag ends. */
  const [jacketTextureRevision, setJacketTextureRevision] = useState(0)
  const jacketAttached = !!dustJacket && !jacketDetached
  const preparedMeshRef = useRef(false)
  const previousJacketRef = useRef(jacketAttached)
  useEffect(() => {
    if (!dustJacketProp) {
      setJacketDetached(false)
      setJacketEdits(null)
      setJacketRulerUsed(false)
    }
  }, [dustJacketProp])
  useEffect(() => {
    if (jacketEdits && !jacketEditsMatch) setJacketEdits(null)
  }, [jacketEdits, jacketEditsMatch])
  const [backCoverSnapshot, setBackCoverSnapshot] = useState<HardcoverSnapshot | null>(null)
  const [frontCoverSnapshot, setFrontCoverSnapshot] = useState<HardcoverSnapshot | null>(null)
  const [snapshotRequest, setSnapshotRequest] = useState(0)
  useLayoutEffect(() => {
    const changed = previousJacketRef.current !== jacketAttached
    previousJacketRef.current = jacketAttached
    if (!changed) return
    setFrontCoverSnapshot(null)
    setBackCoverSnapshot(null)
    if (preparedMeshRef.current && !meshFailed) {
      /* Keep the painted case on screen while the jacket is re-cut; only the
         controls go busy, the rest of the closed book must not blink. */
      setJacketUpdating(true)
      setSnapshotRequest((request) => request + 1)
    }
  }, [jacketAttached, meshFailed])
  const jacketColor = dustJacket ? (dustJacket.color ?? '#f3efdf') : '#f3efdf'
  const jacketTextColor = dustJacket ? (dustJacket.textColor ?? '#283a3b') : '#283a3b'
  const flapWidth =
    dustJacket && Number.isFinite(dustJacket.flapWidth) ? Math.min(0.46, Math.max(0.24, dustJacket.flapWidth!)) : 0.34
  const [isDraggingView, setIsDraggingView] = useState(false)
  const [freeTouchRotation, setFreeTouchRotation] = useState(false)
  const touchRotatesFreely = enable3DViewControls && showViewControls && freeTouchRotation
  const requestedChapterLimit = Number.isFinite(contentsPerPage) ? Math.max(1, Math.floor(contentsPerPage)) : 6
  const [view, setView] = useState<'front' | 'pages' | 'back'>((controlledOpen ?? defaultOpen) ? 'pages' : 'front')
  const isOpen = view !== 'front'
  const atBackCover = view === 'back'
  const isClosedCover = view !== 'pages'
  const [HardcoverRenderer, setHardcoverRenderer] = useState<typeof import('./HardcoverScene').HardcoverScene | null>(
    null
  )
  const [currentFace, setCurrentFace] = useState(0)
  const [currentEnginePage, setCurrentEnginePage] = useState(0)
  const [atEnd, setAtEnd] = useState(false)
  const [isTurning, setIsTurning] = useState(false)
  const [isClosing, setIsClosing] = useState(false)
  const [isTurningBook, setIsTurningBook] = useState(false)
  const closeRequestedRef = useRef(false)
  const prepareFrontCover = isOpen && (isClosing || (view === 'pages' && currentEnginePage <= 1))
  const prepareBackCover = view === 'pages' && atEnd && !prepareFrontCover
  const showHardcover = (isClosedCover && !isTurning && !isClosing) || isTurningBook
  const turnoverRef = useRef(false)
  const turnoverFrameRef = useRef(0)
  const focusClosedCover = useRef(false)
  const turnButtonFocus = useRef<HTMLButtonElement | null>(null)
  const lastReportedPage = useRef(-1)
  const hasOpened = useRef(false)
  const requestedEntry = useRef<number | undefined>(undefined)
  const turningRef = useRef(false)
  const containerRef = useRef<HTMLDivElement>(null)
  const sizeProbeRef = useRef<HTMLDivElement>(null)
  const flipRef = useRef<PageFlipHandle>(null)
  const bookWrapperRef = useRef<HTMLDivElement>(null)
  const coverTriggerRef = useRef<HTMLButtonElement>(null)
  const viewDragRef = useRef<{
    pointerId: number
    startX: number
    startY: number
    startPitch: number
    startYaw: number
    startRoll: number
    intent: 'pending' | 'rotate' | 'native'
  } | null>(null)
  const suppressCoverClickRef = useRef(false)
  const [bookAudio] = useState(() => new BookTurnAudio())
  const needsCoverScene = !readingLocation || isClosedCover || isClosing || isTurningBook || atEnd
  useEffect(() => {
    if (HardcoverRenderer || !needsCoverScene) return
    let active = true
    loadHardcoverEngine()
      .then(({ HardcoverScene }) => {
        if (active) setHardcoverRenderer(() => HardcoverScene)
      })
      .catch(() => {
        if (active) setMeshFailed(true)
      })
    return () => {
      active = false
    }
  }, [HardcoverRenderer, needsCoverScene])
  useEffect(() => {
    if (!soundEnabled) bookAudio.stop()
    return () => bookAudio.stop()
  }, [bookAudio, soundEnabled, pageTurnSound, soundSrc])
  useEffect(() => () => bookAudio.dispose(), [bookAudio])
  useEffect(() => {
    if (!isClosing || !closeRequestedRef.current || (!meshReady && !meshFailed)) return
    closeRequestedRef.current = false
    flipRef.current?.close()
  }, [isClosing, meshReady, meshFailed])
  const [layout, setLayout] = useState({
    availableWidth: 0,
    outerWidth: 0,
    pageWidth: typeof width === 'number' ? width : 350,
    pageHeight: typeof height === 'number' ? height : 500,
  })
  const [mobile, setMobile] = useState(false)

  useEffect(() => {
    setPreviewAngles({ pitch: bookTilt, yaw: -bookRotation, roll: 0 })
  }, [bookTilt, bookRotation])

  useEffect(() => () => cancelAnimationFrame(turnoverFrameRef.current), [])

  useEffect(() => {
    const container = containerRef.current
    const probe = sizeProbeRef.current
    if (!container || !probe || typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver((entries) => {
      setLayout((previous) => {
        const entry = entries.find((item) => item.target === container)
        const next = {
          availableWidth: entry?.contentRect.width ?? previous.availableWidth,
          outerWidth: entry?.borderBoxSize[0]?.inlineSize ?? previous.outerWidth,
          pageWidth: Math.max(1, probe.offsetWidth),
          pageHeight: Math.max(1, probe.offsetHeight),
        }
        return (Object.keys(next) as (keyof typeof next)[]).every((key) => next[key] === previous[key])
          ? previous
          : next
      })
    })
    observer.observe(container)
    observer.observe(probe)
    return () => observer.disconnect()
  }, [])

  useLayoutEffect(() => {
    const pageWidth = typeof width === 'number' && Number.isFinite(width) ? Math.max(1, width) : null
    const pageHeight = typeof height === 'number' && Number.isFinite(height) ? Math.max(1, height) : null
    if (pageWidth === null && pageHeight === null) return
    // Thickness changes the page-edge inset immediately. Waiting for the size
    // probe leaves one frame on the previous page size, which reads as a jump.
    setLayout((previous) => {
      const nextWidth = pageWidth ?? previous.pageWidth
      const nextHeight = pageHeight ?? previous.pageHeight
      if (previous.pageWidth === nextWidth && previous.pageHeight === nextHeight) return previous
      return { ...previous, pageWidth: nextWidth, pageHeight: nextHeight }
    })
  }, [width, height])

  useEffect(() => {
    const query = window.matchMedia('(max-width: 639px)')
    const update = () => setMobile(query.matches)
    update()
    query.addEventListener('change', update)
    return () => query.removeEventListener('change', update)
  }, [])

  const isSinglePage =
    mode === 'single' ||
    (mode === 'auto' &&
      (mobile || (layout.outerWidth > 0 && (layout.outerWidth < 640 || layout.outerWidth < layout.pageWidth * 2 + 48))))
  const singlePageGutterDepth = props.design?.paper?.singlePageGutterDepth
  const gutterDepth = isSinglePage && Number.isFinite(singlePageGutterDepth) ? singlePageGutterDepth : paperGutterDepth
  const resolvedGutterDepth = boundedSetting(activeReadingSettings.gutterDepth ?? gutterDepth, 0, 1) ?? 0.7
  const effectiveWidth = Math.max(
    1,
    Math.floor(
      Math.min(
        layout.pageWidth,
        layout.availableWidth > 0 ? (layout.availableWidth - paperEdgeSpace) / (isSinglePage ? 1 : 2) : layout.pageWidth
      )
    )
  )
  const effectiveHeight = Math.round((effectiveWidth * layout.pageHeight) / layout.pageWidth)
  const matchingBackSnapshot =
    !meshFailed &&
    backCoverSnapshot &&
    Math.abs(backCoverSnapshot.width + 2 * backCoverSnapshot.left - effectiveWidth) < 0.1 &&
    Math.abs(backCoverSnapshot.height + 2 * backCoverSnapshot.top - effectiveHeight) < 0.1
      ? backCoverSnapshot
      : null
  const matchingFrontSnapshot =
    !meshFailed &&
    frontCoverSnapshot &&
    Math.abs(frontCoverSnapshot.width + 2 * frontCoverSnapshot.left - effectiveWidth) < 0.1 &&
    Math.abs(frontCoverSnapshot.height + 2 * frontCoverSnapshot.top - effectiveHeight) < 0.1
      ? frontCoverSnapshot
      : null
  const normalizedPagePadding = normalizePagePaddingValue(activeReadingSettings.padding ?? pagePadding, '')
  const pagePaddingTop = scalePagePadding(effectiveWidth, 0.055, 20, 30)
  const defaultPagePaddingOuter = scalePagePadding(effectiveWidth, 0.08, 28, 42)
  const pagePaddingBottom = pagePaddingTop
  const defaultPagePaddingGutter = `${Math.round(
    Math.min(60, Math.min(50, Math.max(34, effectiveWidth * 0.1)) + Math.max(0, bookDepth - 28) * 0.16)
  )}px`
  const pagePaddingOuter = normalizePagePaddingValue(pageSidePadding?.outer, defaultPagePaddingOuter)
  const pagePaddingGutter = normalizePagePaddingValue(pageSidePadding?.gutter, defaultPagePaddingGutter)
  const resolvedPagePadding =
    normalizedPagePadding || `${pagePaddingTop} ${pagePaddingOuter} ${pagePaddingBottom} ${pagePaddingGutter}`
  const resolvedLeftPagePadding =
    normalizedPagePadding || `${pagePaddingTop} ${pagePaddingGutter} ${pagePaddingBottom} ${pagePaddingOuter}`
  const verticalPagePadding = getVerticalPagePadding(resolvedPagePadding, effectiveWidth)
  const heightBasedChapterLimit = Math.max(1, Math.floor((effectiveHeight - 199 - verticalPagePadding) / 41))
  const chapterLimit = Math.min(requestedChapterLimit, heightBasedChapterLimit)

  const { pdfImages, pdfPageCount, pdfLoading, pdfError, pdfPageErrors } = usePdfToImages(
    pdfUrl,
    effectiveWidth - 24,
    currentFace,
    isSinglePage,
    pdfWorker
  )
  const isPdfMode = !!pdfUrl
  const generatePages = props.design?.generatedPages !== false
  const frontMatter = generatePages ? configuredFrontMatter : false
  const backMatter = generatePages ? configuredBackMatter : false
  const showContents = generatePages && props.design?.contents !== false
  const showContentsAction = showContents && props.design?.actions?.contents !== false
  const showStartReading = showContents && props.design?.actions?.startReading !== false
  const showRestart = generatePages && props.design?.actions?.restart !== false
  const compactEnd = generatePages && backMatter === false
  const showTextEnd =
    generatePages && (backMatter === false || !backMatter?.sections || backMatter.sections.includes('text-end'))
  const frontInsideCover = frontMatter !== false && frontMatter?.insideCover !== false
  const frontEndpaper = frontMatter !== false && frontMatter?.endpaper !== false
  const rearBindingKinds = (['back-endpaper', 'back-inside-cover'] as const).filter(
    (kind) =>
      backMatter !== false &&
      (kind === 'back-endpaper' ? backMatter?.endpaper !== false : backMatter?.insideCover !== false)
  )
  const resolvedImages = isPdfMode ? pdfImages : pageImages
  const imageCount = isPdfMode ? pdfPageCount : (pageImages?.length ?? 0)
  const isImageMode = imageCount > 0
  const rawFaces = useMemo<Array<BookPage & { entryIndex: number }>>(() => {
    if (isImageMode) {
      return Array.from({ length: imageCount }, (_, index) => ({
        pageNumber: index + 1,
        entryIndex: Math.floor(index / 2),
        content: null,
      }))
    }
    if (epubChapters) {
      return epubChapters.map((chapter, index) => ({
        ...chapter,
        pageNumber: index + 1,
        entryIndex: Math.floor(index / 2),
      }))
    }
    return pages.flatMap((page, index) => {
      const front = {
        title: page.title,
        content: page.content,
        pageNumber: index * 2 + 1,
        entryIndex: index,
        background: page.background,
      }
      if (page.backContent === undefined) return [front]
      return [
        front,
        {
          title: undefined,
          content: page.backContent,
          pageNumber: index * 2 + 2,
          entryIndex: index,
          background: page.backBackground ?? page.background,
        },
      ]
    })
  }, [isImageMode, imageCount, pages, epubChapters])
  const displayTitle = bookTitleParts(bookTitle)
  const matterProps = useMemo(
    () => ({
      title: bookTitle,
      author: resolvedCoverAuthor,
      subtitle: coverSubtitle,
      image: coverImage,
      imagePosition: coverImagePosition,
      publication: { ...publication, publisher: publication?.publisher ?? coverPublisher },
      front: frontMatter || undefined,
      back: backMatter || undefined,
      description: backCoverContent,
      faceCount: rawFaces.length,
      chapterCount: rawFaces.filter((face) => face.title).length,
    }),
    [
      bookTitle,
      resolvedCoverAuthor,
      coverSubtitle,
      coverImage,
      coverImagePosition,
      publication,
      coverPublisher,
      frontMatter,
      backMatter,
      backCoverContent,
      rawFaces,
    ]
  )
  const renderTextFace = useCallback(
    (
      face: (typeof rawFaces)[number] & { start?: number; end?: number; sourceIndex?: number },
      content: React.ReactNode,
      pageNumber: number,
      scale = 1
    ) => (
      <div
        className={styles.pageSurface}
        data-book-source-face={face.pageNumber}
        data-book-source-index={face.sourceIndex}
        data-book-source-offset={face.start ?? 0}
        data-book-source-end={face.end}
        data-book-page-artwork={face.background ? 'true' : undefined}
        style={
          face.background
            ? ({ '--book-page-background': resolvePageBackground(face.background, 0) } as React.CSSProperties)
            : undefined
        }
      >
        <div className={styles.pageLayout}>
          <div className={styles.runningHead}>{bookTitleParts(bookTitle).short}</div>
          <div className={styles.pageContent}>
            {face.title && !epubChapters && <h3 className={styles.pageTitle}>{face.title}</h3>}
            <div className={styles.pageText} data-book-flow>
              <PageFlow scale={scale}>{content}</PageFlow>
            </div>
          </div>
          <div className={styles.pageFooter}>
            <span>{bookAuthor}</span>
            <span className={styles.pageNumber}>{String(pageNumber).padStart(2, '0')}</span>
          </div>
        </div>
      </div>
    ),
    [bookTitle, bookAuthor, epubChapters]
  )
  const selectedFrontKinds = useMemo(
    () =>
      frontMatter === false
        ? []
        : frontMatterKinds.filter((kind) =>
            kind === 'endpaper' ? frontEndpaper : !frontMatter?.sections || frontMatter.sections.includes(kind)
          ),
    [frontMatter, frontEndpaper]
  )
  const selectedClosingKinds = useMemo(
    () =>
      (['afterword', 'colophon', 'back-title'] as const).filter(
        (kind) =>
          backMatter !== false && (backMatter?.sections ? backMatter.sections.includes(kind) : kind !== 'back-title')
      ),
    [backMatter]
  )
  const paginationSources = useMemo<PaginationSource[]>(
    () => [
      ...[...selectedFrontKinds, ...selectedClosingKinds]
        .filter((kind) => kind === 'copyright' || kind === 'preface' || kind === 'afterword' || kind === 'colophon')
        .map((kind) => ({
          key: kind,
          content: getMatterContent(kind, matterProps),
          render: (content: React.ReactNode) => (
            <div className={styles.pageSurface}>
              <BookMatterPage
                {...matterProps}
                kind={kind}
                flowContent={content}
                onContents={showContentsAction ? noop : undefined}
                onRestart={showRestart ? noop : undefined}
              />
            </div>
          ),
        })),
      ...(isImageMode
        ? []
        : rawFaces.map((face, index) => ({
            key: `body-${index}`,
            content: face.content,
            render: (content: React.ReactNode) => renderTextFace(face, content, 1),
          }))),
    ],
    [
      selectedFrontKinds,
      selectedClosingKinds,
      matterProps,
      isImageMode,
      rawFaces,
      renderTextFace,
      showContentsAction,
      showRestart,
    ]
  )
  const {
    parts: pageParts,
    ready: paginationReady,
    measurement,
  } = useBookPagination(
    paginationSources,
    effectiveWidth,
    effectiveHeight,
    JSON.stringify([resolvedPagePadding, resolvedLeftPagePadding, bodyTypography, fontFamily, coverFontFamily])
  )
  const slices = (key: string, content: React.ReactNode): PageSlice[] =>
    pageParts[key] ?? [{ start: 0, end: 0, content, scale: 1 }]
  let previousFaceBackground: string | undefined
  const usedFaceBackgrounds = new Set<string>()
  const firstFaceByEntry: number[] = []
  const faces = rawFaces
    .flatMap((face, sourceIndex) =>
      slices(`body-${sourceIndex}`, face.content).map((part, partIndex) => ({
        ...face,
        ...part,
        sourceIndex,
        sourceKey: `body-${sourceIndex}`,
        chapterTitle: partIndex === 0 ? face.title : undefined,
      }))
    )
    .map((face, index) => {
      firstFaceByEntry[face.entryIndex] ??= index
      const background = resolvePageBackground(face.background, index, previousFaceBackground, usedFaceBackgrounds)
      previousFaceBackground = background
      if (background) usedFaceBackgrounds.add(background)
      return { ...face, background }
    })
  const frontEntries = selectedFrontKinds.flatMap((kind) =>
    slices(kind, undefined).map((part, index, all) => ({ kind, part, index, count: all.length }))
  )
  const closingEntries = selectedClosingKinds.flatMap((kind) =>
    slices(kind, undefined).map((part, index, all) => ({ kind, part, index, count: all.length }))
  )
  const hasContent = faces.length > 0 && (!isPdfMode || isImageMode) && paginationReady
  const preparingPagination = faces.length > 0 && (!isPdfMode || isImageMode) && !paginationReady
  const keepRulerPreview = showJacketRulers && jacketAttached && jacketRulerUsed && preparedMeshRef.current
  /* After the closed case has painted once, a later recapture — including the
     size change that follows 合上 — keeps the painted book on screen. Controls
     still wait until the new capture is ready. */
  const holdClosedPreview = preparedMeshRef.current && !meshFailed
  const preparingClosedPreview =
    hasContent &&
    view === 'front' &&
    !meshReady &&
    !meshFailed &&
    !jacketUpdating &&
    !keepRulerPreview &&
    !holdClosedPreview
  const preparingBook = preparingPagination || preparingClosedPreview
  const faceCount = faces.length
  const chapters = isImageMode
    ? []
    : faces.flatMap((face, faceIndex) =>
        face.chapterTitle ? [{ title: face.chapterTitle, pageNumber: faceIndex + 1, faceIndex }] : []
      )
  const contentsPages: Array<typeof chapters> = []
  if (showContents) {
    for (let index = 0; index < Math.max(1, chapters.length); index += chapterLimit) {
      contentsPages.push(chapters.slice(index, index + chapterLimit))
    }
  }
  const contentsPageCount = contentsPages.length
  const {
    innerCoverCount,
    firstFrontMatterPage,
    firstContentsPage,
    contentsBlankCount,
    firstFacePage,
    firstOpenPage,
    bodyEndPage,
    endBlankPageCount,
    afterwordPage,
    firstRearBindingPage,
    lastOpenPage,
    backCoverPage,
  } = createBookLayout({
    frontInsideCover,
    rearBindingCount: rearBindingKinds.length,
    frontCount: frontEntries.length,
    closingCount: compactEnd ? 1 : closingEntries.length,
    contentsCount: contentsPageCount,
    alignBody: showStartReading,
    alignRear: showTextEnd,
    faceCount,
    single: isSinglePage,
  })
  const spreadWidth = isSinglePage ? 1 : 2
  const resolveEntryFace = (entry: number) => {
    const index = Math.min(firstFaceByEntry.length - 1, Math.max(0, Math.floor(entry)))
    return firstFaceByEntry[index] ?? 0
  }
  const resolveSourceFace = (location: BookSourceLocation) => {
    let match = 0
    for (let faceIndex = 0; faceIndex < faces.length; faceIndex++) {
      const part = faces[faceIndex]
      if (part.sourceIndex > location.index) break
      if (part.sourceIndex === location.index && (part.start ?? 0) > location.offset) break
      match = faceIndex
    }
    return match
  }
  const reportReadingLocation = (faceIndex: number, visibleStart: number, visibleEnd: number) => {
    const part = faces[faceIndex]
    if (!onReadingLocationChange || !part) return
    const preferred = readingLocation ? resolveSourceFace(readingLocation) : -1
    onReadingLocationChange(
      readingLocation && preferred >= visibleStart && preferred < visibleEnd
        ? readingLocation
        : { index: part.sourceIndex, offset: part.start ?? 0 },
      visibleEnd >= faces.length
    )
  }
  const visibleFaceStart = Math.max(firstFacePage, currentEnginePage)
  const visibleFaceEnd = Math.min(bodyEndPage, currentEnginePage + spreadWidth)
  const visibleStartPage = visibleFaceStart - firstFacePage + 1
  const visibleEndPage = Math.max(0, visibleFaceEnd - firstFacePage)
  const contentsStartPage = Math.min(contentsPageCount, Math.max(1, currentEnginePage - firstContentsPage + 1))
  const contentsEndPage = Math.min(
    contentsPageCount,
    Math.max(contentsStartPage, currentEnginePage + (isSinglePage ? 1 : 2) - firstContentsPage)
  )
  const contentsPageLabel =
    contentsPageCount > 1 && contentsStartPage !== contentsEndPage
      ? `目录 ${contentsStartPage}–${contentsEndPage}`
      : `目录 ${contentsStartPage}/${contentsPageCount}`
  const bodyLabel = (
    <>
      {visibleStartPage === visibleEndPage ? visibleStartPage : `${visibleStartPage}–${visibleEndPage}`}
      <span className={styles.navTotal}> / {faceCount}</span>
    </>
  )
  const labelAt = (page: number) => {
    if (page === backCoverPage) return '封底'
    if (innerCoverCount && page === 1) return matterLabels['front-inside-cover']
    if (page >= firstContentsPage && page < firstFacePage) return contentsPageLabel
    if (page >= firstFacePage && page < bodyEndPage) return bodyLabel
    if (page === bodyEndPage && endBlankPageCount) return showTextEnd ? matterLabels['text-end'] : null
    if (compactEnd && page === afterwordPage) return '阅读结束'
    const bindingKind = rearBindingKinds[page - firstRearBindingPage]
    if (bindingKind) return matterLabels[bindingKind]
    const entry =
      page < firstContentsPage ? frontEntries[page - firstFrontMatterPage] : closingEntries[page - afterwordPage]
    if (entry) return `${matterLabels[entry.kind]}${entry.count > 1 ? ` ${entry.index + 1}/${entry.count}` : ''}`
    return null
  }
  const visibleLabels = [
    ...new Set(
      (isSinglePage || atBackCover ? [currentEnginePage] : [currentEnginePage, currentEnginePage + 1]).map(labelAt)
    ),
  ].filter((label) => label != null)
  const readingProgress = faceCount ? Math.round((visibleEndPage / faceCount) * 100) : 0
  useImagePreloader(isPdfMode ? undefined : pageImages, currentFace, true)

  const holdTurnButtonFocus = () => {
    const focused = document.activeElement
    if (
      focused instanceof HTMLButtonElement &&
      focused.hasAttribute('data-book-turn-control') &&
      containerRef.current?.contains(focused)
    ) {
      turnButtonFocus.current = focused
      containerRef.current.focus({ preventScroll: true })
    }
  }
  // Keep focus on a stable element while controls are disabled or replaced.
  // Returning focus only while the book itself is still focused respects Tab during a turn.
  useLayoutEffect(() => {
    if (isTurning || isTurningBook) return
    if (focusClosedCover.current && coverTriggerRef.current && isClosedCover) {
      focusClosedCover.current = false
      if (document.activeElement === containerRef.current) coverTriggerRef.current.focus({ preventScroll: true })
    }
    const button = turnButtonFocus.current
    turnButtonFocus.current = null
    if (button?.isConnected && !button.disabled && document.activeElement === containerRef.current) {
      button.focus({ preventScroll: true })
    }
  }, [isTurning, isTurningBook, isClosedCover, meshReady, meshFailed, currentEnginePage])

  const reportPage = (page: number) => {
    // Reduced-motion turns update the visible spread without entering the turning state.
    if (page !== currentEnginePage) holdTurnButtonFocus()
    setCurrentEnginePage(page)
    if (
      isOpen &&
      !turnoverRef.current &&
      (page === 0 || page === backCoverPage) &&
      containerRef.current?.contains(document.activeElement)
    ) {
      focusClosedCover.current = true
      containerRef.current.focus({ preventScroll: true })
    }
    if (page === 0) {
      requestedEntry.current = undefined
      if (isOpen && !turnoverRef.current) {
        setPreviewAngles({ pitch: 0, yaw: 0, roll: 0 })
      }
      setCurrentFace(0)
      setAtEnd(false)
      setIsClosing(false)
      setView('front')
      if (isOpen && !turnoverRef.current) onClose?.()
      return
    }
    if (!hasOpened.current) {
      hasOpened.current = true
      if (!readingLocation) requestedEntry.current ??= controlledPage ?? defaultPage
    }
    if (page === backCoverPage) {
      setPreviewAngles({ pitch: 0, yaw: 0, roll: 0 })
      setView('back')
      setCurrentFace(Math.max(0, faceCount - 1))
      setAtEnd(true)
      return
    }
    setView('pages')
    setPreviewAngles({ pitch: 0, yaw: 0, roll: 0 })
    const face = Math.max(0, Math.min(faceCount - 1, page - firstFacePage))
    setCurrentFace(face)
    setAtEnd(page >= lastOpenPage)
    if (page + spreadWidth > firstFacePage && page < bodyEndPage) {
      const visibleStart = Math.max(0, page - firstFacePage)
      const visibleEnd = Math.min(faceCount, page + spreadWidth - firstFacePage)
      let bodyFace = visibleStart
      // When a spread starts with the previous entry's back or continuation, report the new entry on the right.
      if (
        visibleStart + 1 < visibleEnd &&
        firstFaceByEntry[faces[visibleStart].entryIndex] < visibleStart &&
        faces[visibleStart + 1].entryIndex !== faces[visibleStart].entryIndex
      ) {
        bodyFace = visibleStart + 1
      }
      const wanted = requestedEntry.current ?? controlledPage
      if (wanted !== undefined) {
        const target = resolveEntryFace(wanted)
        if (target >= visibleStart && target < visibleEnd) {
          bodyFace = target
          requestedEntry.current = undefined
        }
      }
      reportReadingLocation(bodyFace, visibleStart, visibleEnd)
      const index = faces[bodyFace].entryIndex
      if (index !== lastReportedPage.current) {
        lastReportedPage.current = index
        onPageChange?.(index)
      }
    }
  }
  const reportTurning = (turning: boolean) => {
    if (turning) holdTurnButtonFocus()
    const ended = turningRef.current && !turning
    turningRef.current = turning
    setIsTurning(turning)
    if (!turning) bookAudio.stop()
    if (ended) onFlipEnd?.(flipRef.current?.getPage() ?? currentEnginePage)
  }
  const openBook = () => {
    if (controlledOpen === false || isTurningBook) return
    if (document.activeElement === coverTriggerRef.current) containerRef.current?.focus({ preventScroll: true })
    bookAudio.unlock()
    if (soundEnabled) bookAudio.playBookOpen(openSound)
    setView('pages')
    const entry = controlledPage ?? (hasOpened.current ? undefined : defaultPage)
    if (!readingLocation && entry !== undefined) flipTo(entry)
    else flipRef.current?.next()
  }
  const anglePresets = atBackCover
    ? [
        { label: '封底', yaw: 0, pitch: 0 },
        { label: '3/4', yaw: -bookRotation, pitch: bookTilt },
        { label: '书脊', yaw: -90, pitch: bookTilt },
        { label: '封面', yaw: -180, pitch: bookTilt },
        { label: '俯视', yaw: -bookRotation, pitch: -48 },
      ]
    : [
        { label: '正面', yaw: 0, pitch: 0 },
        { label: '3/4', yaw: -bookRotation, pitch: bookTilt },
        { label: '书脊', yaw: 90, pitch: bookTilt },
        { label: '封底', yaw: -180, pitch: bookTilt },
        { label: '俯视', yaw: -bookRotation, pitch: -48 },
      ]
  const handleCoverPointerDown = (event: React.PointerEvent<HTMLButtonElement>) => {
    if (!enable3DViewControls || event.button !== 0) return
    if (!event.isPrimary) {
      if (event.pointerType === 'touch' && viewDragRef.current) {
        viewDragRef.current.intent = 'native'
        suppressCoverClickRef.current = true
        setIsDraggingView(false)
      }
      return
    }
    suppressCoverClickRef.current = false
    // Touch has implicit capture, and the browser can cancel it to pan or pinch.
    if (event.pointerType !== 'touch') event.currentTarget.setPointerCapture(event.pointerId)
    viewDragRef.current = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      startPitch: previewAngles.pitch,
      startYaw: previewAngles.yaw,
      startRoll: previewAngles.roll,
      intent: 'pending',
    }
  }
  const handleCoverPointerMove = (event: React.PointerEvent<HTMLButtonElement>) => {
    const drag = viewDragRef.current
    if (!enable3DViewControls || !drag || drag.pointerId !== event.pointerId || drag.intent === 'native') return
    const deltaX = event.clientX - drag.startX
    const deltaY = event.clientY - drag.startY
    const touch = event.pointerType === 'touch'
    if (drag.intent === 'pending') {
      if (Math.hypot(deltaX, deltaY) < (touch ? 8 : 5)) return
      if (touch && !touchRotatesFreely && Math.abs(deltaY) >= Math.abs(deltaX)) {
        drag.intent = 'native'
        return
      }
      drag.intent = 'rotate'
      setIsDraggingView(true)
    }
    const next = dragClosedBookOrientation(
      { x: drag.startPitch, y: drag.startYaw, z: drag.startRoll },
      deltaX,
      deltaY,
      atBackCover,
      touch && !touchRotatesFreely
    )
    setPreviewAngles({ pitch: next.x, yaw: next.y, roll: next.z })
  }
  const handleCoverPointerUp = (event: React.PointerEvent<HTMLButtonElement>) => {
    const drag = viewDragRef.current
    if (!drag || drag.pointerId !== event.pointerId) return
    if (drag.intent !== 'pending') {
      suppressCoverClickRef.current = true
      event.preventDefault()
    }
    viewDragRef.current = null
    setIsDraggingView(false)
    if (event.pointerType !== 'touch' && event.currentTarget.hasPointerCapture(event.pointerId))
      event.currentTarget.releasePointerCapture(event.pointerId)
  }
  const handleCoverPointerCancel = (event: React.PointerEvent<HTMLButtonElement>) => {
    if (viewDragRef.current?.pointerId !== event.pointerId) return
    viewDragRef.current = null
    suppressCoverClickRef.current = true
    setIsDraggingView(false)
  }
  const finishTurnover = () => {
    if (!turnoverRef.current) return
    // Swap the engine behind the completed 3D book, without turning through the pages.
    setPreviewAngles({ pitch: bookTilt, yaw: -bookRotation, roll: 0 })
    flipRef.current?.goTo(0, false)
    turnoverRef.current = false
    // The engine paints its new static page on its next frame. Keep the 3D book
    // visible until that frame and the wrapper's new pose have both been committed.
    turnoverFrameRef.current = requestAnimationFrame(() => {
      bookWrapperRef.current?.getBoundingClientRect()
      turnoverFrameRef.current = requestAnimationFrame(() => {
        setIsTurningBook(false)
      })
    })
  }
  const turnToFrontCover = (trigger: HTMLElement) => {
    if (isTurning || isTurningBook || !atBackCover || (!meshReady && !meshFailed)) return
    // The back-cover control disappears during turnover. Keep focus inside the
    // book while its front cover is being prepared, without moving unrelated focus.
    focusClosedCover.current = document.activeElement === trigger
    if (focusClosedCover.current) containerRef.current?.focus({ preventScroll: true })
    turnoverRef.current = true
    if (reducedMotion) finishTurnover()
    else setIsTurningBook(true)
  }
  const closeBook = () => {
    if (isClosing || closeRequestedRef.current) return
    if (soundEnabled) bookAudio.playBookClose(closeSound)
    if (turnoverRef.current) {
      finishTurnover()
      onClose?.()
      return
    }
    setPreviewAngles({ pitch: 0, yaw: 0, roll: 0 })
    if (!isOpen || !hasContent) {
      onClose?.()
      return
    }
    setIsClosing(true)
    if (flipRef.current?.getPage() === 0) {
      // Reverse a partly opened cover from its current angle, without snapping it shut first.
      flipRef.current.close()
      return
    }
    flipRef.current?.stop()
    bookAudio.stop()
    closeRequestedRef.current = true
    setMeshReady(false)
    setFrontCoverSnapshot(null)
    setSnapshotRequest((request) => request + 1)
  }
  const restartBook = () => {
    if (!isClosing && !isTurningBook) flipRef.current?.goTo(firstOpenPage)
  }
  const nextPage = () => {
    if (!isClosing && !isTurning && !isTurningBook && !atBackCover) flipRef.current?.next()
  }
  const previousPage = () => {
    if (!isClosing && !isTurning && !isTurningBook && (currentEnginePage > firstOpenPage || atEnd || atBackCover)) {
      flipRef.current?.previous()
    }
  }
  const flipTo = (index: number) => {
    const engine = flipRef.current
    if (isClosing || isTurningBook || !engine || !faceCount || !Number.isFinite(index)) return
    requestedEntry.current = index
    const target = firstFacePage + resolveEntryFace(index)
    const current = engine.getPage()
    if (current > 0 && target >= current && target < current + spreadWidth) {
      // goTo skips an already visible spread. A host may still have selected its other entry.
      engine.stop()
      reportPage(current)
    } else {
      engine.goTo(target, Math.abs(target - current) <= spreadWidth)
    }
  }
  const flipToSource = (location: BookSourceLocation) => {
    if (isClosing || isTurningBook || !hasContent || !flipRef.current || faces.length === 0) return false
    const target = firstFacePage + resolveSourceFace(location)
    const current = flipRef.current.getPage()
    if (target >= current && target < current + spreadWidth && current > 0) {
      flipRef.current.goTo(current, false)
      onReadingLocationChange?.(location, current - firstFacePage + spreadWidth >= faces.length)
      return true
    }
    flipRef.current.goTo(target, Math.abs(target - current) <= spreadWidth)
    return true
  }
  const openReadingSettings = (opener = document.activeElement) => {
    if (!showNavigation || !showReadingSettings || view !== 'pages' || isClosing) return
    if (settingsOpen || !containerRef.current) return
    settingsOpener.current =
      opener instanceof HTMLElement && opener !== document.body ? opener : settingsTrigger.current
    setReadingSample(sampleReadingStyle(containerRef.current))
    setSettingsOpen(true)
  }
  const closeReadingSettings = () => {
    if (settingsOpen) closeSettings(document.activeElement?.closest('[data-book-reading-settings]')?.id === settingsId)
  }
  // The handle is rebuilt on every render so it always closes over fresh state.
  useImperativeHandle(ref, () => ({
    nextPage,
    prevPage: previousPage,
    flipTo,
    flipToSource,
    openReadingSettings,
    closeReadingSettings,
  }))

  const controlledActionsRef = useRef({ openBook, closeBook })
  const previousControlledOpen = useRef(controlledOpen)
  useEffect(() => {
    controlledActionsRef.current = { openBook, closeBook }
  })
  useEffect(() => {
    const changed = previousControlledOpen.current !== controlledOpen
    previousControlledOpen.current = controlledOpen
    if (controlledOpen === false && changed) {
      controlledActionsRef.current.closeBook()
      return
    }
    if (!hasContent || controlledOpen === undefined) return
    const page = flipRef.current?.getPage() ?? 0
    if (controlledOpen && page === 0) controlledActionsRef.current.openBook()
  }, [controlledOpen, hasContent])

  const keyboardRef = useRef({ nextPage, previousPage, closeBook, lastOpenPage, isClosing })
  useEffect(() => {
    keyboardRef.current = { nextPage, previousPage, closeBook, lastOpenPage, isClosing }
  })
  useEffect(() => {
    if (!enableKeyboard || !isOpen || !hasContent) return
    const container = containerRef.current
    if (!container) return
    keyboardBooks.add(container)
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey || event.isComposing) return
      if (
        event.defaultPrevented ||
        (event.target instanceof Element &&
          event.target.closest(
            'input, textarea, select, [contenteditable]:not([contenteditable="false"]), [data-book-reading-settings]'
          ))
      )
        return
      const dialog = [...document.querySelectorAll('[role="dialog"][aria-modal="true"]')]
        .reverse()
        .find((element) => element.getClientRects().length && getComputedStyle(element).visibility === 'visible')
      const availableBooks = [...keyboardBooks].filter((book) => !dialog || dialog.contains(book))
      if (!availableBooks.includes(container)) return
      const focusedBook = availableBooks.find((book) => book.contains(document.activeElement))
      const eventTarget = event.target
      const targetBook =
        eventTarget instanceof Element ? availableBooks.find((book) => book.contains(eventTarget)) : undefined
      const selectedBook = focusedBook ?? targetBook ?? (availableBooks.length === 1 ? availableBooks[0] : undefined)
      if (selectedBook !== container) return
      const actions: Record<string, () => void> = {
        ArrowLeft: keyboardRef.current.previousPage,
        ArrowRight: keyboardRef.current.nextPage,
        Escape: keyboardRef.current.closeBook,
        Home: keyboardRef.current.closeBook,
        End: () => {
          if (!keyboardRef.current.isClosing && !turnoverRef.current)
            flipRef.current?.goTo(keyboardRef.current.lastOpenPage)
        },
      }
      if (actions[event.key]) {
        event.preventDefault()
        if (soundEnabled) bookAudio.unlock()
        actions[event.key]()
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => {
      window.removeEventListener('keydown', handleKeyDown)
      keyboardBooks.delete(container)
    }
  }, [enableKeyboard, isOpen, hasContent, soundEnabled, bookAudio])

  const controlledFace = controlledPage === undefined ? undefined : resolveEntryFace(controlledPage)
  useEffect(() => {
    if (controlledPage === undefined || controlledFace === undefined || !isOpen || isClosing || !hasContent) return
    const current = flipRef.current?.getPage()
    if (current === undefined) return
    // A controlled host may echo the entry just reported while the reader is on one of its continuation faces.
    const index = faces[controlledFace].entryIndex
    const visible = faces.slice(
      Math.max(0, current - firstFacePage),
      Math.max(0, current + spreadWidth - firstFacePage)
    )
    if (lastReportedPage.current === index && visible.some((part) => part.entryIndex === index)) return
    flipTo(controlledPage)
    // Only a new external target or a changed layout should initiate navigation.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [controlledPage, controlledFace, isOpen, isClosing, hasContent, firstFacePage, spreadWidth])
  const readingLocationIndex = readingLocation?.index
  const readingLocationOffset = readingLocation?.offset
  useEffect(() => {
    if (readingLocation === undefined || !isOpen || isClosing || faces.length === 0) return
    const target = firstFacePage + resolveSourceFace(readingLocation)
    const current = flipRef.current?.getPage()
    if (current === undefined || current === target) return
    if (current > 0 && target >= current && target < current + spreadWidth) return
    flipRef.current?.goTo(target)
    // The location fields are the external intent; faces/firstFacePage are read for the current pagination.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [readingLocationIndex, readingLocationOffset, isOpen, isClosing, firstFacePage, faces.length, spreadWidth])

  const renderContentsPage = (pageChapters: typeof chapters, contentsIndex: number) => (
    <div
      className={styles.innerContent}
      data-book-contents-page={contentsIndex}
      style={
        matterBackgrounds?.contents
          ? ({
              '--book-page-background': resolvePageBackground(matterBackgrounds.contents, contentsIndex),
            } as React.CSSProperties)
          : undefined
      }
    >
      <div className={styles.frontMatterHeader}>
        {chapters.length ? (contentsIndex === 0 ? '目录' : `目录（续 ${contentsIndex + 1}）`) : '扉页'}
      </div>
      {contentsIndex === 0 && (
        <div className={styles.frontMatterIntro}>
          <h2 className={styles.innerTitle}>{displayTitle.title}</h2>
          <p className={styles.innerAuthor}>{bookAuthor}</p>
        </div>
      )}
      {chapters.length ? (
        <ol className={styles.contentsList} aria-label={`章节目录，第 ${contentsIndex + 1} 页`} data-book-scroll>
          {pageChapters.map((chapter) => (
            <li key={chapter.pageNumber}>
              <button
                type="button"
                className={styles.contentsLink}
                aria-label={`跳转至第 ${chapter.pageNumber} 页：${chapter.title}`}
                onClick={() => flipRef.current?.goTo(firstFacePage + chapter.faceIndex)}
              >
                <span title={chapter.title}>{chapter.title}</span>
                <span className={styles.contentsFolio}>{String(chapter.pageNumber).padStart(2, '0')}</span>
              </button>
            </li>
          ))}
        </ol>
      ) : (
        <div
          className={styles.frontispiece}
          aria-hidden="true"
          style={coverImage ? { backgroundImage: `url(${coverImage})` } : undefined}
        />
      )}
      <div className={styles.frontMatterFooter}>
        <span>{chapters.length ? `目录 第 ${contentsIndex + 1} 页` : '图文阅读'}</span>
        {showStartReading && chapters.length === 0 && contentsBlankCount === 0 && (
          <button type="button" className={styles.startReading} onClick={() => flipRef.current?.goTo(firstFacePage)}>
            开始阅读
          </button>
        )}
      </div>
    </div>
  )
  const contentsPageElements = contentsPages.map((pageChapters, index) => renderContentsPage(pageChapters, index))
  const getMatterBackground = (kind: BookMatterKind, partIndex: number) => {
    const background =
      kind === 'contents-end'
        ? matterBackgrounds?.contentsEnd
        : kind === 'text-end'
          ? matterBackgrounds?.textEnd
          : kind === 'afterword'
            ? matterBackgrounds?.afterword
            : kind === 'colophon'
              ? matterBackgrounds?.colophon
              : undefined
    return resolvePageBackground(background, partIndex)
  }
  const renderMatterPage = (kind: BookMatterKind, part?: PageSlice, partIndex = 0, partCount = 1) => (
    <div
      className={styles.pageSurface}
      data-book-page-artwork={getMatterBackground(kind, partIndex) ? 'true' : undefined}
      style={
        getMatterBackground(kind, partIndex)
          ? ({ '--book-page-background': getMatterBackground(kind, partIndex) } as React.CSSProperties)
          : undefined
      }
    >
      <BookMatterPage
        {...matterProps}
        kind={kind}
        flowContent={part?.content}
        flowScale={part?.scale}
        part={partIndex}
        partCount={partCount}
        faceCount={faceCount}
        chapterCount={chapters.length}
        single={isSinglePage}
        onContents={showContentsAction ? () => flipRef.current?.goTo(firstContentsPage) : undefined}
        onRestart={showRestart ? restartBook : undefined}
        onRead={showStartReading ? () => flipRef.current?.goTo(firstFacePage) : undefined}
        jacketFlap={
          jacketAttached && dustJacket && (kind === 'front-inside-cover' || kind === 'back-inside-cover') ? (
            <BookJacketFlap
              side={kind === 'front-inside-cover' ? 'front' : 'back'}
              options={kind === 'front-inside-cover' ? dustJacket.frontFlap : dustJacket.backFlap}
              title={bookTitle}
              author={resolvedCoverAuthor}
              description={backCoverContent ?? coverContent}
              publisher={publication?.publisher ?? coverPublisher}
              color={jacketColor}
              textColor={jacketTextColor}
              background={kind === 'front-inside-cover' ? frontFlapBackground : backFlapBackground}
            />
          ) : undefined
        }
      />
    </div>
  )
  const pdfPageRenderStart = Math.max(0, currentFace - PDF_PRELOAD_AHEAD)
  const pdfPageRenderEnd = currentFace + (isSinglePage ? 1 : 2) + PDF_PRELOAD_AHEAD
  const spineArtwork = (
    <div
      className={styles.bindingSpine}
      data-cover-style={coverStyle}
      data-spine-style={spineStyle}
      style={{
        top: 0,
        left: 0,
        width: '100%',
        height: '100%',
        transform: 'none',
        ...(spineBackground ? { background: spineBackground } : {}),
      }}
    >
      <BookSpineCopy title={resolvedSpineTitle} subtitle={spineSubtitle} author={spineAuthor} spineStyle={spineStyle} />
    </div>
  )
  const frontArtwork = (
    <BookCoverArtwork
      image={coverImage}
      imagePosition={coverImagePosition}
      title={bookTitle}
      titleContent={coverTitle}
      label={coverLabel}
      content={coverContent}
      author={resolvedCoverAuthor}
      subtitle={coverSubtitle}
      publisher={coverPublisher}
      coverStyle={coverStyle}
      coverLayout={coverLayout}
      color={resolvedCoverColor}
      fontFamily={coverFontFamily}
      titleSize={coverTitleSize}
      titleColor={coverTitleColor}
      textColor={coverTextColor}
      accentColor={coverAccentColor}
      textAlign={coverTextAlign}
      titleStyle={coverTitleStyle}
      textured={textured}
    />
  )
  const backArtwork = (
    <BookBackCoverArtwork
      image={backCoverImage}
      imagePosition={backCoverImagePosition}
      label={backCoverLabel}
      title={resolvedBackCoverTitle}
      subtitle={backCoverSubtitle}
      content={backCoverContent}
      author={resolvedBackCoverAuthor}
      publisher={backCoverPublisher}
      coverStyle={backCoverStyle ?? coverStyle}
      coverLayout={backCoverLayout ?? coverLayout}
      color={resolvedBackCoverColor}
      fontFamily={backCoverFontFamily ?? coverFontFamily}
      titleColor={backCoverTitleColor}
      textColor={backCoverTextColor}
      accentColor={backCoverAccentColor}
      textAlign={backCoverTextAlign}
      titleStyle={backCoverTitleStyle}
      textured={backCoverTextured ?? textured}
    />
  )
  const resolvedBinding = useMemo(
    () => resolveBookBinding(binding, effectiveWidth, bookDepth, resolvedSpineAccentColor, paperColor ?? '#f6f3eb'),
    [binding, effectiveWidth, bookDepth, resolvedSpineAccentColor, paperColor]
  )
  const tilted = Math.abs(Math.sin((openTiltValue * Math.PI) / 180)) > 1e-6 && view === 'pages'
  const openRise = tilted ? Math.abs(bookRise(openStackDepth, openTiltValue)) : 0
  const jacketLayout = resolveBookJacketLayout(dustJacket, effectiveHeight, resolvedBinding.overhang)
  const jacketRevisionMountedRef = useRef(false)
  /* Position-only edits do not resize the jacket texture nodes. Keep the book
     busy until the delayed texture revision has recaptured the cover snapshot. */
  const jacketLayoutPendingRef = useRef(false)
  const jacketSizeKey = jacketAttached
    ? `${String(dustJacket?.height ?? '')}:${String(dustJacket?.position ?? '')}`
    : ''
  const jacketSizeSeenRef = useRef<string | null>(null)
  useLayoutEffect(() => {
    const previous = jacketSizeSeenRef.current
    jacketSizeSeenRef.current = jacketSizeKey
    /* Book resizes also change the resolved jacket pixels. Those still show
       preview preparation; only an authored height or position edit waits here. */
    if (previous === null || previous === '' || jacketSizeKey === '' || previous === jacketSizeKey) return
    if (!preparedMeshRef.current || meshFailed) return
    jacketLayoutPendingRef.current = true
    jacketToggleRef.current = true
    setJacketUpdating(true)
  }, [jacketSizeKey, meshFailed])
  useEffect(() => {
    /* Skip the mount pass: the first capture already uses this layout. */
    if (!jacketRevisionMountedRef.current) {
      jacketRevisionMountedRef.current = true
      return
    }
    const timer = window.setTimeout(() => {
      jacketLayoutPendingRef.current = false
      setJacketTextureRevision((revision) => revision + 1)
    }, 180)
    return () => window.clearTimeout(timer)
  }, [jacketLayout.height, jacketLayout.top])
  const jacketArtwork = resolveBookJacketArtwork(dustJacket)
  const frontFlapBackground = dustJacket
    ? (dustJacket.frontFlap?.background ?? dustJacket.flapBackground ?? jacketArtwork?.frontFlap)
    : undefined
  const backFlapBackground = dustJacket
    ? (dustJacket.backFlap?.background ?? dustJacket.flapBackground ?? jacketArtwork?.backFlap)
    : undefined
  const lastJacketPositionRef = useRef<number>(
    resolveBookJacketPosition(dustJacketProp ? dustJacketProp.position : undefined)
  )
  const initialJacketHeight = dustJacketProp ? dustJacketProp.height : undefined
  const lastJacketHeightRef = useRef<number | `${number}%`>(
    typeof initialJacketHeight === 'string' || typeof initialJacketHeight === 'number' ? initialJacketHeight : '100%'
  )
  const updateJacketFromRuler = (change: Pick<BookDustJacketOptions, 'height' | 'position'>) => {
    if (!dustJacketProp || !dustJacket) return
    markJacketToggle()
    let next = { ...dustJacket, ...change }
    if (change.height !== undefined) {
      const percent = Number.parseFloat(String(change.height))
      const safePercent = Number.isFinite(percent) ? Math.min(100, Math.max(0, percent)) : 100
      /* A zero-height jacket is the jacket taken off: park the slider at 0 and
         drive the same detach state the switch owns. */
      if (safePercent <= 0) {
        setJacketRulerUsed(true)
        setJacketEdits({
          sourceHeight: dustJacketProp.height,
          sourcePosition: dustJacketProp.position,
          height: '0%',
          position: 0,
        })
        setJacketDetached(true)
        return
      }
      const heightValue = `${safePercent}%` as `${number}%`
      lastJacketHeightRef.current = heightValue
      next = { ...next, height: heightValue }
      // Lifting the height ruler off zero puts the jacket back on.
      if (!jacketAttached) setJacketDetached(false)
    }
    const resolvedPosition = resolveBookJacketPosition(next.position)
    if (resolvedPosition > 0) lastJacketPositionRef.current = resolvedPosition
    setJacketRulerUsed(true)
    setJacketEdits({
      sourceHeight: dustJacketProp.height,
      sourcePosition: dustJacketProp.position,
      height: next.height,
      position: next.position,
    })
    onDustJacketChange?.(next)
  }
  const jacket =
    jacketAttached && dustJacket
      ? {
          front: (
            <BookJacketSurface color={jacketColor} textColor={jacketTextColor} background={jacketArtwork?.front}>
              {dustJacket.front === undefined ? (jacketArtwork ? null : frontArtwork) : dustJacket.front}
            </BookJacketSurface>
          ),
          back: (
            <BookJacketSurface color={jacketColor} textColor={jacketTextColor} background={jacketArtwork?.back}>
              {dustJacket.back === undefined ? (jacketArtwork ? null : backArtwork) : dustJacket.back}
            </BookJacketSurface>
          ),
          spine: (
            <BookJacketSurface color={jacketColor} textColor={jacketTextColor} background={jacketArtwork?.spine}>
              {dustJacket.spine === undefined ? (jacketArtwork ? null : spineArtwork) : dustJacket.spine}
            </BookJacketSurface>
          ),
          color: jacketColor,
          frontFlapBackground,
          backFlapBackground,
          flapWidth,
          height: jacketLayout.height,
          top: jacketLayout.top,
        }
      : undefined
  const jacketOverlay = (artwork: React.ReactNode, paper: React.ReactNode) =>
    jacketLayout.height === jacketLayout.fullHeight ? (
      paper
    ) : (
      <>
        {artwork}
        <div className={styles.jacketOverlay}>{paper}</div>
      </>
    )
  const visibleFrontArtwork = jacket ? jacketOverlay(frontArtwork, jacket.front) : frontArtwork
  const visibleBackArtwork = jacket ? jacketOverlay(backArtwork, jacket.back) : backArtwork
  const visibleSpineArtwork = jacket ? jacketOverlay(spineArtwork, jacket.spine) : undefined
  const ribbonPage = frontEndpaper ? firstFrontMatterPage : firstFacePage
  const flipPages: FlipPage[] = [
    {
      key: 'cover',
      density: 'hard' as const,
      className: cn(styles.sheet, styles.coverSheet),
      content: matchingFrontSnapshot ? (
        <img
          data-book-front-snapshot
          className={styles.backCoverSnapshot}
          src={matchingFrontSnapshot.src}
          alt=""
          draggable={false}
          style={{
            width: matchingFrontSnapshot.width,
            height: matchingFrontSnapshot.height,
            left: matchingFrontSnapshot.left,
            top: matchingFrontSnapshot.top,
          }}
        />
      ) : (
        visibleFrontArtwork
      ),
    },
    ...(innerCoverCount
      ? [
          {
            key: 'inner-cover',
            density: 'hard' as const,
            className: cn(styles.sheet, styles.innerCoverSheet),
            content: renderMatterPage('front-inside-cover'),
          },
        ]
      : []),
    ...frontEntries.map(({ kind, part, index, count }) => ({
      key: part.start ? `${kind}-cont-${part.start}` : kind,
      className: styles.sheet,
      content: renderMatterPage(kind, part, index, count),
    })),
    ...contentsPageElements.map((content, index) => ({
      key: `contents-${index}`,
      density: 'soft' as const,
      className: index === 0 && frontMatter === false ? cn(styles.sheet, styles.innerCoverSheet) : styles.sheet,
      content,
    })),
    ...(contentsBlankCount
      ? [{ key: 'contents-end', className: styles.sheet, content: renderMatterPage('contents-end') }]
      : []),
    ...faces.map((face, index) => ({
      key: face.start ? `page-${face.sourceIndex}-cont-${face.start}` : `page-${face.sourceIndex}`,
      className: styles.sheet,
      content: !isImageMode ? (
        renderTextFace(face, face.content, index + 1, face.scale)
      ) : isPdfMode && (index < pdfPageRenderStart || index >= pdfPageRenderEnd) ? (
        <div className={styles.pageSurface} />
      ) : (
        <div
          className={cn(styles.pageSurface, mediaLayout === 'full' && styles.fullMediaPage)}
          data-book-source-index={face.sourceIndex}
          data-book-media-layout={mediaLayout}
          data-book-page-artwork="true"
        >
          <div className={styles.pageLayout}>
            {mediaLayout === 'inset' && <div className={styles.runningHead}>{bookTitle}</div>}
            <div className={styles.pageContent}>
              {isImageMode ? (
                <div className={styles.pageImage}>
                  <LazyPageImage
                    key={`${index}-${resolvedImages?.[index] ?? 'pending'}`}
                    src={resolvedImages?.[index]}
                    shouldLoad={isPdfMode || Math.abs(index - currentFace) <= PRELOAD_RANGE * 2}
                    alt={`第 ${index + 1} 页`}
                    loadingText={isPdfMode ? 'PDF 页面渲染中…' : '加载中...'}
                    failureMessage={isPdfMode ? pdfPageErrors[index] : undefined}
                    fit={mediaFit}
                  />
                </div>
              ) : (
                <>
                  {face.title && <h3 className={styles.pageTitle}>{face.title}</h3>}
                  <div className={styles.pageText} data-book-scroll>
                    {face.content}
                  </div>
                </>
              )}
            </div>
            {mediaLayout === 'inset' && (
              <div className={styles.pageFooter}>
                <span>{bookAuthor}</span>
                <span className={styles.pageNumber}>{String(index + 1).padStart(2, '0')}</span>
              </div>
            )}
          </div>
        </div>
      ),
    })),
    ...(endBlankPageCount
      ? [
          {
            key: 'blank',
            className: styles.sheet,
            content: showTextEnd ? renderMatterPage('text-end') : <div className={styles.pageSurface} />,
          },
        ]
      : []),
    ...(compactEnd
      ? [
          {
            key: 'end',
            density: 'soft' as const,
            className: cn(styles.sheet, styles.innerCoverSheet),
            content: (
              <div className={cn(styles.pageSurface, styles.backCoverInner)}>
                <BookOpen className={styles.endIcon} size={28} aria-hidden="true" />
                <p className={styles.endText}>读完了</p>
                <p className={styles.endTitle}>{bookTitle}</p>
                {showRestart && (
                  <button onClick={restartBook} className={styles.restartButton}>
                    <RefreshCcw size={14} />
                    从头阅读
                  </button>
                )}
              </div>
            ),
          },
        ]
      : closingEntries.map(({ kind, part, index, count }) => ({
          key: part.start ? `${kind}-cont-${part.start}` : kind,
          className: styles.sheet,
          content: renderMatterPage(kind, part, index, count),
        }))),
    ...rearBindingKinds.map((kind) =>
      kind === 'back-inside-cover'
        ? {
            key: 'back-inner-cover',
            density: 'hard' as const,
            className: cn(styles.sheet, styles.innerCoverSheet),
            content: renderMatterPage(kind),
          }
        : { key: kind, className: styles.sheet, content: renderMatterPage(kind) }
    ),
    {
      key: 'back-cover',
      density: 'hard' as const,
      className: cn(styles.sheet, styles.coverSheet, styles.backCoverSheet),
      content: matchingBackSnapshot ? (
        <img
          data-book-back-snapshot
          className={styles.backCoverSnapshot}
          src={matchingBackSnapshot.src}
          alt=""
          draggable={false}
          style={{
            width: matchingBackSnapshot.width,
            height: matchingBackSnapshot.height,
            left: matchingBackSnapshot.left,
            top: matchingBackSnapshot.top,
          }}
        />
      ) : (
        visibleBackArtwork
      ),
    },
  ].map((page, index) =>
    'density' in page && page.density === 'hard'
      ? page
      : {
          ...page,
          content: (
            <>
              {page.content}
              <div className={styles.readingPageLayers} aria-hidden="true">
                <span />
              </div>
              {resolvedBinding.ribbon && index === ribbonPage && (
                <BookRibbon part="page" height={effectiveHeight} ribbon={resolvedBinding.ribbon} />
              )}
            </>
          ),
        }
  )

  const layoutPages = flipPages.map((page, index) => ({
    key: page.key,
    source:
      index >= firstFacePage && index < bodyEndPage
        ? faces[index - firstFacePage].sourceKey
        : page.key.replace(/-cont-\d+$/, ''),
    offset:
      index >= firstFacePage && index < bodyEndPage
        ? faces[index - firstFacePage].start
        : Number(page.key.match(/-(\d+)$/)?.[1] ?? 0),
  }))
  const previousLayout = useRef(layoutPages)
  const oldAnchor = previousLayout.current[currentEnginePage]
  const layoutChanged =
    previousLayout.current.map((entry) => entry.key).join('|') !== layoutPages.map((entry) => entry.key).join('|')
  const anchoredPage =
    layoutChanged && oldAnchor
      ? Math.max(
          0,
          layoutPages.reduce(
            (found, entry, index) =>
              entry.source === oldAnchor.source && entry.offset <= oldAnchor.offset ? index : found,
            0
          )
        )
      : currentEnginePage
  const openingSeed =
    currentEnginePage === 0 && isOpen && !isClosing
      ? (controlledPage ?? (hasOpened.current ? undefined : defaultPage))
      : undefined
  // A short book's first spread is also its last. Keep the text anchor when that spread splits.
  const requestedStartPage =
    isOpen && !isClosing
      ? atBackCover
        ? backCoverPage
        : readingLocation && faces.length > 0
          ? Math.min(firstFacePage + resolveSourceFace(readingLocation), lastOpenPage)
          : openingSeed !== undefined
            ? firstFacePage + resolveEntryFace(openingSeed)
            : Math.min(anchoredPage || (atEnd ? lastOpenPage : firstOpenPage), lastOpenPage)
      : 0
  // Match the engine's spread anchor when a single right-hand page becomes part of a double spread.
  const startPage =
    !isSinglePage && requestedStartPage > 0 && requestedStartPage < backCoverPage && requestedStartPage % 2 === 0
      ? requestedStartPage - 1
      : requestedStartPage
  useLayoutEffect(() => {
    previousLayout.current = layoutPages
    if (layoutChanged && currentEnginePage > 0) {
      setCurrentEnginePage(startPage)
      setCurrentFace(Math.max(0, Math.min(faceCount - 1, startPage - firstFacePage)))
      setAtEnd(startPage >= lastOpenPage)
    }
  }, [layoutPages, layoutChanged, currentEnginePage, startPage, faceCount, firstFacePage, lastOpenPage])

  const toggleSound = () => changeSound(!soundEnabled)
  const toggleJacket = () => {
    if (jacketAttached) {
      // Taking the jacket off also drops its ruler to the far left.
      updateJacketFromRuler({ height: '0%' })
      return
    }
    setJacketDetached(false)
    /* Re-attach where the reader last had it (a fresh jacket starts at the tail). */
    updateJacketFromRuler({ height: lastJacketHeightRef.current, position: lastJacketPositionRef.current })
  }
  const jacketSwitch =
    hasContent &&
    isClosedCover &&
    !isTurning &&
    !isTurningBook &&
    !isClosing &&
    (showViewControls || showJacketRulers) &&
    dustJacket ? (
      <button
        type="button"
        role="switch"
        aria-checked={jacketAttached}
        className={styles.jacketControl}
        disabled={!meshReady && !meshFailed}
        onClick={toggleJacket}
      >
        护封
        <span className={styles.jacketSwitchTrack} aria-hidden="true" />
      </button>
    ) : null
  const showClosedControls =
    hasContent &&
    isClosedCover &&
    !isTurning &&
    !isTurningBook &&
    ((enable3DViewControls && showViewControls) || (showJacketRulers && !!dustJacket)) &&
    (meshReady || meshFailed || jacketUpdating || keepRulerPreview)
  /* The closed back cover keeps only the 3D view bar; it carries the close action. */
  const hideNavigationOnBackCover = atBackCover && showClosedControls
  const settingsAvailable = showNavigation && showReadingSettings && view === 'pages' && !isClosing
  const toolbarHidden = settingsAvailable && !!activeReadingSettings.hideToolbar
  useEffect(() => {
    if (!settingsAvailable) setSettingsOpen(false)
  }, [settingsAvailable])
  const toggleReadingSettings = () => {
    if (toolbarHidden && !settingsOpen) {
      applyReadingSettings({ hideToolbar: false })
    } else if (settingsOpen) {
      setSettingsOpen(false)
    } else {
      openReadingSettings(settingsTrigger.current)
    }
  }
  // startPage is already anchored to the left face of a double spread.
  const openLeftHard = !isSinglePage && flipPages[startPage]?.density === 'hard'
  const openRightHard = flipPages[startPage + (isSinglePage ? 0 : 1)]?.density === 'hard'
  const openHardSide =
    openLeftHard && openRightHard ? 'both' : openLeftHard ? 'left' : openRightHard ? 'right' : undefined

  return (
    <div
      ref={containerRef}
      tabIndex={enableKeyboard && isOpen && hasContent ? 0 : -1}
      role="group"
      aria-label={bookTitle}
      className={cn(styles.container, isSinglePage && styles.singlePageContainer, className)}
      data-interactive-book
      data-book-typography={activeTypography || undefined}
      data-book-paper={isDarkPaperColor(paperColor) ? 'dark' : undefined}
      data-book-spine-shape={resolvedBinding.spine}
      data-book-jacket={dustJacket ? (jacketAttached ? 'attached' : 'removed') : undefined}
      /* Tied to the rulers being on screen, not to the jacket being on: the toolbar
         layout below must not reflow when the jacket is taken off. */
      data-book-jacket-rulers={showJacketRulers && !!dustJacket && isClosedCover ? 'true' : undefined}
      data-book-pagination-ready={paginationReady}
      data-book-view={view}
      data-book-preview-pending={preparingClosedPreview || undefined}
      data-book-loading={preparingBook || undefined}
      data-open-3d={tilted ? 'true' : undefined}
      aria-busy={isTurningBook || isClosing || preparingBook || jacketUpdating}
      onClickCapture={(event) => {
        if (isClosing) {
          event.preventDefault()
          event.stopPropagation()
        }
      }}
      onPointerDownCapture={() => {
        if (soundEnabled) bookAudio.unlock()
      }}
      style={
        {
          maxWidth: typeof width === 'number' ? width * 2 + 120 + paperEdgeSpace : '100%',
          minHeight: effectiveHeight + (isSinglePage ? 100 : 140),
          '--book-depth': `${bookDepth}px`,
          '--book-reading-edge-depth': `${readingEdgeDepth}px`,
          '--book-open-stack-depth': `${openStackDepth}px`,
          '--book-board-thickness': `${resolvedBinding.boardThickness}px`,
          '--book-overhang': `${resolvedBinding.overhang}px`,
          '--book-endpaper-overhang': `${resolvedBinding.endpaperOverhang}px`,
          '--book-joint-width': `${resolvedBinding.jointWidth}px`,
          '--book-headband-color': resolvedBinding.headband ? resolvedBinding.headband.color : 'transparent',
          '--book-headband-secondary': resolvedBinding.headband
            ? resolvedBinding.headband.secondaryColor
            : 'transparent',
          '--book-ribbon-color': resolvedBinding.ribbon ? resolvedBinding.ribbon.color : 'transparent',
          '--book-ribbon-width': `${resolvedBinding.ribbon ? resolvedBinding.ribbon.width : 0}px`,
          '--book-flap-width': `${flapWidth * (effectiveWidth - 1)}px`,
          '--book-jacket-paper': jacketColor,
          '--book-jacket-height': `${jacketLayout.height}px`,
          '--book-jacket-top': `${jacketLayout.top}px`,
          '--book-jacket-height-ratio': jacketLayout.height / jacketLayout.fullHeight,
          '--book-jacket-top-ratio': jacketLayout.top / jacketLayout.fullHeight,
          '--book-matter-title-font':
            coverFontFamily ?? fontFamily ?? "'Songti SC', 'Noto Serif CJK SC', Georgia, serif",
          '--book-edge-space': `${paperEdgeSpace}px`,
          '--book-color': resolvedCoverColor,
          ...(foreEdgeImage
            ? {
                '--book-fore-edge-artwork': `url(${JSON.stringify(foreEdgeImage)})`,
              }
            : {}),
          '--spine-color': spineColor ?? resolvedCoverColor,
          ...(pageBackground ? { '--book-page-background': pageBackground } : {}),
          '--spine-text-override': resolvedSpineTextColor,
          '--spine-accent-override': resolvedSpineAccentColor,
          ...(coverFontFamily ? { '--cover-font-family': coverFontFamily } : {}),
          ...(coverTitleSizeValue ? { '--cover-title-size': coverTitleSizeValue } : {}),
          ...(coverTitleColor ? { '--cover-title-color-override': coverTitleColor } : {}),
          ...(coverTextColor ? { '--cover-text-color-override': coverTextColor } : {}),
          ...(coverAccentColor ? { '--cover-accent-override': coverAccentColor } : {}),
          '--cover-title-align': coverTextAlign ?? (coverLayout === 'standard' ? 'left' : 'center'),
          ...(paperColor ? { '--reading-paper': paperColor } : {}),
          ...(paperTexture ? { '--book-paper-texture': paperTexture } : {}),
          ...(spineShadowColor ? { '--book-spine-shadow': spineShadowColor } : {}),
          ...(textColor ? { '--reading-ink': textColor, '--reading-body': textColor } : {}),
          ...(mutedColor ? { '--reading-muted': mutedColor } : {}),
          ...(ruleColor ? { '--reading-rule': ruleColor, '--reading-border': ruleColor } : {}),
          ...(fontFamily ? { '--book-font-family': fontFamily } : {}),
          '--book-body-font-family': bodyFont,
          '--book-body-font-size': bodyFontSize === undefined ? undefined : `${bodyFontSize}px`,
          '--book-body-line-height': bodyLineHeight,
          '--book-body-paragraph-spacing': bodyParagraphSpacing === undefined ? undefined : `${bodyParagraphSpacing}px`,
          '--book-body-text-align': bodyAlign,
          '--book-curvature': String(resolvedPaperCurvature),
          '--book-gutter-depth': String(resolvedGutterDepth),
          '--book-page-padding': resolvedPagePadding,
          '--book-left-page-padding': resolvedLeftPagePadding,
        } as React.CSSProperties
      }
    >
      {measurement}
      <div ref={sizeProbeRef} className={styles.sizeProbe} style={{ width, height }} aria-hidden="true" />
      <div className={styles.previewLoading} aria-hidden={!preparingBook} inert={!preparingBook}>
        {loadingContent ?? <span role="status">{preparingPagination ? '正在整理书页…' : '正在准备书籍…'}</span>}
      </div>
      {!hasContent && ((!pages.length && !epubChapters?.length) || (isPdfMode && (pdfError || !pdfPageCount))) ? (
        <div
          className={styles.emptyState}
          style={{
            width: effectiveWidth * (isSinglePage ? 1 : 2),
            height: effectiveHeight,
            marginInline: paperEdgeSpace / 2,
          }}
        >
          {isPdfMode && pdfError ? (
            <>
              <strong>PDF 加载失败</strong>
              <small>{pdfError}</small>
            </>
          ) : isPdfMode && (pdfLoading || !pdfPageCount) ? (
            'PDF 加载中…'
          ) : (
            '暂无内容'
          )}
        </div>
      ) : (
        <div
          className={cn(styles.bookViewport, isSinglePage && styles.singlePageViewport)}
          data-interactive-book-viewport
          data-book-open={String(isOpen)}
          aria-hidden={preparingBook || undefined}
          inert={preparingBook}
          style={
            {
              width: effectiveWidth * (isSinglePage ? 1 : 2),
              height: effectiveHeight,
              '--page-width': `${effectiveWidth}px`,
              '--book-jacket-front-flap-background': frontFlapBackground || jacketColor,
              '--book-jacket-back-flap-background': backFlapBackground || jacketColor,
            } as React.CSSProperties
          }
        >
          <div
            ref={bookWrapperRef}
            className={cn(
              styles.bookWrapper,
              isOpen && styles.open,
              isSinglePage && styles.singlePage,
              isTurningBook && styles.turnoverHidden
            )}
            inert={isTurningBook}
            aria-hidden={isTurningBook || undefined}
            data-view-dragging={isDraggingView || undefined}
            data-book-closing={isClosing || undefined}
            data-leaf-clip={clipLeaves ? undefined : 'false'}
            /* The painted 3D case is the closed book as soon as it is ready; the CSS
               volume stays a fallback only, so the hand-off cannot double-draw. */
            data-book-preview-mesh-ready={(meshReady || holdClosedPreview) && !meshFailed ? 'true' : undefined}
            data-mesh-closed={
              isClosedCover &&
              !isClosing &&
              !meshFailed &&
              !isTurning &&
              !isTurningBook &&
              (meshReady || jacketUpdating || keepRulerPreview || holdClosedPreview)
                ? 'true'
                : undefined
            }
            data-book-preview-surface
            data-open-hard-side={openHardSide}
            style={
              {
                width: effectiveWidth * (isSinglePage ? 1 : 2),
                height: effectiveHeight,
                '--page-width': `${effectiveWidth}px`,
                '--book-tilt': `${bookTilt}deg`,
                '--book-rotation': `${bookRotation}deg`,
                '--book-preview-pitch': `${previewAngles.pitch}deg`,
                '--book-preview-yaw': `${previewAngles.yaw}deg`,
                '--book-preview-roll': `${previewAngles.roll}deg`,
                '--book-open-tilt': `${openTiltValue}deg`,
              } as React.CSSProperties
            }
          >
            <div className={styles.spreadBoards} aria-hidden="true">
              <div>
                {!isSinglePage && <i className={styles.boardEdge} />}
                {jacketAttached && <i className={styles.jacketBoardEdge} />}
                {tilted && <i className={styles.openBoardTail} data-open-board-tail />}
              </div>
              <div
                style={
                  {
                    '--book-case-rim-color':
                      isSinglePage && currentEnginePage <= 1 ? resolvedCoverColor : resolvedBackCoverColor,
                  } as React.CSSProperties
                }
              >
                {!isSinglePage && <i className={styles.boardEdge} />}
                {jacketAttached && <i className={styles.jacketBoardEdge} />}
                {tilted && <i className={styles.openBoardTail} data-open-board-tail />}
              </div>
            </div>
            {resolvedBinding.ribbon && (
              <div
                className={styles.readingRibbon}
                data-book-single={isSinglePage || undefined}
                data-ribbon-left={(!isSinglePage && ribbonPage === startPage) || undefined}
                aria-hidden="true"
              >
                <BookRibbon
                  part="strand"
                  height={effectiveHeight}
                  ribbon={resolvedBinding.ribbon}
                  overlap={2 + openRise}
                />
              </div>
            )}
            {resolvedBinding.headband && (
              <div className={styles.readingHeadbands} aria-hidden="true">
                <i data-book-binding-detail="headband" />
                <i data-book-binding-detail="headband" />
              </div>
            )}
            {tilted && (
              <OpenBookVolume
                single={isSinglePage}
                leftHard={openLeftHard && !isTurning}
                rightHard={openRightHard && !isTurning}
              />
            )}
            <div className={styles.closedVolume} aria-hidden="true">
              <div className={styles.volumeBackBoard}>
                <div className={cn(styles.volumeBackArtwork, atBackCover && styles.volumeBackArtworkFlipped)}>
                  {atBackCover ? visibleFrontArtwork : visibleBackArtwork}
                </div>
              </div>
              <div
                className={styles.bindingSpine}
                data-cover-style={coverStyle}
                data-spine-style={spineStyle}
                style={spineBackground ? { background: spineBackground } : undefined}
              >
                {visibleSpineArtwork ?? (
                  <BookSpineCopy
                    title={resolvedSpineTitle}
                    subtitle={spineSubtitle}
                    author={spineAuthor}
                    spineStyle={spineStyle}
                  />
                )}
              </div>
              <BookPageBlock depth={bookDepth} height={effectiveHeight} binding={resolvedBinding} />
            </div>
            <PageFlipRenderer
              key={`${isSinglePage}-${flipPages.map((page) => page.key).join('|')}`}
              ref={flipRef}
              pages={flipPages}
              width={effectiveWidth}
              height={effectiveHeight}
              single={isSinglePage}
              rise={openRise}
              pitch={openTiltValue}
              edgeDepth={readingEdgeDepth}
              startPage={startPage}
              interactive={isOpen && !isClosing && !atBackCover && !isTurningBook}
              showCorners={showCornerFlip}
              turnStyle={pageTurn}
              reducedMotion={reducedMotion}
              onFlip={reportPage}
              onTurning={reportTurning}
              onTurnStart={(event) => {
                onFlipStart?.(event)
                if (soundEnabled) bookAudio.play(event, pageTurnSound || soundSrc)
              }}
            />
          </div>
          {HardcoverRenderer && (
            <HardcoverRenderer
              width={effectiveWidth}
              height={effectiveHeight}
              depth={bookDepth}
              binding={resolvedBinding}
              paperColor={paperColor ?? '#f6f3eb'}
              foreEdgeImage={foreEdgeImage}
              viewportWidth={effectiveWidth * (isSinglePage ? 1 : 2)}
              front={frontArtwork}
              back={backArtwork}
              spine={spineArtwork}
              jacket={jacket}
              coverColor={resolvedCoverColor}
              backCoverColor={resolvedBackCoverColor}
              spineColor={spineColor ?? resolvedCoverColor}
              spineJointArtwork={spineJointArtwork}
              active={showHardcover}
              pitch={prepareFrontCover || prepareBackCover ? 0 : previewAngles.pitch}
              yaw={
                prepareFrontCover
                  ? 0
                  : (atBackCover || prepareBackCover ? 180 : 0) + (prepareBackCover ? 0 : previewAngles.yaw)
              }
              roll={prepareFrontCover || prepareBackCover ? 0 : previewAngles.roll}
              dragging={isDraggingView || reducedMotion || prepareFrontCover || prepareBackCover}
              captureBackCover={!prepareFrontCover && (prepareBackCover || atBackCover)}
              captureFrontCover={prepareFrontCover || view === 'front'}
              snapshotRequest={snapshotRequest}
              textureKey={[
                coverImage,
                backCoverImage,
                bookTitle,
                bookAuthor,
                resolvedCoverColor,
                resolvedBackCoverColor,
                spineColor,
                spineBackground,
                spineTextColor,
                spineAccentColor,
                coverStyle,
                backCoverStyle,
                coverLayout,
                backCoverLayout,
                spineStyle,
                JSON.stringify(resolvedBinding),
                paperColor,
                jacketAttached,
                jacketColor,
                jacketTextColor,
                flapWidth,
                jacketTextureRevision,
              ].join('|')}
              jacketTextureRevision={jacketTextureRevision}
              turningToFront={isTurningBook}
              frontYaw={360 - bookRotation}
              cameraDistance={cameraDistance}
              flatSpine={flatSpine}
              pivot={pivot}
              onTurnComplete={finishTurnover}
              onPending={() => {
                if (!jacketUpdating && !jacketToggleRef.current) setMeshReady(false)
                setFrontCoverSnapshot(null)
                setBackCoverSnapshot(null)
              }}
              onReady={(snapshot) => {
                if (prepareFrontCover || view === 'front') setFrontCoverSnapshot(snapshot ?? null)
                else if (prepareBackCover || atBackCover) setBackCoverSnapshot(snapshot ?? null)
                setMeshReady(true)
                setMeshFailed(false)
                if (!jacketLayoutPendingRef.current) setJacketUpdating(false)
                jacketToggleRef.current = false
                preparedMeshRef.current = true
              }}
              onFailure={() => {
                setMeshReady(false)
                setMeshFailed(true)
                jacketLayoutPendingRef.current = false
                setJacketUpdating(false)
                jacketToggleRef.current = false
              }}
            />
          )}
          {isClosedCover &&
            !isClosing &&
            !isTurning &&
            !isTurningBook &&
            (meshReady || meshFailed || jacketUpdating) && (
              <button
                ref={coverTriggerRef}
                data-book-cover-trigger
                className={cn(
                  styles.closedCoverTrigger,
                  enable3DViewControls && styles.rotatableCover,
                  touchRotatesFreely && styles.freeTouchRotation
                )}
                aria-label={
                  atBackCover
                    ? enable3DViewControls
                      ? `拖动旋转封底或点击返回《${bookTitle}》末页`
                      : `返回《${bookTitle}》末页`
                    : enable3DViewControls
                      ? `拖动旋转封面或点击打开《${bookTitle}》`
                      : `打开《${bookTitle}》`
                }
                onClick={(event) => {
                  if (event.detail > 0 && suppressCoverClickRef.current) {
                    suppressCoverClickRef.current = false
                    event.preventDefault()
                    return
                  }
                  suppressCoverClickRef.current = false
                  if (!atBackCover && onOpenRequest) onOpenRequest()
                  else if (atBackCover || controlledOpen !== false) {
                    containerRef.current?.focus({ preventScroll: true })
                    if (atBackCover) previousPage()
                    else openBook()
                  }
                }}
                onPointerDown={handleCoverPointerDown}
                onPointerMove={handleCoverPointerMove}
                onPointerUp={handleCoverPointerUp}
                onPointerCancel={handleCoverPointerCancel}
              />
            )}
          {isTurningBook && !meshReady && (
            <BookTurnover3D
              front={visibleFrontArtwork}
              back={visibleBackArtwork}
              spine={visibleSpineArtwork}
              title={bookTitle}
              spineTitle={resolvedSpineTitle}
              spineSubtitle={spineSubtitle}
              spineAuthor={spineAuthor}
              spineStyle={spineStyle}
              spineBackground={spineBackground}
              coverStyle={coverStyle}
              tilt={previewAngles.pitch}
              rotation={-previewAngles.yaw}
              endRotation={-previewAngles.yaw + normalizeAngle(180 - bookRotation + previewAngles.yaw)}
              onComplete={finishTurnover}
            />
          )}
        </div>
      )}
      {showClosedControls && (
        <nav className={styles.angleControls} aria-label="书本 3D 视角">
          {enable3DViewControls &&
            showViewControls &&
            anglePresets.map((preset) => {
              const yawDifference = normalizeAngle(previewAngles.yaw - preset.yaw)
              const isSelected =
                Math.abs(yawDifference) < 2 &&
                Math.abs(normalizeAngle(previewAngles.pitch - preset.pitch)) < 2 &&
                Math.abs(normalizeAngle(previewAngles.roll)) < 2
              return (
                <button
                  key={preset.label}
                  type="button"
                  className={cn(styles.angleControl, isSelected && styles.angleControlActive)}
                  aria-pressed={isSelected}
                  onClick={(event) => {
                    /* On the back cover "封面" is a destination, not a camera
                         preset: turn the whole book over instead of orbiting. */
                    if (atBackCover && preset.label === '封面') {
                      turnToFrontCover(event.currentTarget)
                      return
                    }
                    setPreviewAngles({ pitch: preset.pitch, yaw: preset.yaw, roll: 0 })
                  }}
                >
                  {preset.label}
                </button>
              )
            })}
          {enable3DViewControls && showViewControls && (
            <button
              type="button"
              className={cn(
                styles.angleControl,
                styles.touchRotateControl,
                touchRotatesFreely && styles.angleControlActive
              )}
              aria-pressed={touchRotatesFreely}
              onClick={() => setFreeTouchRotation(!touchRotatesFreely)}
            >
              自由旋转
            </button>
          )}
          <button
            type="button"
            className={styles.angleControl}
            aria-pressed={soundEnabled}
            title={soundEnabled ? '关闭音效' : '开启音效'}
            onClick={toggleSound}
          >
            {soundEnabled ? <Volume2 size={16} /> : <VolumeX size={16} />}
          </button>
          {jacketSwitch && (
            <div className={styles.jacketTools}>
              {jacketSwitch}
              {showJacketRulers && dustJacket && (
                <BookJacketRulers
                  disabled={!meshReady && !meshFailed && !keepRulerPreview}
                  height={jacketAttached ? jacketLayout.height / jacketLayout.fullHeight : 0}
                  position={jacketAttached ? resolveBookJacketPosition(dustJacket.position) : 0}
                  onHeightChange={(height) => updateJacketFromRuler({ height: `${Math.round(height * 1000) / 10}%` })}
                  onPositionChange={(position) => updateJacketFromRuler({ position })}
                />
              )}
            </div>
          )}
          {atBackCover && (
            <button
              type="button"
              className={styles.angleControl}
              title="合上书籍"
              aria-label="合上书籍"
              disabled={isTurningBook}
              onClick={closeBook}
            >
              <X size={16} />
            </button>
          )}
        </nav>
      )}
      {hasContent && view === 'front' && !isTurning && !isTurningBook && (meshReady || meshFailed) && (
        <div className={styles.hint}>
          <BookOpen size={15} aria-hidden="true" />
          {enable3DViewControls
            ? touchRotatesFreely
              ? '拖动封面自由旋转，点击封面打开'
              : '横拖封面旋转视角，点击封面打开'
            : '点击封面打开阅读'}
        </div>
      )}
      {!hideNavigationOnBackCover && (
        <AnimatePresence>
          {(hasContent || (settingsOpen && rawFaces.length > 0)) && showNavigation && isOpen && (
            <motion.div
              initial={{ opacity: 0, y: 12, x: '-50%' }}
              animate={{ opacity: 1, y: 0, x: '-50%' }}
              exit={{ opacity: 0, y: 12, x: '-50%' }}
              transition={{ duration: reducedMotion ? 0 : 0.25 }}
              className={styles.navigation}
              role="group"
              aria-label="书籍阅读控制"
            >
              {!toolbarHidden && (
                <>
                  <button
                    data-book-turn-control
                    onClick={previousPage}
                    disabled={
                      isTurning || isTurningBook || (currentEnginePage <= firstOpenPage && !atEnd && !atBackCover)
                    }
                    className={styles.navButton}
                    title="上一页"
                  >
                    <ChevronLeft size={20} />
                  </button>
                  <div className={styles.navInfo}>
                    <span className={styles.navPage} aria-live="polite" aria-atomic="true">
                      {visibleLabels.map((label, index) => (
                        <React.Fragment key={index}>
                          {index > 0 && ' · '}
                          {label}
                        </React.Fragment>
                      ))}
                    </span>
                    <div
                      className={styles.readingProgress}
                      role="progressbar"
                      aria-label="阅读进度"
                      aria-valuemin={0}
                      aria-valuemax={100}
                      aria-valuenow={readingProgress}
                    >
                      <span style={{ width: `${readingProgress}%` }} />
                    </div>
                  </div>
                  {atBackCover ? (
                    <button
                      onClick={(event) => turnToFrontCover(event.currentTarget)}
                      disabled={isTurning || isTurningBook || (!meshReady && !meshFailed)}
                      className={styles.returnCoverButton}
                    >
                      <Rotate3D size={17} />
                      翻到封面
                    </button>
                  ) : (
                    <button
                      data-book-turn-control
                      onClick={nextPage}
                      disabled={isTurning || isTurningBook || (atEnd && jacketUpdating)}
                      className={styles.navButton}
                      title={atEnd ? '翻到封底' : '下一页'}
                    >
                      <ChevronRight size={20} />
                    </button>
                  )}
                  <div className={styles.navDivider} />
                  <button
                    type="button"
                    onClick={() =>
                      changePageTurn(pageTurn === 'rotate' ? 'fold' : pageTurn === 'fold' ? 'slide' : 'rotate')
                    }
                    className={styles.navButton}
                    aria-pressed={pageTurn === 'rotate'}
                    title={
                      pageTurn === 'rotate'
                        ? '切换为柔性折页'
                        : pageTurn === 'fold'
                          ? '切换为整页平移'
                          : '切换为整页翻转'
                    }
                  >
                    {pageTurn === 'rotate' ? '整页' : pageTurn === 'fold' ? '柔性' : '平移'}
                  </button>
                  {showOpenTiltControl && (
                    <label className={styles.openTiltControl} title="阅读倾角">
                      <span aria-hidden="true">{openTiltValue}°</span>
                      <input
                        className={rulerStyles.slider}
                        type="range"
                        min={minOpenTilt}
                        max={maxOpenTilt}
                        step={
                          Number.isInteger(minOpenTilt) &&
                          Number.isInteger(maxOpenTilt) &&
                          Number.isInteger(openTiltValue)
                            ? 1
                            : 'any'
                        }
                        value={openTiltValue}
                        aria-label="调整阅读倾角"
                        aria-valuetext={`${openTiltValue}°`}
                        onChange={(event) => applyOpenTilt(event.currentTarget.valueAsNumber)}
                        onKeyDown={(event) => {
                          const direction =
                            event.key === 'ArrowRight' || event.key === 'ArrowUp'
                              ? 1
                              : event.key === 'ArrowLeft' || event.key === 'ArrowDown'
                                ? -1
                                : 0
                          if (!direction) return
                          event.preventDefault()
                          applyOpenTilt(openTiltValue + direction)
                        }}
                      />
                    </label>
                  )}
                  <button
                    type="button"
                    onClick={toggleSound}
                    className={styles.navButton}
                    aria-pressed={soundEnabled}
                    title={soundEnabled ? '关闭音效' : '开启音效'}
                  >
                    {soundEnabled ? <Volume2 size={18} /> : <VolumeX size={18} />}
                  </button>
                  {hasContent && dustJacket && (
                    <button
                      type="button"
                      role="switch"
                      aria-checked={jacketAttached}
                      className={styles.jacketControl}
                      title={jacketAttached ? '取下护封' : '装上护封'}
                      onClick={toggleJacket}
                    >
                      护封
                      <span className={styles.jacketSwitchTrack} aria-hidden="true" />
                    </button>
                  )}
                </>
              )}
              {settingsAvailable && (
                <button
                  type="button"
                  ref={settingsTrigger}
                  className={styles.navButton}
                  onClick={toggleReadingSettings}
                  title={toolbarHidden && !settingsOpen ? '显示阅读工具栏' : '阅读设置'}
                  aria-expanded={toolbarHidden && !settingsOpen ? undefined : settingsOpen}
                  aria-haspopup={toolbarHidden && !settingsOpen ? undefined : 'dialog'}
                  aria-controls={settingsOpen ? settingsId : undefined}
                >
                  {toolbarHidden && !settingsOpen ? <PanelBottomOpen size={18} /> : <SlidersHorizontal size={18} />}
                </button>
              )}
              {settingsOpen && settingsAvailable && (
                <BookReadingSettingsPanel
                  id={settingsId}
                  triggerRef={settingsTrigger}
                  values={{
                    font: activeReadingSettings.font ?? readingSample.font ?? (fontFamily ? undefined : 'song'),
                    fontSize: bodyFontSize ?? readingSample.fontSize ?? 14,
                    lineHeight: bodyLineHeight ?? readingSample.lineHeight ?? 1.9,
                    paragraphSpacing: bodyParagraphSpacing ?? readingSample.paragraphSpacing ?? 0,
                    padding:
                      activeReadingSettings.padding ?? readingSample.padding ?? Math.round(verticalPagePadding / 2),
                    align: bodyAlign ?? readingSample.align ?? 'left',
                    curvature: resolvedPaperCurvature,
                    gutterDepth: resolvedGutterDepth,
                    hideToolbar: toolbarHidden,
                  }}
                  onChange={applyReadingSettings}
                  onClose={closeSettings}
                  textEnabled={!isImageMode && !isPdfMode}
                  paddingEnabled={!isImageMode || mediaLayout !== 'full'}
                  extra={readingSettingsExtra}
                />
              )}
              {!toolbarHidden && (
                <button onClick={closeBook} disabled={isTurningBook} className={styles.closeNavButton} title="合上书籍">
                  <X size={18} />
                </button>
              )}
            </motion.div>
          )}
        </AnimatePresence>
      )}

      {hasContent && isOpen && !showNavigation && !hideNavigationOnBackCover && (
        <button className={styles.closeButton} title="合上书籍" onClick={closeBook} disabled={isTurningBook}>
          <X size={18} />
        </button>
      )}
    </div>
  )
}
