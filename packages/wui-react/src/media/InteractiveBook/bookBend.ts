import type { BookCurlShadow } from './bookCurlGeometry'

// Distances are measured outwards from the sewing. The same cross-section
// drives the ink, moving leaf, cut paper and pointer hit testing.
export function paperProfile(x: number) {
  const t = Math.max(0, Math.min(1, x))
  // A horizontal tangent at the sewing keeps the two shoulders rounded.
  const radius = 0.018
  const run = Math.hypot(t, radius) - radius
  return (1 - Math.exp(-18 * run)) * (0.72 + 0.33 * Math.exp(-(((t - 0.16) / 0.28) ** 2)))
}

export function bookRise(depth: number, tilt: number) {
  return (depth + 3) * Math.sin((tilt * Math.PI) / 180) * 1.6
}

export function stackRise(progress: number, maximum: number) {
  return maximum * (0.18 + 0.82 * progress)
}

// The reflected trim crosses the sewing at twice the crease angle.
// Only form the valley when the hanging edge actually reaches the stack.
export function foldContact(
  crease: BookCurlShadow,
  distance: number,
  width: number,
  height: number,
  receivingRise: number,
  leafRise: number
) {
  if (crease.end.y < height - 0.01 || !receivingRise || !leafRise) return 0
  const angle = 2 * Math.abs(crease.angle - Math.PI / 2)
  if (angle >= Math.PI / 2) return 0
  const clearance = distance * Math.tan(angle)
  const separation = Math.max(distance / (width * 0.16), clearance / (receivingRise * 0.45))
  const t = Math.max(0, 1 - separation)
  return t * t * (3 - 2 * t) * Math.min(1, receivingRise / leafRise)
}

// R and G encode normalized page coordinates. The moving crease only
// changes the projection matrix; no new image is decoded during a turn.
export const pageCoordinates = `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512" preserveAspectRatio="none">
  <defs>
    <linearGradient id="x"><stop stop-color="#000"/><stop offset="1" stop-color="#f00"/></linearGradient>
    <linearGradient id="y" x2="0" y2="1"><stop stop-color="#000"/><stop offset="1" stop-color="#0f0"/></linearGradient>
  </defs>
  <rect width="100%" height="100%" fill="url(#x)"/>
  <rect width="100%" height="100%" fill="url(#y)" style="mix-blend-mode:screen"/>
</svg>`)}`

// The inverse of a projected round edge starts as sqrt(distance).
// Taper it to the undeformed page with zero residual displacement and slope.
export const rollProfile = Array.from({ length: 129 }, (_, i) => {
  const s = i / 128
  return (Math.sqrt(s / 0.2) * ((1 - s) / 0.8) ** 2).toFixed(5)
}).join(' ')

// A quarter ellipse in projection, minus the chord already produced by
// reflection. The tangent flattens towards the loose edge without an inflection.
const arcPeak = Math.SQRT2 - 1
export const archProfile = Array.from({ length: 129 }, (_, i) => {
  const t = i / 128
  return ((Math.sqrt(t * (2 - t)) - t) / arcPeak).toFixed(5)
}).join(' ')

// Normalize by the width of the folded portion on each scanline. As
// the corner narrows to a point, bound the reciprocal to avoid a pinch.
export const inverseWidth = Array.from({ length: 129 }, (_, i) => (32 / Math.max(32, i)).toFixed(5)).join(' ')

export function foldRoll(
  crease: BookCurlShadow,
  width: number,
  height: number,
  back: boolean,
  progress: number,
  headroom = 0,
  footroom = 0
) {
  const { center, angle } = crease
  const sign = back ? -1 : 1
  const nx = sign * Math.sin(angle)
  const ny = -sign * Math.cos(angle)
  const free = back ? center.x : width - center.x
  const envelope = Math.sqrt(Math.max(0, Math.sin(Math.PI * progress)))
  // Both channels measure perpendicular distance from exactly the same
  // crease. Red only rounds the nearby ink. Green lifts the entire sheet.
  const span = Math.max(1, free * Math.abs(nx))
  const radius = Math.min(42, width * 0.12, span)
  const filterHeight = height + headroom + footroom
  const offset = -(center.x * nx + (center.y + headroom) * ny)
  const outer = offset + (back ? 0 : width * nx)
  const extent = Math.max(1, outer, outer + filterHeight * ny)
  const project = (length: number) => `${(width * nx) / length} ${(filterHeight * ny) / length} 0 0 ${offset / length}`
  const rowWidth = `0 ${(filterHeight * ny) / extent} 0 0 ${outer / extent}`
  const compression = radius * 0.05 * envelope
  // Reflection moves the loose corner vertically by 2 * ny * distance.
  // Apply a fraction of that travel as lift, never pushing the trim past
  // the corner. The filter multiplies this peak by each row's own width.
  const travel = 2 * ny * extent
  const arch = Math.sign(travel) * Math.min(Math.abs(travel) * arcPeak * 0.86, width * 0.06) * envelope
  const scale = 2 * Math.max(compression, Math.abs(arch))
  const unit = scale || 1
  return {
    projection: `${project(radius)} ${project(extent)} ${rowWidth} 0 0 0 0 1`,
    displacement: `${(compression * nx) / unit} 0 0 0 .5  0 ${arch / unit} 0 0 .5  0 0 0 0 0  0 0 0 0 1`,
    scale,
    // Position the sheen on the paper itself, so it follows the lifted
    // trims instead of being cut off at the edges of the stage.
    lightAngle: Math.atan2(nx, -ny),
    lightStart:
      (back ? width - center.x : center.x) * Math.abs(nx) + (ny < 0 ? height - center.y : center.y) * Math.abs(ny),
    span,
    envelope,
  }
}

// One map per orientation, in the leaf's own coordinates. The green
// channel lifts the paper vertically, with neutral red for zero X shift.
export function bendMap(side: 'left' | 'right' | 'fold') {
  // The moving sheet can straddle the sewing. Keep the entire profile
  // available on both sides of the fold as it comes to rest.
  const steps = side === 'fold' ? 128 : 64
  const stops = Array.from({ length: steps + 1 }, (_, index) => {
    const x = index / steps
    const distance = side === 'fold' ? Math.abs(2 * x - 1) : side === 'left' ? 1 - x : x
    const green = Math.round(127.5 * (1 + paperProfile(distance)))
    return `<stop offset="${x}" stop-color="rgb(128,${green},0)"/>`
  })
  // A sheet is bent along its width. At a given x, move both trims and
  // the print between them by the same distance, preserving page height.
  const source = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1000 1000" preserveAspectRatio="none">
    <defs><linearGradient id="p">${stops.join('')}</linearGradient></defs>
    <rect width="100%" height="100%" fill="url(#p)"/>
  </svg>`
  return `data:image/svg+xml,${encodeURIComponent(source)}`
}
