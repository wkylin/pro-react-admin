import type { CSSProperties, ReactNode } from 'react'
import { ArrowRight, List, RefreshCcw } from 'lucide-react'
import { bookTitleParts } from './bookTitle'
import styles from './bookBinding.module.less'
import matterStyles from './bookMatter.module.less'

/** 固定装帧页的短篇内容与外观；长篇文字请使用卷首语或后记。undefined 沿用默认内容，null 隐藏对应内容。 */
export interface BookBindingPageOptions {
  label?: ReactNode
  title?: ReactNode
  content?: ReactNode
  footer?: ReactNode
  /** 藏书印、出版标识或衬页插图。 */
  image?: string
  imageAlt?: string
  pattern?: 'ornamental' | 'grid' | 'plain'
  backgroundColor?: string
  /** 装帧页背景（CSS background），覆盖全书默认纸张背景。 */
  background?: string
  /** 内封文字框背景，设置 transparent 可显示完整底图。 */
  plateBackground?: string
  color?: string
  accentColor?: string
}

export const bindingMatterLabels = {
  'front-inside-cover': '封面内页',
  endpaper: '前环衬',
  'back-endpaper': '后环衬',
  'back-inside-cover': '封底内页',
} as const

export type BookBindingPageKind = keyof typeof bindingMatterLabels

interface BookBindingPageProps {
  kind: BookBindingPageKind
  title: ReactNode
  author?: ReactNode
  subtitle?: ReactNode
  publisher?: ReactNode
  edition?: ReactNode
  date?: ReactNode
  options?: BookBindingPageOptions
  onContents?: () => void
  onRestart?: () => void
  jacketFlap?: ReactNode
}

const valueOrDefault = (value: ReactNode, fallback: ReactNode) => (value === undefined ? fallback : value)

function NoteLines({ labels }: { labels: string[] }) {
  return (
    <dl className={styles.noteLines}>
      {labels.map((label) => (
        <div key={label}>
          <dt>{label}</dt>
          <dd aria-hidden="true" />
        </div>
      ))}
    </dl>
  )
}

export function BookBindingPage({
  kind,
  title,
  author,
  subtitle,
  publisher,
  edition,
  date,
  options = {},
  onContents,
  onRestart,
  jacketFlap,
}: BookBindingPageProps) {
  const inside = kind === 'front-inside-cover' || kind === 'back-inside-cover'
  const rear = kind === 'back-endpaper' || kind === 'back-inside-cover'
  const heading = bookTitleParts(title, subtitle)
  const defaultLabel =
    kind === 'front-inside-cover'
      ? '藏书票'
      : kind === 'endpaper'
        ? '开卷'
        : kind === 'back-endpaper'
          ? '阅后留记'
          : publisher
            ? '出版者印记'
            : '卷末藏记'
  const defaultTitle =
    kind === 'back-endpaper' ? '读书札记' : kind === 'back-inside-cover' && publisher ? publisher : heading.title
  const defaultContent =
    kind === 'front-inside-cover' ? (
      <>
        {author && <p className={styles.author}>{author}</p>}
        <NoteLines labels={['藏书人', '收藏日期']} />
      </>
    ) : kind === 'endpaper' ? (
      <>
        {heading.subtitle && <p>{heading.subtitle}</p>}
        {author && <p className={styles.author}>{author}</p>}
      </>
    ) : kind === 'back-endpaper' ? (
      <NoteLines labels={['初读', '再读', '随记']} />
    ) : (
      <>
        {publisher && <p>{heading.title}</p>}
        {author && <p className={styles.author}>{author}</p>}
        {(edition || date) && (
          <div className={styles.edition}>
            {edition && <p>{edition}</p>}
            {date && <p>{date}</p>}
          </div>
        )}
      </>
    )
  const defaultFooter = kind === 'front-inside-cover' ? (publisher ?? 'EX LIBRIS') : rear ? heading.short : publisher
  const labelContent = valueOrDefault(options.label, defaultLabel)
  const titleContent = valueOrDefault(options.title, defaultTitle)
  const bodyContent = valueOrDefault(options.content, defaultContent)
  const footerContent = valueOrDefault(options.footer, defaultFooter)

  return (
    <section
      className={`${styles.binding} ${inside ? styles.inside : styles.flyleaf}`}
      data-book-matter={kind}
      data-book-matter-part="0"
      data-book-binding={kind}
      data-binding-pattern={options.pattern ?? 'ornamental'}
      aria-label={bindingMatterLabels[kind]}
      style={
        {
          ...(options.backgroundColor ? { '--binding-paper': options.backgroundColor } : {}),
          ...(options.background || options.backgroundColor
            ? { '--binding-background': options.background ?? options.backgroundColor }
            : {}),
          ...(options.plateBackground ? { '--binding-plate-background': options.plateBackground } : {}),
          ...(options.color ? { '--binding-ink': options.color } : {}),
          ...(options.accentColor ? { '--binding-accent': options.accentColor } : {}),
        } as CSSProperties
      }
    >
      <div className={styles.pattern} aria-hidden="true" />
      {jacketFlap}
      <div className={styles.plate}>
        {labelContent != null && <div className={styles.label}>{labelContent}</div>}
        {options.image ? (
          <img className={styles.imprint} src={options.image} alt={options.imageAlt ?? ''} draggable={false} />
        ) : inside ? (
          <svg
            className={styles.imprint}
            viewBox="0 0 64 48"
            fill="none"
            stroke="currentColor"
            strokeWidth="1"
            aria-hidden="true"
          >
            <path d="M32 12c-7-6-15-6-24-4v29c9-2 17-2 24 4 7-6 15-6 24-4V8c-9-2-17-2-24 4Zm0 0v29M4 14v27c10-1 19-1 28 4 9-5 18-5 28-4V14M14 15c5-1 9 0 13 2m-13 5c5-1 9 0 13 2m10-7c4-2 8-3 13-2m-13 9c4-2 8-3 13-2" />
          </svg>
        ) : (
          <span className={styles.pressMark} aria-hidden="true" />
        )}
        {titleContent != null && <h2 className={styles.title}>{titleContent}</h2>}
        {bodyContent != null && <div className={styles.content}>{bodyContent}</div>}
        {footerContent != null && <div className={styles.imprintFooter}>{footerContent}</div>}
      </div>
      {(onContents || onRestart) && (
        <div className={styles.actions}>
          {onRestart && (
            <button type="button" className={matterStyles.textButton} onClick={onRestart}>
              <RefreshCcw size={13} aria-hidden="true" />
              从头阅读
            </button>
          )}
          {onContents && (
            <button type="button" className={matterStyles.textButton} onClick={onContents}>
              {rear ? (
                <>
                  <List size={13} aria-hidden="true" />
                  返回目录
                </>
              ) : (
                <>
                  进入目录 <ArrowRight size={13} aria-hidden="true" />
                </>
              )}
            </button>
          )}
        </div>
      )}
    </section>
  )
}
