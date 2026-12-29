/** @jest-environment node */
// Jest's CommonJS runtime cannot load Three's ESM re-export; let Node resolve it natively.
jest.mock('@react-three/fiber', () => ({}))
jest.mock('three', () => {
  // Bundle the ESM-only Three.js package for this CommonJS Jest runtime.
  const { buildSync } = jest.requireActual('esbuild')
  const result = buildSync({
    entryPoints: [require.resolve('three')],
    bundle: true,
    platform: 'node',
    format: 'cjs',
    write: false,
  })
  const module = { exports: {} }
  Function('module', 'exports', 'require', result.outputFiles[0].text)(module, module.exports, require)
  return module.exports
})

const { makeCaseGeometry, shortestAngleDelta } = require('./HardcoverScene') as typeof import('./HardcoverScene')
const { resolveBookBinding } = require('./bookStructure') as typeof import('./bookStructure')

test('settling chooses the nearest equivalent pose after multiple rotations', () => {
  const radians = (degrees: number) => (degrees * Math.PI) / 180
  expect(shortestAngleDelta(radians(-1080), radians(360))).toBeCloseTo(0)
  expect(shortestAngleDelta(radians(-179), radians(179))).toBeCloseTo(radians(2))
  expect(shortestAngleDelta(radians(179), radians(-179))).toBeCloseTo(radians(-2))
  expect(shortestAngleDelta(radians(90), radians(720))).toBeCloseTo(radians(90))
})

test.each(['round', 'flat'] as const)(
  'spine artwork covers the sloped joints of a %s binding only when enabled',
  (spine) => {
    const binding = resolveBookBinding({ spine, jointWidth: 8 }, 340, 30, '#a37c48', '#ead9b2')
    const plain = makeCaseGeometry(340, 500, 30, binding, '#493025', '#493025', '#493025')
    const illustrated = makeCaseGeometry(
      340,
      500,
      30,
      binding,
      '#493025',
      '#493025',
      '#493025',
      undefined,
      undefined,
      true
    )
    const jacket = makeCaseGeometry(340, 500, 30, binding, '#493025', '#493025', '#493025', 0.34, 175, true, {
      front: true,
      back: true,
    })
    const plainJacket = makeCaseGeometry(340, 500, 30, binding, '#d8b884', '#d8b884', '#d8b884', 0.34, 175)
    expect(plainJacket.groups.some((group) => group.materialIndex === 6 || group.materialIndex === 7)).toBe(false)
    expect(plain.groups.some((group) => group.materialIndex === 4)).toBe(false)
    const joints = illustrated.groups.filter((group) => group.materialIndex === 4)
    expect(joints.length).toBeGreaterThan(0)
    const jacketPositions = jacket.getAttribute('position')
    for (const material of [6, 7]) {
      expect(jacket.groups.some((group) => group.materialIndex === material)).toBe(true)
    }
    for (const [material, direction] of [
      [4, 1],
      [5, -1],
    ] as const) {
      const folds = jacket.groups.filter((group) => group.materialIndex === material)
      expect(folds.length).toBeGreaterThan(0)
      for (const group of folds) {
        for (let vertex = group.start; vertex < group.start + group.count; vertex++) {
          // Both returns hug their own boards; neither bridges the exposed paper block.
          expect(direction * jacketPositions.getZ(vertex)).toBeGreaterThan(14)
        }
      }
    }
    const positions = illustrated.getAttribute('position')
    const uv = illustrated.getAttribute('uv')
    const frontAndBack = new Set<number>()
    for (const group of joints) {
      for (let vertex = group.start; vertex < group.start + group.count; vertex++) {
        frontAndBack.add(Math.sign(positions.getZ(vertex)))
        expect(uv.getX(vertex)).toBeGreaterThanOrEqual(0)
        expect(uv.getX(vertex)).toBeLessThanOrEqual(1)
        expect(uv.getY(vertex)).toBeGreaterThanOrEqual(-0.01)
        expect(uv.getY(vertex)).toBeLessThanOrEqual(1.01)
      }
    }
    expect(frontAndBack).toEqual(new Set([-1, 1]))
    plain.dispose()
    illustrated.dispose()
    jacket.dispose()
    plainJacket.dispose()
  }
)

test.each([true, false])('illustrated page edges retain layered paper lines (vertical: %s)', (vertical) => {
  const context = {
    fillStyle: '',
    globalAlpha: 1,
    fillRect: jest.fn(),
    drawImage: jest.fn(),
    translate: jest.fn(),
    rotate: jest.fn(),
    setTransform: jest.fn(),
    save: jest.fn(),
    restore: jest.fn(),
  }
  const canvas = { width: 0, height: 0, getContext: jest.fn(() => context) }
  const previousDocument = Object.getOwnPropertyDescriptor(globalThis, 'document')
  Object.defineProperty(globalThis, 'document', { configurable: true, value: { createElement: () => canvas } })
  try {
    const { makePageTexture } = require('./HardcoverScene') as typeof import('./HardcoverScene')
    const artwork = {} as HTMLImageElement
    const texture = makePageTexture(vertical, '#ead9b2', artwork)
    expect([canvas.width, canvas.height]).toEqual(vertical ? [128, 1024] : [1024, 128])
    expect(context.drawImage).toHaveBeenCalledWith(artwork, 0, 0, 128, 1024)
    expect(context.fillRect.mock.calls.length).toBeGreaterThan(25)
    expect(context.globalAlpha).toBeGreaterThanOrEqual(0.4)
    texture.dispose()
  } finally {
    if (previousDocument) Object.defineProperty(globalThis, 'document', previousDocument)
    else Reflect.deleteProperty(globalThis, 'document')
  }
})

test('cover joint artwork maps joint UVs with the same coordinates as the front face', () => {
  const binding = resolveBookBinding({ spine: 'round', jointWidth: 8 }, 340, 30, '#a37c48', '#ead9b2')
  const geometry = makeCaseGeometry(
    340,
    500,
    30,
    binding,
    '#493025',
    '#493025',
    '#493025',
    undefined,
    undefined,
    'cover'
  )
  const left = -340 / 2 - 8 / 2
  const right = 340 / 2 + binding.overhang
  const positions = geometry.getAttribute('position')
  const uv = geometry.getAttribute('uv')
  const joints = geometry.groups.filter((group) => group.materialIndex === 4)
  expect(joints.length).toBeGreaterThan(0)
  for (const group of joints) {
    for (let vertex = group.start; vertex < group.start + group.count; vertex++) {
      const expected = Math.max(0, Math.min(1, (positions.getX(vertex) - left) / (right - left)))
      expect(uv.getX(vertex)).toBeCloseTo(expected, 6)
    }
  }
  geometry.dispose()
})
