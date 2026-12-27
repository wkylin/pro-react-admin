import { useId, type CSSProperties } from 'react'
import type { ResolvedBookRibbon } from './bookStructure'
import { createRibbonOutline, getRibbonGradientLine, RIBBON_HEAD, RIBBON_TAIL } from './ribbonGeometry'
import styles from './bookRibbon.module.less'

/** Used by the real leaf, exposed caps and the CSS closed-book fallback. */
export function BookRibbonArtwork({
  ribbon,
  height,
  endsOnly = false,
  overlap = 2,
}: {
  ribbon: ResolvedBookRibbon
  height: number
  endsOnly?: boolean
  overlap?: number
}) {
  const id = `ribbon-${useId().replaceAll(':', '')}`
  const { width, color, gradient } = ribbon
  const canvasWidth = width + 20
  const outline = createRibbonOutline(height, width)
    .map((command) => command.join(' '))
    .join(' ')
  return (
    <>
      <defs>
        {gradient && (
          <linearGradient
            id={`${id}-color`}
            gradientUnits="userSpaceOnUse"
            {...getRibbonGradientLine(height, width, gradient.angle)}
          >
            {gradient.colors.map((stopColor, index) => (
              <stop key={index} offset={index / (gradient.colors.length - 1)} stopColor={stopColor} />
            ))}
          </linearGradient>
        )}
        <linearGradient id={`${id}-satin`} gradientUnits="userSpaceOnUse" x1="0" x2={width + 13}>
          <stop stopColor="white" stopOpacity="0.38" />
          <stop offset="0.3" stopColor="white" stopOpacity="0.08" />
          <stop offset="0.65" stopOpacity="0.15" />
          <stop offset="1" stopColor="white" stopOpacity="0.24" />
        </linearGradient>
        <linearGradient
          id={`${id}-fold`}
          gradientUnits="userSpaceOnUse"
          x1="0"
          y1={height - 3}
          x2="0"
          y2={height + RIBBON_TAIL}
        >
          <stop stopOpacity="0" />
          <stop offset="0.22" stopOpacity="0.22" />
          <stop offset="0.5" stopColor="white" stopOpacity="0.28" />
          <stop offset="0.74" stopOpacity="0" />
          <stop offset="1" stopOpacity="0.12" />
        </linearGradient>
        <pattern id={`${id}-weave`} width="8" height="2" patternUnits="userSpaceOnUse">
          <path d="M0 .5H8" stroke="white" strokeOpacity="0.15" strokeWidth="0.45" />
          <path d="M0 1.5H8" strokeOpacity="0.1" stroke="black" strokeWidth="0.3" />
        </pattern>
        <clipPath id={`${id}-ends`}>
          <rect x="0" y={-RIBBON_HEAD} width={canvasWidth} height={RIBBON_HEAD + 2} />
          <rect x="0" y={height - overlap} width={canvasWidth} height={RIBBON_TAIL + overlap + 2} />
        </clipPath>
      </defs>
      <g clipPath={endsOnly ? `url(#${id}-ends)` : undefined}>
        <g className={styles.cloth}>
          <path
            d={outline}
            fill={gradient ? `url(#${id}-color)` : color}
            stroke="rgb(65 30 23 / 20%)"
            strokeWidth="0.45"
          />
          <path d={outline} fill={`url(#${id}-satin)`} />
          <path d={outline} fill={`url(#${id}-fold)`} />
          <path d={outline} fill={`url(#${id}-weave)`} />
        </g>
      </g>
    </>
  )
}

export function BookRibbon({
  part,
  overlap,
  height,
  ribbon,
}: {
  part: 'page' | 'strand'
  overlap?: number
  height: number
  ribbon: ResolvedBookRibbon
}) {
  const canvasWidth = ribbon.width + 20
  return (
    <span
      className={`${styles.ribbon} ${styles[part]}`}
      style={
        {
          width: canvasWidth,
          '--ribbon-head': `${RIBBON_HEAD}px`,
          '--ribbon-tail': `${RIBBON_TAIL}px`,
        } as CSSProperties
      }
      data-book-ribbon={part}
      data-book-binding-detail={part === 'strand' ? 'ribbon' : undefined}
      aria-hidden="true"
    >
      <svg
        viewBox={`0 ${-RIBBON_HEAD} ${canvasWidth} ${height + RIBBON_HEAD + RIBBON_TAIL}`}
        preserveAspectRatio="none"
      >
        <BookRibbonArtwork ribbon={ribbon} height={height} endsOnly={part === 'strand'} overlap={overlap} />
      </svg>
    </span>
  )
}
