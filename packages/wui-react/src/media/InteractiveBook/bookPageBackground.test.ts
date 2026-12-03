import { resolvePageBackground } from './bookPageBackground'

test('cycles illustrations across physical pages and avoids duplicates at chapter boundaries', () => {
  const sources = [
    ['harbor', 'bottle'],
    ['harbor', 'bottle'],
    ['harbor', 'bottle'], // an automatically generated continuation
    ['bottle', 'ship'], // a new chapter shares one candidate with the previous one
    ['bottle', 'ship'],
  ]
  let previous: string | undefined
  const selected = sources.map((source, index) => {
    const current = resolvePageBackground(source, index, previous)
    previous = current
    return current
  })
  expect(selected).toEqual(['harbor', 'bottle', 'harbor', 'ship', 'bottle'])
  expect(selected.every((image, index) => index === 0 || image !== selected[index - 1])).toBe(true)
})

test('preserves single backgrounds and handles empty or repeated candidates', () => {
  expect(resolvePageBackground('paper', 1, 'paper')).toBe('paper')
  expect(resolvePageBackground([], 0)).toBeUndefined()
  expect(resolvePageBackground(['paper', 'paper'], 1, 'paper')).toBe('paper')
  expect(resolvePageBackground(undefined, 0)).toBeUndefined()
})

test('prefers unused illustrations across chapters and continuations before cycling', () => {
  const sources = [
    ['harbor', 'bottle', 'map'],
    ['harbor', 'bottle', 'map'],
    ['harbor', 'bottle', 'map'],
    ['bottle', 'ship'],
  ]
  const used = new Set<string>()
  let previous: string | undefined
  const selected = sources.map((source, index) => {
    const current = resolvePageBackground(source, index, previous, used)
    if (current) used.add(current)
    previous = current
    return current
  })
  expect(selected).toEqual(['harbor', 'bottle', 'map', 'ship'])
  expect(resolvePageBackground(['harbor', 'bottle'], 0, 'harbor', used)).toBe('bottle')
})
