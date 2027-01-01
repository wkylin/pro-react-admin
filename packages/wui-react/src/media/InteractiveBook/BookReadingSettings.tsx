import { useCallback, useEffect, useRef, type ReactNode, type RefObject } from 'react'
import { X } from 'lucide-react'
import styles from './bookReadingSettings.module.less'

export interface BookReadingPreferences {
  font: 'song' | 'hei' | 'kai' | undefined
  fontSize: number
  lineHeight: number
  paragraphSpacing: number
  padding: number
  align: 'left' | 'justify'
  curvature: number
  gutterDepth: number
  hideToolbar: boolean
}

export type BookReadingSettings = Partial<BookReadingPreferences>

export interface BookReadingSettingsExtraContext {
  close: () => void
  textEnabled: boolean
  paddingEnabled: boolean
}

interface BookReadingSettingsProps {
  id: string
  values: BookReadingPreferences
  onChange: (patch: Partial<BookReadingPreferences>) => void
  onClose: (restoreFocus?: boolean) => void
  triggerRef: RefObject<HTMLButtonElement | null>
  textEnabled: boolean
  paddingEnabled?: boolean
  extra?: ReactNode | ((context: BookReadingSettingsExtraContext) => ReactNode)
}

const fonts = { song: '宋体', hei: '黑体', kai: '楷体' } as const
const alignments = { left: '左对齐', justify: '两端对齐' } as const
export const bookReadingFonts = {
  song: '"Songti SC", SimSun, "Noto Serif CJK SC", serif',
  hei: '"PingFang SC", "Microsoft YaHei", "Noto Sans CJK SC", sans-serif',
  kai: '"Kaiti SC", KaiTi, STKaiti, "Noto Serif CJK SC", serif',
} as const

function Choices<K extends string>({
  label,
  name,
  options,
  value,
  disabled,
  onChange,
}: {
  label: string
  name: string
  options: Record<K, string>
  value: K | undefined
  disabled: boolean
  onChange: (value: K) => void
}) {
  return (
    <fieldset className={styles.choices} disabled={disabled}>
      <legend>{label}</legend>
      <div className={styles.segments}>
        {(Object.keys(options) as K[]).map((key) => (
          <label key={key}>
            <input type="radio" name={name} value={key} checked={key === value} onChange={() => onChange(key)} />
            <span>{options[key]}</span>
          </label>
        ))}
      </div>
    </fieldset>
  )
}

function Slider({
  label,
  value,
  min,
  max,
  step = 1,
  unit = '',
  disabled,
  onChange,
}: {
  label: string
  value: number
  min: number
  max: number
  step?: number
  unit?: string
  disabled?: boolean
  onChange: (value: number) => void
}) {
  const display = `${Number(value.toFixed(2))}${unit}`
  return (
    <label className={styles.slider}>
      <span className={styles.sliderLabel}>
        {label}
        <span className={styles.value} aria-hidden="true">
          {display}
        </span>
      </span>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        aria-valuetext={display}
        disabled={disabled}
        onChange={(event) => onChange(event.currentTarget.valueAsNumber)}
      />
    </label>
  )
}

export function BookReadingSettingsPanel({
  id,
  values,
  onChange,
  onClose,
  triggerRef,
  textEnabled,
  paddingEnabled = true,
  extra,
}: BookReadingSettingsProps) {
  const panelRef = useRef<HTMLDivElement>(null)
  const closeRef = useRef<HTMLButtonElement>(null)
  const close = useCallback(() => onClose(true), [onClose])
  useEffect(() => {
    closeRef.current?.focus({ preventScroll: true })
  }, [])
  useEffect(() => {
    const contains = (node: EventTarget | null) =>
      node instanceof Node && (panelRef.current?.contains(node) || triggerRef.current?.contains(node))
    const dismissOutside = (event: PointerEvent | FocusEvent) => {
      if (event.target instanceof Element && event.target.closest('[data-book-reading-settings-trigger]')) return
      if (!contains(event.target)) onClose()
    }
    const dismissOnEscape = (event: KeyboardEvent) => {
      if (!event.defaultPrevented && event.key === 'Escape' && contains(event.target)) {
        event.preventDefault()
        event.stopPropagation()
        close()
      }
    }
    document.addEventListener('pointerdown', dismissOutside, true)
    document.addEventListener('focusin', dismissOutside)
    document.addEventListener('keydown', dismissOnEscape)
    return () => {
      document.removeEventListener('pointerdown', dismissOutside, true)
      document.removeEventListener('focusin', dismissOutside)
      document.removeEventListener('keydown', dismissOnEscape)
    }
  }, [close, onClose, triggerRef])

  return (
    <div
      ref={panelRef}
      id={id}
      className={styles.panel}
      role="dialog"
      tabIndex={-1}
      data-book-reading-settings
      aria-labelledby={`${id}-title`}
      onKeyDown={(event) => {
        if (event.key === 'Escape' && !event.defaultPrevented) {
          event.preventDefault()
          event.stopPropagation()
          close()
          return
        }
        // Let native radios and ranges handle their arrows without also turning the book.
        if (['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) event.stopPropagation()
      }}
    >
      <header className={styles.header}>
        <h3 id={`${id}-title`}>阅读设置</h3>
        <button ref={closeRef} type="button" aria-label="关闭阅读设置" onClick={close}>
          <X size={16} aria-hidden="true" />
        </button>
      </header>
      <div className={styles.group}>
        {!textEnabled && <p className={styles.hint}>图片和 PDF 页使用原版排版。</p>}
        <Choices
          label="正文字体"
          name={`${id}-font`}
          options={fonts}
          value={values.font}
          disabled={!textEnabled}
          onChange={(font) => onChange({ font })}
        />
        <Slider
          label="字号"
          value={values.fontSize}
          min={12}
          max={32}
          unit="px"
          disabled={!textEnabled}
          onChange={(fontSize) => onChange({ fontSize })}
        />
        <Slider
          label="行间距"
          value={values.lineHeight}
          min={1.2}
          max={2.4}
          step={0.05}
          disabled={!textEnabled}
          onChange={(lineHeight) => onChange({ lineHeight })}
        />
        <Slider
          label="段间距"
          value={values.paragraphSpacing}
          min={0}
          max={32}
          unit="px"
          disabled={!textEnabled}
          onChange={(paragraphSpacing) => onChange({ paragraphSpacing })}
        />
        <Slider
          label="纸张留白"
          value={values.padding}
          min={0}
          max={64}
          unit="px"
          disabled={!paddingEnabled}
          onChange={(padding) => onChange({ padding })}
        />
        <Choices
          label="排版"
          name={`${id}-align`}
          options={alignments}
          value={values.align}
          disabled={!textEnabled}
          onChange={(align) => onChange({ align })}
        />
      </div>
      <div className={styles.group}>
        <Slider
          label="纸张曲面"
          value={Math.round(values.curvature * 100)}
          min={0}
          max={100}
          unit="%"
          onChange={(percent) => onChange({ curvature: percent / 100 })}
        />
        <Slider
          label="中缝阴影"
          value={Math.round(values.gutterDepth * 100)}
          min={0}
          max={100}
          unit="%"
          onChange={(percent) => onChange({ gutterDepth: percent / 100 })}
        />
      </div>
      <label className={styles.hideToolbar}>
        隐藏阅读工具栏
        <input
          type="checkbox"
          role="switch"
          checked={values.hideToolbar}
          onChange={(event) => onChange({ hideToolbar: event.currentTarget.checked })}
        />
      </label>
      {extra != null && (
        <div className={styles.extra} data-book-reading-settings-extra>
          {typeof extra === 'function' ? extra({ close, textEnabled, paddingEnabled }) : extra}
        </div>
      )}
    </div>
  )
}
