import { bookFaceIsFlat, dragClosedBookOrientation } from './bookDrag'

test('a closed book is flat only near a face-up or face-down pitch', () => {
  expect(bookFaceIsFlat(0)).toBe(false)
  expect(bookFaceIsFlat(-48)).toBe(false)
  expect(bookFaceIsFlat(4)).toBe(false)
  expect(bookFaceIsFlat(-90)).toBe(true)
  expect(bookFaceIsFlat(90)).toBe(true)
  expect(bookFaceIsFlat(270)).toBe(true)
  expect(bookFaceIsFlat(-270)).toBe(true)
  expect(bookFaceIsFlat(-62)).toBe(true)
  expect(bookFaceIsFlat(-61)).toBe(false)
})

test('an upright horizontal drag yaws and leaves roll unchanged', () => {
  expect(dragClosedBookOrientation({ x: 4, y: -24, z: 6 }, 40, 20, false)).toEqual({
    x: 4 + 20 * 0.55,
    y: -24 + 40 * 0.75,
    z: 6,
  })
})

test('a flat horizontal drag rolls so the near edge follows the pointer', () => {
  expect(dragClosedBookOrientation({ x: -90, y: 12, z: 8 }, 40, -10, false)).toEqual({
    x: -90 - 10 * 0.55,
    y: 12,
    z: 8 - 40 * 0.75,
  })
  expect(dragClosedBookOrientation({ x: 90, y: 12, z: 8 }, 40, 0, false)).toEqual({
    x: 90,
    y: 12,
    z: 8 + 40 * 0.75,
  })
  expect(dragClosedBookOrientation({ x: 90, y: 12, z: 8 }, 40, 0, true)).toEqual({
    x: 90,
    y: 12,
    z: 8 - 40 * 0.75,
  })
  expect(dragClosedBookOrientation({ x: -90, y: 12, z: 8 }, 40, 0, true)).toEqual({
    x: -90,
    y: 12,
    z: 8 + 40 * 0.75,
  })
})

test('a locked pitch still rolls a flat book', () => {
  expect(dragClosedBookOrientation({ x: -88, y: 0, z: 0 }, -20, 30, false, true)).toEqual({
    x: -88,
    y: 0,
    z: 20 * 0.75,
  })
})
