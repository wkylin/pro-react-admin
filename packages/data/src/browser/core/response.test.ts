import { assertSuccessfulPayload, unwrapPayload } from './response'

test('preserves envelopes and unwraps only successful business responses', () => {
  const response = { code: 0, data: { count: 1 } }
  expect(assertSuccessfulPayload(response, 200)).toBe(response)
  expect(unwrapPayload(response)).toEqual({ count: 1 })
  expect(() => unwrapPayload({ code: 403, data: { permissions: ['*:*'] } })).toThrow()
})
