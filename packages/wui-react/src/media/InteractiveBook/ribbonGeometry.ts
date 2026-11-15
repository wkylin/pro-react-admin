export const RIBBON_HEAD = 4
export const RIBBON_TAIL = 18

/** Shared SVG/texture coordinates keep the gradient continuous across the paper trim. */
export function getRibbonGradientLine(height: number, width: number, angle: number) {
  const radians = (angle * Math.PI) / 180
  const dx = Math.sin(radians)
  const dy = -Math.cos(radians)
  const canvasWidth = width + 20
  const canvasHeight = height + RIBBON_HEAD + RIBBON_TAIL
  const length = Math.abs(canvasWidth * dx) + Math.abs(canvasHeight * dy)
  const cx = canvasWidth / 2
  const cy = canvasHeight / 2 - RIBBON_HEAD
  return {
    x1: cx - (dx * length) / 2,
    y1: cy - (dy * length) / 2,
    x2: cx + (dx * length) / 2,
    y2: cy + (dy * length) / 2,
  }
}

export type RibbonCommand =
  readonly ['M' | 'L', number, number] | readonly ['C', number, number, number, number, number, number] | readonly ['Z']

/** One cloth outline in paper coordinates, shared by the leaf, exposed ends and closed book. */
export function createRibbonOutline(height: number, width: number): RibbonCommand[] {
  const half = width / 2
  const x = half + 2
  const curves: Array<readonly [number, number, number, number, number, number]> = [
    [x + 1, height * 0.07, x + 9, height * 0.16, x + 5, height * 0.34],
    [x + 1, height * 0.5, x - 1, height * 0.65, x + 3, height * 0.83],
    [x + 5, height * 0.93, x + 3, height - 2, x + 4, height + 4],
    [x + 5, height + 8, x + 5, height + RIBBON_TAIL - 5, x + 5, height + RIBBON_TAIL],
  ]
  const outline: RibbonCommand[] = [['M', x - half, -RIBBON_HEAD]]
  for (const [x1, y1, x2, y2, endX, endY] of curves)
    outline.push(['C', x1 - half, y1, x2 - half, y2, endX - half, endY])
  const tailX = curves[curves.length - 1][4]
  outline.push(['L', tailX, height + RIBBON_TAIL - 3.5], ['L', tailX + half, height + RIBBON_TAIL])
  for (let index = curves.length - 1; index >= 0; index--) {
    const [x1, y1, x2, y2] = curves[index]
    const endX = index ? curves[index - 1][4] : x
    const endY = index ? curves[index - 1][5] : -RIBBON_HEAD
    outline.push(['C', x2 + half, y2, x1 + half, y1, endX + half, endY])
  }
  outline.push(['Z'])
  return outline
}
