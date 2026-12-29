export interface BookRibbonOptions {
  /** Base cloth color, used when no multi-color gradient is supplied. */
  color?: string
  /** Cloth width in px (3–10). */
  width?: number
  /** Evenly spaced colors; angle follows CSS (0 up, 90 right, 180 down). */
  gradient?: { colors: readonly string[]; angle?: number }
}

export interface ResolvedBookRibbon {
  color: string
  width: number
  gradient?: { colors: readonly string[]; angle: number }
}

/** Physical dimensions shared by the case, text block and reading spread. */
export interface BookBindingOptions {
  spine?: 'round' | 'flat'
  /** Hard board thickness in px (1–5). */
  boardThickness?: number
  /** Board overhang beyond the trimmed paper in px (0–10). */
  overhang?: number
  /** Flexible joint beside the spine in px (3–16). */
  jointWidth?: number
  headband?: false | { color?: string; secondaryColor?: string }
  /** Enabled by default; false removes it from the reading pages and closed preview. */
  ribbon?: boolean | BookRibbonOptions
}

export interface ResolvedBookBinding {
  spine: 'round' | 'flat'
  boardThickness: number
  overhang: number
  jointWidth: number
  spineBow: number
  bindingCurve: number
  spineShoulder: number
  spineWall: number
  paperInset: number
  endpaperOverhang: number
  headband: false | { color: string; secondaryColor: string }
  ribbon: false | ResolvedBookRibbon
}

function finiteClamp(value: number | undefined, fallback: number, min: number, max: number) {
  return Math.min(max, Math.max(min, Number.isFinite(value) ? value! : fallback))
}

export function resolveBookBinding(
  options: BookBindingOptions | undefined,
  width: number,
  depth: number,
  accentColor: string,
  paperColor: string
): ResolvedBookBinding {
  const boardThickness = finiteClamp(options?.boardThickness, 2, 1, 5)
  const overhang = finiteClamp(options?.overhang, 4, 0, 10)
  const spine = options?.spine === 'flat' ? 'flat' : 'round'
  const spineBow = spine === 'flat' ? 0 : Math.min(10, Math.max(0, depth - 18) * 0.2)
  const ribbon = typeof options?.ribbon === 'object' ? options.ribbon : undefined
  const colors = ribbon?.gradient?.colors.map((color) => color.trim()).filter(Boolean) ?? []
  const angle = ribbon?.gradient?.angle ?? 180
  return {
    spine,
    boardThickness,
    overhang,
    jointWidth: finiteClamp(options?.jointWidth, 7, 3, Math.min(16, Math.max(3, width * 0.08))),
    spineBow,
    bindingCurve: spineBow * 0.8,
    spineShoulder: 2,
    spineWall: 1.5,
    paperInset: 1,
    endpaperOverhang: Math.max(0, overhang - boardThickness),
    headband:
      options?.headband === false
        ? false
        : {
            color: options?.headband?.color ?? accentColor,
            secondaryColor: options?.headband?.secondaryColor ?? paperColor,
          },
    ribbon:
      options?.ribbon === false
        ? false
        : {
            color: ribbon?.color?.trim() || '#92483f',
            width: finiteClamp(ribbon?.width, 5, 3, 10),
            ...(colors.length >= 2 && {
              gradient: { colors, angle: Number.isFinite(angle) ? ((angle % 360) + 360) % 360 : 180 },
            }),
          },
  }
}

/** All indices refer to flip-engine faces, including hard pastedowns. */
export function createBookLayout({
  frontInsideCover,
  rearBindingCount,
  frontCount,
  closingCount,
  contentsCount,
  alignBody = true,
  alignRear = true,
  faceCount,
  single,
}: {
  frontInsideCover: boolean
  rearBindingCount: number
  frontCount: number
  closingCount: number
  contentsCount: number
  alignBody?: boolean
  alignRear?: boolean
  faceCount: number
  single: boolean
}) {
  const innerCoverCount = frontInsideCover ? 1 : 0
  const firstFrontMatterPage = 1 + innerCoverCount
  const firstContentsPage = firstFrontMatterPage + frontCount
  const contentsBlankCount = alignBody && contentsCount > 0 ? (firstContentsPage + contentsCount + 1) % 2 : 0
  const firstFacePage = firstContentsPage + contentsCount + contentsBlankCount
  const bodyEndPage = firstFacePage + faceCount
  // Double spreads have an even number of inside faces, leaving the back cover alone.
  // A complete rear binding also keeps its original facing-page alignment in single mode.
  const pagesBeforeBackCover = bodyEndPage + closingCount + rearBindingCount
  const endBlankPageCount = !single || (alignRear && rearBindingCount === 2) ? (pagesBeforeBackCover - 1) % 2 : 0
  const afterwordPage = bodyEndPage + endBlankPageCount
  const firstRearBindingPage = afterwordPage + closingCount
  const backCoverPage = firstRearBindingPage + rearBindingCount
  return {
    innerCoverCount,
    firstFrontMatterPage,
    firstContentsPage,
    contentsBlankCount,
    firstFacePage,
    firstOpenPage: 1,
    bodyEndPage,
    endBlankPageCount,
    afterwordPage,
    firstRearBindingPage,
    lastOpenPage: backCoverPage - (single ? 1 : 2),
    backCoverPage,
  }
}
