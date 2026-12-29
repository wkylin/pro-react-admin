import type { CSSProperties, ReactNode } from 'react'
import type { InteractiveBookProps, InteractiveBookRenderProps } from './index'
import type { BookBindingPageOptions } from './BookBindingPage'
import type { BookCoverLayout, BookCoverStyle, BookSpineStyle } from './BookVolume'
import type { BookBindingOptions } from './bookStructure'
import type { BookDustJacketOptions } from './BookDustJacket'
import type { BookFrontMatterOptions, BookBackMatterOptions } from './BookMatter'

/** 封面或封底的外观与印刷内容。 */
export interface BookCoverDesign {
  image?: string
  imagePosition?: string
  label?: ReactNode
  title?: ReactNode
  subtitle?: ReactNode
  content?: ReactNode
  author?: ReactNode
  publisher?: ReactNode
  style?: BookCoverStyle
  layout?: BookCoverLayout
  color?: string
  fontFamily?: string
  titleColor?: string
  textColor?: string
  accentColor?: string
  textAlign?: 'left' | 'center' | 'right'
  titleStyle?: CSSProperties
  textured?: boolean
}

export interface BookSpineDesign {
  title?: ReactNode
  subtitle?: ReactNode
  author?: ReactNode
  color?: string
  background?: string
  textColor?: string
  accentColor?: string
  style?: BookSpineStyle
  /** 书槽纹样来源：false 关闭，true/'spine' 沿用书脊，'cover' 使用封面边缘纹样。 */
  jointArtwork?: boolean | 'spine' | 'cover'
}

/** 书芯纸张与阅读排版；单页背景可通过 BookPage 覆盖。 */
export interface BookPaperDesign {
  color?: string
  background?: string
  textColor?: string
  mutedColor?: string
  ruleColor?: string
  fontFamily?: string
  /** 可重排正文的字号，单位为 px。 */
  fontSize?: number
  /** 可重排正文的行高倍数。 */
  lineHeight?: number
  /** 正文段落之间的距离，单位为 px。 */
  paragraphSpacing?: number
  /** 正文段落左对齐或两端对齐。 */
  textAlign?: 'left' | 'justify'
  padding?: string | number
  sidePadding?: { outer?: string | number; gutter?: string | number }
  /** 图片和 PDF 页面保留页眉页脚与边距，或铺满书页。默认 inset。 */
  mediaLayout?: 'inset' | 'full'
  /** 媒体内容的缩放方式；默认 inset 为 contain，full 为 cover。 */
  mediaFit?: 'contain' | 'cover'
  /** 目录、卷末等页面可单独设置背景，数组按续页顺序选择。 */
  matterBackgrounds?: {
    contents?: string | readonly string[]
    contentsEnd?: string | readonly string[]
    afterword?: string | readonly string[]
    colophon?: string | readonly string[]
    textEnd?: string | readonly string[]
  }
  foreEdgeImage?: string
  thickness?: number
  /** 纸张弧面受光与中缝宽度的曲率强度（0–1，默认 0.55）；只影响光影，不改变页面几何。 */
  curvature?: number
  /** 中缝沟槽的阴影与高光强度（0–1，默认 0.7）；0 关闭中缝明暗。 */
  gutterDepth?: number
  /** 单页装订边的接触阴影强度（0–1）。默认沿用 gutterDepth，设为 0 可单独关闭。 */
  singlePageGutterDepth?: number
}

export type BookBindingPageDesignDefaults = Pick<
  BookBindingPageOptions,
  'pattern' | 'backgroundColor' | 'background' | 'plateBackground' | 'color' | 'accentColor'
>

/** 统一配置各装帧部位；部位配置覆盖共用的 defaults。 */
export interface BookDesignOptions {
  frontCover?: BookCoverDesign & { titleSize?: number | string }
  backCover?: BookCoverDesign
  spine?: BookSpineDesign
  paper?: BookPaperDesign
  binding?: BookBindingOptions
  jacket?: false | BookDustJacketOptions
  /** 是否添加阅读器生成的附页。设为 false 时直接打开书籍自身的内容。 */
  generatedPages?: boolean
  /** 是否生成目录页（无章节标题时显示书名页）。默认 true。 */
  contents?: boolean
  frontMatter?: false | BookFrontMatterOptions
  backMatter?: false | BookBackMatterOptions
  /** 书页内的导航按钮。各项默认显示，传 false 隐藏对应按钮。 */
  actions?: {
    /** 开始阅读。 */
    startReading?: boolean
    /** 进入目录、返回目录。 */
    contents?: boolean
    /** 从头阅读。 */
    restart?: boolean
  }
  /** 将任一装帧页设为 false 可从翻页序列移除该页。 */
  bindingPages?: {
    defaults?: BookBindingPageDesignDefaults
    frontInsideCover?: false | BookBindingPageOptions
    frontEndpaper?: false | BookBindingPageOptions
    backEndpaper?: false | BookBindingPageOptions
    backInsideCover?: false | BookBindingPageOptions
  }
}

/** @internal Resolve only the design-derived render values so callers can memoize on `design`. */
export function resolveBookDesignFields(design?: BookDesignOptions): Partial<InteractiveBookRenderProps> {
  const front = design?.frontCover
  const back = design?.backCover
  const spine = design?.spine
  const paper = design?.paper
  const pages = design?.bindingPages
  const pageOptions = (specific?: false | BookBindingPageOptions): false | BookBindingPageOptions | undefined => {
    if (specific === false) return false
    if (!pages?.defaults && !specific) return undefined
    const result = { ...pages?.defaults }
    if (specific?.backgroundColor !== undefined && specific.background === undefined) delete result.background
    return Object.assign(
      result,
      Object.fromEntries(Object.entries(specific ?? {}).filter(([, value]) => value !== undefined))
    )
  }
  const frontMatter =
    design?.frontMatter === false
      ? false
      : pages
        ? {
            ...design?.frontMatter,
            insideCover: pageOptions(pages.frontInsideCover),
            endpaper: pageOptions(pages.frontEndpaper),
          }
        : design?.frontMatter
  const backMatter =
    design?.backMatter === false
      ? false
      : pages
        ? {
            ...design?.backMatter,
            insideCover: pageOptions(pages.backInsideCover),
            endpaper: pageOptions(pages.backEndpaper),
          }
        : design?.backMatter
  return {
    coverImage: front?.image,
    coverImagePosition: front?.imagePosition,
    coverLabel: front?.label,
    coverTitle: front?.title,
    coverSubtitle: front?.subtitle,
    coverContent: front?.content,
    coverAuthor: front?.author,
    coverPublisher: front?.publisher,
    coverStyle: front?.style,
    coverLayout: front?.layout,
    coverColor: front?.color,
    coverFontFamily: front?.fontFamily,
    coverTitleSize: front?.titleSize,
    coverTitleColor: front?.titleColor,
    coverTextColor: front?.textColor,
    coverAccentColor: front?.accentColor,
    coverTextAlign: front?.textAlign,
    coverTitleStyle: front?.titleStyle,
    textured: front?.textured,
    backCoverImage: back?.image,
    backCoverImagePosition: back?.imagePosition,
    backCoverLabel: back?.label,
    backCoverTitle: back?.title,
    backCoverSubtitle: back?.subtitle,
    backCoverContent: back?.content,
    backCoverAuthor: back?.author,
    backCoverPublisher: back?.publisher,
    backCoverStyle: back?.style,
    backCoverLayout: back?.layout,
    backCoverColor: back?.color,
    backCoverFontFamily: back?.fontFamily,
    backCoverTitleColor: back?.titleColor,
    backCoverTextColor: back?.textColor,
    backCoverAccentColor: back?.accentColor,
    backCoverTextAlign: back?.textAlign,
    backCoverTitleStyle: back?.titleStyle,
    backCoverTextured: back?.textured,
    spineTitle: spine?.title,
    spineSubtitle: spine?.subtitle,
    spineAuthor: spine?.author,
    spineColor: spine?.color,
    spineBackground: spine?.background,
    spineTextColor: spine?.textColor,
    spineAccentColor: spine?.accentColor,
    spineStyle: spine?.style,
    spineJointArtwork: spine?.jointArtwork,
    foreEdgeImage: paper?.foreEdgeImage,
    thickness: paper?.thickness,
    paperCurvature: paper?.curvature,
    paperGutterDepth: paper?.gutterDepth,
    paperColor: paper?.color,
    pageBackground: paper?.background,
    textColor: paper?.textColor,
    mutedColor: paper?.mutedColor,
    ruleColor: paper?.ruleColor,
    fontFamily: paper?.fontFamily,
    pagePadding: paper?.padding,
    pageSidePadding: paper?.sidePadding,
    binding: design?.binding,
    dustJacket: design?.jacket,
    frontMatter,
    backMatter,
  }
}

/** @internal Resolve the unified design into the renderer's internal values. */
export function resolveBookDesign(props: InteractiveBookProps): InteractiveBookRenderProps {
  return { ...props, ...resolveBookDesignFields(props.design) } as InteractiveBookRenderProps
}
