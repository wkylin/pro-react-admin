import { createRibbonOutline, RIBBON_HEAD, RIBBON_TAIL } from './ribbonGeometry'

test('the original closed-book bookmark still has its short swallowtail', () => {
  const outline = createRibbonOutline(200, 6)
  expect(outline[0]).toEqual(['M', 2, -RIBBON_HEAD])
  expect(outline[5]).toEqual(['L', 10, 200 + RIBBON_TAIL - 3.5])
  expect(outline[6]).toEqual(['L', 13, 200 + RIBBON_TAIL])
  expect(outline.at(-1)).toEqual(['Z'])
})
