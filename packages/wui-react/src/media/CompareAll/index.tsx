import { useEffect, useRef, useState, type PointerEvent } from 'react'
import styles from './index.module.less'
export interface CompareProps {
  firstImage?: string
  secondImage?: string
  firstImageAlt?: string
  secondImageAlt?: string
  label?: string
  className?: string
  firstImageClassName?: string
  secondImageClassname?: string
  initialSliderPercentage?: number
  slideMode?: 'hover' | 'drag'
  showHandlebar?: boolean
  autoplay?: boolean
  autoplayDuration?: number
  onChange?: (percentage: number) => void
}
const clamp = (n: number) => Math.max(0, Math.min(100, Number.isFinite(n) ? n : 50))
const isRangeTarget = (target: EventTarget | null) =>
  target instanceof Element && Boolean(target.closest('input[type="range"]'))
export default function CompareAll({
  firstImage,
  secondImage,
  firstImageAlt = '',
  secondImageAlt = '',
  label = 'Image comparison',
  className,
  firstImageClassName,
  secondImageClassname,
  initialSliderPercentage = 50,
  slideMode = 'hover',
  showHandlebar = true,
  autoplay = false,
  autoplayDuration = 5000,
  onChange,
}: CompareProps) {
  const [value, setValue] = useState(clamp(initialSliderPercentage)),
    [interacting, setInteracting] = useState(false)
  const dragging = useRef(false)
  const valueRef = useRef(value)
  valueRef.current = value
  useEffect(() => {
    const next = clamp(initialSliderPercentage)
    valueRef.current = next
    setValue(next)
  }, [initialSliderPercentage])
  useEffect(() => {
    if (!autoplay || interacting || autoplayDuration <= 0) return
    let frame = 0
    const start = performance.now()
    const animate = (now: number) => {
      const progress = ((now - start) % (autoplayDuration * 2)) / autoplayDuration
      const next = (progress <= 1 ? progress : 2 - progress) * 100
      valueRef.current = next
      setValue(next)
      frame = requestAnimationFrame(animate)
    }
    frame = requestAnimationFrame(animate)
    return () => cancelAnimationFrame(frame)
  }, [autoplay, autoplayDuration, interacting])
  const change = (next: number) => {
    const clamped = clamp(next)
    if (clamped === valueRef.current) return
    valueRef.current = clamped
    setValue(clamped)
    onChange?.(clamped)
  }
  const updateFromPointer = (e: PointerEvent<HTMLDivElement>) => {
    const r = e.currentTarget.getBoundingClientRect()
    if (r.width) change(((e.clientX - r.left) / r.width) * 100)
  }
  const stopRangePointer = (e: PointerEvent<HTMLInputElement>) => {
    e.stopPropagation()
  }
  return (
    <div
      className={`${styles.compare} ${className || ''}`}
      onPointerEnter={() => setInteracting(true)}
      onPointerLeave={() => {
        setInteracting(false)
        dragging.current = false
      }}
      onPointerDown={(e) => {
        if (isRangeTarget(e.target)) return
        dragging.current = true
        e.currentTarget.setPointerCapture?.(e.pointerId)
      }}
      onPointerUp={() => {
        dragging.current = false
      }}
      onPointerCancel={() => {
        dragging.current = false
      }}
      onPointerMove={(e) => {
        if (isRangeTarget(e.target)) return
        if (slideMode === 'hover' || dragging.current) updateFromPointer(e)
      }}
    >
      {secondImage && <img src={secondImage} alt={secondImageAlt} className={secondImageClassname} draggable={false} />}
      {firstImage && (
        <img
          src={firstImage}
          alt={firstImageAlt}
          className={firstImageClassName}
          draggable={false}
          style={{ clipPath: `inset(0 ${100 - value}% 0 0)` }}
        />
      )}
      {showHandlebar && <span className={styles.handle} style={{ left: `${value}%` }} aria-hidden="true" />}
      <input
        className={styles.range}
        type="range"
        min={0}
        max={100}
        step="any"
        value={value}
        aria-label={label}
        onFocus={() => setInteracting(true)}
        onBlur={() => setInteracting(false)}
        onPointerDown={stopRangePointer}
        onPointerMove={stopRangePointer}
        onPointerUp={stopRangePointer}
        onChange={(e) => change(Number(e.target.value))}
      />
    </div>
  )
}
