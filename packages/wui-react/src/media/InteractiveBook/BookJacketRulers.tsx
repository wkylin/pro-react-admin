import styles from './bookJacketRulers.module.less'

export function BookJacketRulers({
  height,
  position,
  disabled,
  onHeightChange,
  onPositionChange,
}: {
  height: number
  position: number
  disabled?: boolean
  onHeightChange: (height: number) => void
  onPositionChange: (position: number) => void
}) {
  const heightPercent = Math.min(100, Math.max(0, Math.round(height * 1000) / 10))
  const positionPercent = Math.round(position * 100)
  return (
    <div className={styles.rulers}>
      <label className={styles.row}>
        <span className={styles.label} aria-hidden="true">
          位
        </span>
        <input
          className={styles.slider}
          aria-label="护封位置"
          aria-valuetext={`从顶部到下方 ${positionPercent}%`}
          type="range"
          min="0"
          max="100"
          step="1"
          disabled={disabled}
          value={positionPercent}
          onChange={(event) => onPositionChange(Number(event.currentTarget.value) / 100)}
        />
      </label>
      <label className={styles.row}>
        <span className={styles.label} aria-hidden="true">
          高
        </span>
        <input
          className={styles.slider}
          aria-label="护封高度"
          aria-valuetext={`封板高度的 ${heightPercent}%`}
          type="range"
          min="0"
          max="100"
          step="0.1"
          disabled={disabled}
          value={heightPercent}
          onChange={(event) => onHeightChange(Number(event.currentTarget.value) / 100)}
        />
      </label>
    </div>
  )
}
