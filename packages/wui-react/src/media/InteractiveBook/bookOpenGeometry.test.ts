import {
  archProfile,
  bookRise,
  foldContact,
  foldRoll,
  MAX_CURL_LIFT_RATIO,
  paperProfile,
  rollProfile,
  stackRise,
} from './bookBend'
import { calculateBookCurl } from './bookCurlGeometry'
import {
  clampOpenTilt,
  interpolateOpenPitch,
  projectStagePoint,
  resolveOpenStackDepth,
  resolveOpenTiltRange,
  unprojectStagePoint,
} from './bookOpenGeometry'

const STAGE = {
  stageRect: { left: 100, top: 50, width: 400, height: 300 },
  viewportRect: { left: 100, top: 50, width: 400, height: 300 },
  perspective: 1800,
  perspectiveOriginX: 0.5,
  perspectiveOriginY: 0.4,
  stageWidth: 400,
  stageHeight: 300,
}

test('resolves the default or custom open tilt range and clamps its values', () => {
  expect(resolveOpenTiltRange()).toEqual([0, 36])
  expect(resolveOpenTiltRange([-45, 90])).toEqual([-45, 90])
  expect(resolveOpenTiltRange([-720, 720])).toEqual([-720, 720])
  expect(resolveOpenTiltRange([90, -45])).toEqual([0, 36])
  expect(resolveOpenTiltRange([0, 0])).toEqual([0, 36])
  expect(resolveOpenTiltRange([Number.NaN, 90])).toEqual([0, 36])
  expect(clampOpenTilt(undefined)).toBe(0)
  expect(clampOpenTilt(16)).toBe(16)
  expect(clampOpenTilt(-360)).toBe(0)
  expect(clampOpenTilt(360)).toBe(36)
  expect(clampOpenTilt(-360, [-360, 360])).toBe(-360)
  expect(clampOpenTilt(360, [-360, 360])).toBe(360)
  expect(clampOpenTilt(-400, [-360, 360])).toBe(-360)
  expect(clampOpenTilt(400, [-360, 360])).toBe(360)
  expect(clampOpenTilt(-50, [-45, 90])).toBe(-45)
  expect(clampOpenTilt(100, [-45, 90])).toBe(90)
  expect(clampOpenTilt(undefined, [20, 90])).toBe(20)
  expect(clampOpenTilt(Number.NaN)).toBe(0)
  expect(resolveOpenStackDepth(6)).toBe(10)
  expect(resolveOpenStackDepth(28)).toBe(18)
  expect(resolveOpenStackDepth(64)).toBe(24)
})

test('interpolates preview pitch into open tilt by openness', () => {
  expect(interpolateOpenPitch(4, 16, 0)).toBe(4)
  expect(interpolateOpenPitch(0, 16, 1)).toBe(16)
  expect(interpolateOpenPitch(4, 16, 0.5)).toBe(10)
})

test('a rolling sheet keeps the crease fixed and mirrors its bend in both directions', () => {
  const profile = rollProfile.split(' ').map(Number)
  expect(profile[0]).toBe(0)
  expect(profile.at(-1)).toBe(0)
  expect(Math.max(...profile)).toBeCloseTo(1, 2)
  const rolls = (['forward', 'back'] as const).map((direction) => {
    const { shadow } = calculateBookCurl({
      pageWidth: 350,
      pageHeight: 500,
      pointer: { x: -210, y: 440 },
      corner: 'bottom',
      direction,
    })
    const headroom = 22
    const roll = foldRoll(shadow!, 350, 500, direction === 'back', 0.8, headroom)
    const [dx, dy, , , offset] = roll.projection.split(/\s+/).map(Number)
    for (const point of [shadow!.start, shadow!.end]) {
      expect((dx * point.x) / 350 + (dy * (point.y + headroom)) / (500 + headroom) + offset).toBeCloseTo(0)
    }
    expect(roll.scale).toBeGreaterThan(0)
    expect(foldRoll(shadow!, 350, 500, direction === 'back', 1).scale).toBeCloseTo(0)
    return roll.displacement.split(/\s+/).map(Number)
  })
  expect(rolls[0][0]).toBeCloseTo(-rolls[1][0])
  expect(rolls[0][6]).toBeCloseTo(rolls[1][6])
})

test('the lifted trim turns most at the crease and never dips below the chord', () => {
  const profile = archProfile.split(' ').map(Number)
  const slopes = profile.slice(1).map((point, index) => point - profile[index])
  for (let i = 1; i < slopes.length; i++) expect(slopes[i]).toBeLessThanOrEqual(slopes[i - 1] + 0.00002)
  for (const corner of ['top', 'bottom'] as const) {
    const { shadow } = calculateBookCurl({
      pageWidth: 350,
      pageHeight: 500,
      pointer: { x: -35, y: corner === 'bottom' ? 440 : 60 },
      corner,
    })
    const roll = foldRoll(shadow!, 350, 500, false, 0.55)
    const lift = Number(roll.displacement.split(/\s+/)[6]) * roll.scale
    // Positive SVG sampling offsets raise the lower trim. A top pull mirrors that.
    expect(lift * (corner === 'bottom' ? 1 : -1)).toBeGreaterThan(0)
    const travel = Math.abs(Math.cos(shadow!.angle)) * (350 - shadow!.end.x) * 2
    expect(Math.abs(lift) * Math.max(...profile)).toBeLessThan(travel)
  }
})

test.each([
  { progress: 0.1, inset: 25, minimumLift: 7 },
  { progress: 0.5, inset: 100, minimumLift: 26 },
])('a corner pull at $progress raises a rounded arch inside the painted margin', ({ progress, inset, minimumLift }) => {
  const width = 350
  const height = 500
  const margin = Math.ceil(width * MAX_CURL_LIFT_RATIO)
  const { shadow } = calculateBookCurl({
    pageWidth: width,
    pageHeight: height,
    pointer: { x: width * (1 - 2 * progress), y: height - inset },
    corner: 'bottom',
  })
  const roll = foldRoll(shadow!, width, height, false, progress, margin + 18, margin)
  const lift = Number(roll.displacement.split(/\s+/)[6]) * roll.scale
  expect(lift).toBeGreaterThan(minimumLift)
  expect(lift).toBeLessThanOrEqual(margin)
})

test('the broad arch reaches the free edge on both trims without resizing the print', () => {
  const profile = archProfile.split(' ').map(Number)
  expect(profile[0]).toBe(0)
  expect(profile.at(-1)).toBe(0)
  expect(profile[48]).toBeGreaterThan(0.5)
  for (const direction of ['forward', 'back'] as const) {
    const { shadow } = calculateBookCurl({
      pageWidth: 350,
      pageHeight: 500,
      pointer: { x: -35, y: 455 },
      corner: 'bottom',
      direction,
    })
    const roll = foldRoll(shadow!, 350, 500, direction === 'back', 0.55, 40, 20)
    const matrix = roll.projection.split(/\s+/).map(Number)
    for (const point of [shadow!.start, shadow!.end]) {
      const channel = (index: number, x: number) =>
        (matrix[index] * x) / 350 + (matrix[index + 1] * (point.y + 40)) / 560 + matrix[index + 4]
      const outer = direction === 'back' ? 0 : 350
      const span = channel(10, outer)
      expect(channel(5, point.x)).toBeCloseTo(0)
      expect(channel(5, outer)).toBeCloseTo(span)
      expect(channel(5, (point.x + outer) / 2) / span).toBeCloseTo(0.5)
    }
    const displacement = roll.displacement.split(/\s+/).map(Number)
    expect(Math.abs(displacement[0] * roll.scale)).toBeLessThan(2.2)
    expect(Math.abs(displacement[6] * roll.scale)).toBeGreaterThan(5)
  }
})

test('the hanging edge only bends into the sewing as it touches the receiving stack', () => {
  const { shadow } = calculateBookCurl({
    pageWidth: 350,
    pageHeight: 500,
    pointer: { x: -290, y: 500 },
    corner: 'bottom',
    direction: 'forward',
  })
  const crease = shadow!
  const contact = (distance: number, tilt = 0, rise = 8) =>
    foldContact({ ...crease, angle: Math.PI / 2 + tilt }, distance, 350, 500, rise, 8)
  expect(contact(30, 0.16)).toBe(0)
  expect(contact(30, -0.16)).toBe(0)
  expect(contact(30)).toBeGreaterThan(0)
  expect(contact(12)).toBeGreaterThan(contact(30))
  expect(contact(12)).toBeLessThan(1)
  expect(contact(0)).toBe(1)
  expect(contact(0, 0, 4)).toBe(0.5)
  expect(contact(0, 0, 0)).toBe(0)
  expect(foldContact({ ...crease, end: { x: 0, y: 420 } }, 0, 350, 500, 8, 8)).toBe(0)
})

test('falls back to linear mapping at 0 degrees and zero geometry', () => {
  expect(
    unprojectStagePoint({
      ...STAGE,
      clientX: 140,
      clientY: 80,
      pitchDeg: 0,
    })
  ).toEqual({ x: 40, y: 30 })
  expect(
    unprojectStagePoint({
      ...STAGE,
      clientX: 140,
      clientY: 80,
      pitchDeg: 16,
      stageRect: { left: 100, top: 50, width: 0, height: 0 },
    })
  ).toEqual({ x: 40, y: 30 })
})

for (const pitchDeg of [-330, -145, -36, -16, 16, 36, 145, 220, 330]) {
  test(`unprojects ${pitchDeg} degree top, bottom and corner hits back onto the page plane`, () => {
    const samples = [
      { x: 200, y: 0 },
      { x: 200, y: 300 },
      { x: 0, y: 0 },
      { x: 400, y: 0 },
      { x: 0, y: 300 },
      { x: 400, y: 300 },
    ]
    for (const sample of samples) {
      const screen = projectStagePoint({ ...STAGE, ...sample, pitchDeg })
      const local = unprojectStagePoint({
        ...STAGE,
        clientX: screen.x,
        clientY: screen.y,
        pitchDeg,
      })
      expect(Math.abs(local.x - sample.x)).toBeLessThan(0.75)
      expect(Math.abs(local.y - sample.y)).toBeLessThan(0.75)
    }
  })
}

test('both shoulders converge smoothly at the sewing and the stack transfers without gaining volume', () => {
  expect(paperProfile(0)).toBe(0)
  expect(paperProfile(0.0001) / 0.0001).toBeLessThan(0.1)
  expect(paperProfile(0.2)).toBeGreaterThan(paperProfile(1))
  expect(bookRise(24, 0)).toBe(0)
  const max = bookRise(24, 36)
  expect(max).toBeGreaterThan(bookRise(24, 16))
  for (const p of [0.05, 0.3, 0.65, 0.95]) {
    expect(stackRise(p, max) + stackRise(1 - p, max)).toBeCloseTo(2 * stackRise(0.5, max))
  }
})

test('the page rolls back toward the fore-edge without clipping the displacement map at the crown', () => {
  const heights = Array.from({ length: 101 }, (_, index) => paperProfile(index / 100))
  const crown = Math.max(...heights)
  expect(crown).toBeLessThanOrEqual(1)
  expect(heights[35]).toBeGreaterThan(heights[15])
  expect(heights[75] - heights[100]).toBeGreaterThan(0.08)
  expect(Math.abs(heights[100] - heights[99])).toBeLessThan(0.002)
})
