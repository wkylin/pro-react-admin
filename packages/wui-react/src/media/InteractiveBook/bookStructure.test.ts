import { createBookLayout } from './bookStructure'

const bareBook = {
  frontInsideCover: false,
  frontCount: 0,
  contentsCount: 0,
  faceCount: 3,
  closingCount: 0,
  rearBindingCount: 0,
  single: false,
}

test.each([
  { rearBindingCount: 0, endBlankPageCount: 1, firstRearBindingPage: 5, backCoverPage: 5 },
  { rearBindingCount: 1, endBlankPageCount: 0, firstRearBindingPage: 4, backCoverPage: 5 },
  { rearBindingCount: 2, endBlankPageCount: 1, firstRearBindingPage: 5, backCoverPage: 7 },
])('double spreads keep the back cover alone with $rearBindingCount rear binding pages', (expected) => {
  const { rearBindingCount, ...indices } = expected
  expect(createBookLayout({ ...bareBook, rearBindingCount })).toMatchObject({
    ...indices,
    firstFacePage: 1,
    lastOpenPage: indices.backCoverPage - 2,
  })
})

test('without a reading guide, the contents and the body remain adjacent', () => {
  const withContents = { ...bareBook, contentsCount: 1 }
  expect(createBookLayout(withContents).contentsBlankCount).toBe(1)
  expect(createBookLayout({ ...withContents, alignBody: false })).toMatchObject({
    contentsBlankCount: 0,
    firstFacePage: 2,
  })
})

test('single-page mode omits the physical filler when the ending is hidden', () => {
  const rearPair = { ...bareBook, single: true, rearBindingCount: 2 }
  expect(createBookLayout(rearPair).endBlankPageCount).toBe(1)
  expect(createBookLayout({ ...rearPair, alignRear: false })).toMatchObject({
    endBlankPageCount: 0,
    firstRearBindingPage: 4,
    backCoverPage: 6,
  })
  expect(createBookLayout({ ...bareBook, single: true })).toMatchObject({
    firstFacePage: 1,
    lastOpenPage: 3,
    backCoverPage: 4,
  })
})
