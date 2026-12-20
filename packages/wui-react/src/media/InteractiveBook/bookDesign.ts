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
  jointArtwork?: boolean
}

/** 书芯纸张与阅读排版；单页背景可通过 BookPage 覆盖。 */
export interface BookPaperDesign {
  color?: string
  background?: string
  textColor?: string
  mutedColor?: string
  ruleColor?: string
  fontFamily?: string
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
  frontMatter?: false | BookFrontMatterOptions
  backMatter?: false | BookBackMatterOptions
  bindingPages?: {
    defaults?: BookBindingPageDesignDefaults
    frontInsideCover?: BookBindingPageOptions
    frontEndpaper?: BookBindingPageOptions
    backEndpaper?: BookBindingPageOptions
    backInsideCover?: BookBindingPageOptions
  }
}

/** @internal Resolve the unified design into the renderer's internal values. */
export function resolveBookDesign(props: InteractiveBookProps): InteractiveBookRenderProps {
  const design = props.design
  const front = design?.frontCover
  const back = design?.backCover
  const spine = design?.spine
  const paper = design?.paper
  const pages = design?.bindingPages
  const pageOptions = (specific: BookBindingPageOptions | undefined) => {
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
    ...props,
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
