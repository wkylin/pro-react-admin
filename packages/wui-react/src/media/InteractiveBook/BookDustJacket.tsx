import type { CSSProperties, ReactNode } from 'react'
import styles from './bookJacket.module.less'

export interface BookJacketFlapOptions {
  label?: ReactNode
  title?: ReactNode
  content?: ReactNode
  footer?: ReactNode
  /** 当前勒口与折回边的背景，覆盖护封通用勒口背景。 */
  background?: string
}

export interface BookDustJacketOptions {
  /** 未设置时沿用硬封上的图文；null 显示纯色纸面。 */
  front?: ReactNode
  back?: ReactNode
  spine?: ReactNode
  color?: string
  textColor?: string
  /** 前后勒口及折回边的共用背景（CSS background）。 */
  flapBackground?: string
  /** 勒口占单页宽度的比例，默认 .34，范围 .24–.46。 */
  flapWidth?: number
  /** 护封高度：像素或占完整封板高度的百分比，默认铺满封板。 */
  height?: number | `${number}%`
  /** 垂直位置；数字 0–1 表示剩余可移动空间内从顶部到底部的位置，默认居中。 */
  position?: 'top' | 'center' | 'bottom' | number
  frontFlap?: BookJacketFlapOptions
  backFlap?: BookJacketFlapOptions
}

export function resolveBookJacketPosition(position: BookDustJacketOptions['position']) {
  return typeof position === 'number' && Number.isFinite(position)
    ? Math.min(1, Math.max(0, position))
    : position === 'top'
      ? 0
      : position === 'bottom'
        ? 1
        : 0.5
}

export function resolveBookJacketLayout(
  options: false | BookDustJacketOptions | undefined,
  pageHeight: number,
  overhang: number
) {
  const fullHeight = pageHeight + 2 * overhang
  const requestedHeight = options ? options.height : undefined
  const percentage =
    typeof requestedHeight === 'string' && requestedHeight.trim().endsWith('%')
      ? requestedHeight.trim().slice(0, -1).trim()
      : undefined
  const value = percentage
    ? (Number(percentage) / 100) * fullHeight
    : typeof requestedHeight === 'number'
      ? requestedHeight
      : fullHeight
  const height = Math.min(fullHeight, Math.max(1, Number.isFinite(value) ? value : fullHeight))
  const position = options ? options.position : undefined
  const fraction = resolveBookJacketPosition(position)
  return { height, top: (fullHeight - height) * fraction, fullHeight }
}

export function BookJacketSurface({
  children,
  color,
  textColor,
}: {
  children: ReactNode
  color: string
  textColor: string
}) {
  return (
    <div className={styles.surface} style={{ background: color, color: textColor }} data-book-jacket-face>
      {children}
    </div>
  )
}

export function BookJacketFlap({
  side,
  options = {},
  title,
  author,
  description,
  publisher,
  color,
  textColor,
  background,
}: {
  side: 'front' | 'back'
  options?: BookJacketFlapOptions
  title: ReactNode
  author?: ReactNode
  description?: ReactNode
  publisher?: ReactNode
  color: string
  textColor: string
  background?: string
}) {
  const defaults = {
    label: side === 'front' ? '关于本书' : '书与作者',
    title: side === 'front' ? title : (author ?? title),
    content: side === 'front' ? description : undefined,
    footer: publisher,
  }
  const content = {
    ...defaults,
    ...Object.fromEntries(Object.entries(options).filter(([, value]) => value !== undefined)),
  }
  return (
    <section
      className={styles.flap}
      data-book-jacket-flap={side}
      aria-label={side === 'front' ? '前勒口' : '后勒口'}
      style={
        {
          '--jacket-paper': color,
          '--jacket-ink': textColor,
          ...((options.background ?? background)
            ? { '--jacket-flap-background': options.background ?? background }
            : {}),
        } as CSSProperties
      }
    >
      <i className={styles.edgeReturn} data-book-jacket-wrap={side} aria-hidden="true" />
      {content.label != null && <div className={styles.label}>{content.label}</div>}
      {content.title != null && <h2 className={styles.title}>{content.title}</h2>}
      <div className={styles.copy}>{content.content}</div>
      {content.footer != null && <div className={styles.footer}>{content.footer}</div>}
    </section>
  )
}
