import { webcrypto } from 'node:crypto'
import { generatePassword, hashPassword, verifyPassword } from './password'

const originalCrypto = Object.getOwnPropertyDescriptor(globalThis, 'crypto')!

beforeAll(() => {
  Object.defineProperty(globalThis, 'crypto', { configurable: true, value: webcrypto })
})

afterEach(() => {
  jest.restoreAllMocks()
  Object.defineProperty(globalThis, 'crypto', { configurable: true, value: webcrypto })
})

afterAll(() => {
  Object.defineProperty(globalThis, 'crypto', originalCrypto)
})

test('password generation rejects biased random values and deduplicates its alphabet', () => {
  const random = jest
    .spyOn(globalThis.crypto, 'getRandomValues')
    .mockImplementationOnce((buffer) => {
      ;(buffer as Uint32Array).fill(0xffffffff)
      return buffer
    })
    .mockImplementationOnce((buffer) => {
      ;(buffer as Uint32Array).fill(1)
      return buffer
    })

  expect(generatePassword(3, 'aabc')).toBe('bbb')
  expect(random).toHaveBeenCalledTimes(2)
})

test('password generation uses the requested length and rejects invalid inputs', () => {
  expect(generatePassword()).toMatch(/^[A-Za-z0-9]{20}$/)
  expect(generatePassword(32, 'ab')).toMatch(/^[ab]{32}$/)
  for (const length of [0, -1, 1.5, NaN, Infinity, 257]) {
    expect(() => generatePassword(length)).toThrow(RangeError)
  }
  for (const alphabet of ['', 'a', 'aaaa']) {
    expect(() => generatePassword(20, alphabet)).toThrow(RangeError)
  }
})

test('hashing uses independent salts and preserves Unicode, whitespace and case', async () => {
  const password = '  密码🙂 Password  '
  const first = await hashPassword(password)
  const second = await hashPassword(password)

  expect(first).toMatch(/^pbkdf2-sha256:600000:[a-f0-9]{32}:[a-f0-9]{64}$/)
  expect(first).not.toBe(second)
  expect(first).not.toContain(password)
  await expect(verifyPassword(password, first)).resolves.toBe(true)
  await expect(verifyPassword(password, second)).resolves.toBe(true)
  await expect(verifyPassword(password.trim(), first)).resolves.toBe(false)
  await expect(verifyPassword(password.toLowerCase(), first)).resolves.toBe(false)
})

test('password verification matches an independent PBKDF2-HMAC-SHA-256 reference vector', async () => {
  // Python hashlib.pbkdf2_hmac, password=b'password', salt=bytes(range(16)), iterations=600000, dklen=32.
  const stored =
    'pbkdf2-sha256:600000:000102030405060708090a0b0c0d0e0f:3bc37118e625093e9b79ed08930ea7af7389591233fdd92dddf369371e60dbc0'
  await expect(verifyPassword('password', stored)).resolves.toBe(true)
})

test('invalid and tampered password records fail verification', async () => {
  const stored = await hashPassword('Correct-password-42')
  for (const invalid of [
    '',
    'Correct-password-42',
    stored.replace('pbkdf2-sha256', 'sha256'),
    stored.replace(':600000:', ':1:'),
    stored.replace(':600000:', ':999999999:'),
    stored + ':extra',
    stored.slice(0, -1),
    stored.slice(0, -1) + 'g',
    stored.replace(/:[a-f0-9]{32}:/, ':00:'),
    stored.slice(0, -1) + (stored.endsWith('0') ? '1' : '0'),
    stored + '\n',
  ]) {
    await expect(verifyPassword('Correct-password-42', invalid)).resolves.toBe(false)
  }
  await expect(verifyPassword('Wrong-password-42', stored)).resolves.toBe(false)
})

test('missing crypto never falls back to predictable generation or plaintext hashing', async () => {
  Object.defineProperty(globalThis, 'crypto', { configurable: true, value: undefined })
  expect(() => generatePassword()).toThrow(/HTTPS|localhost/)
  await expect(hashPassword('secret')).rejects.toThrow(/HTTPS|localhost/)
})

test('missing SubtleCrypto blocks hashing even when secure random generation is available', async () => {
  Object.defineProperty(globalThis, 'crypto', {
    configurable: true,
    value: { getRandomValues: webcrypto.getRandomValues.bind(webcrypto) },
  })
  expect(generatePassword()).toHaveLength(20)
  await expect(hashPassword('secret')).rejects.toThrow(/HTTPS|localhost/)
})
