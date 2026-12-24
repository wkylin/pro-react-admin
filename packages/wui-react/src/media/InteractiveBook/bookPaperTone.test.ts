import { isDarkPaperColor } from './bookPaperTone'

test('cream and unset paper stay light, while night reading paper is dark', () => {
  expect(isDarkPaperColor(undefined)).toBe(false)
  expect(isDarkPaperColor('#fbfaf6')).toBe(false)
  expect(isDarkPaperColor('#faf9f5')).toBe(false)
  expect(isDarkPaperColor('#222a31')).toBe(true)
  expect(isDarkPaperColor('rgb(34, 42, 49)')).toBe(true)
  expect(isDarkPaperColor('not-a-color')).toBe(false)
})
