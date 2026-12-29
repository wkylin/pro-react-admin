import type { CSSProperties } from 'react'
import { paperProfile } from './bookBend'
import styles from './index.module.less'

// Coordinates run from the binding to the fore-edge. Each gathering fans
// out of the same crease, with a rounded shoulder near the sewing.
function sectionLine(t: number) {
  return Array.from({ length: 65 }, (_, index) => {
    const x = index / 64
    const y = 100 * (1 - (1 - t) * paperProfile(x))
    return `${index ? 'L' : 'M'}${1000 * x} ${y.toFixed(2)}`
  }).join(' ')
}

const outline = `${sectionLine(0)} L1000 100 L0 100 Z`
const layers = [0.04, 0.1, 0.15, 0.22, 0.26, 0.32, 0.39, 0.44, 0.5, 0.58, 0.64, 0.7, 0.74, 0.8, 0.86, 0.93, 0.98]
const strokes = layers.map((_, i) => (i % 4 === 3 ? styles.openSignatureSeam : styles.openSignatureLine))
const signatures = layers.map((t, index) => <path key={t} d={sectionLine(t)} className={strokes[index]} />)

// These are the same gatherings seen around the outside corner. The
// turn at (t, y) continues each horizontal cut up the fore-edge.
const corner = layers.map((t, index) => {
  const x = t * 100
  const y = 100 * (1 - (1 - t) * paperProfile(1))
  const radius = Math.min(9, x)
  return <path key={t} d={`M0 ${y} H${x - radius} Q${x} ${y} ${x} ${y - radius} V0`} className={strokes[index]} />
})

function OpenPageBlock({ side }: { side: 'left' | 'right' }) {
  return (
    <div className={styles.openPageBlock} data-open-stack={side}>
      <span
        className={styles.openForeEdge}
        style={{ '--open-fore-rise': `calc(${paperProfile(1)} * var(--open-side-depth))` } as CSSProperties}
        data-open-fore-edge
      />
      <div className={styles.openTailEdge} data-open-tail-edge>
        <svg className={styles.openSignature} viewBox="0 0 1000 100" preserveAspectRatio="none">
          <path d={outline} className={styles.openSignaturePaper} />
          {signatures}
        </svg>
        <svg className={styles.openCorner} data-open-corner viewBox="0 0 100 100" preserveAspectRatio="none">
          {corner}
        </svg>
      </div>
    </div>
  )
}

export function OpenBookVolume({
  single,
  leftHard,
  rightHard,
}: {
  single: boolean
  leftHard: boolean
  rightHard: boolean
}) {
  return (
    <div className={styles.openPageBlocks} data-open-page-blocks aria-hidden="true">
      {!single && !leftHard && <OpenPageBlock side="left" />}
      {!rightHard && <OpenPageBlock side="right" />}
    </div>
  )
}
