import { webcrypto } from 'node:crypto'
import { createDemoPasswords } from './demoPasswords'

const originalCrypto = Object.getOwnPropertyDescriptor(globalThis, 'crypto')!
const emails = ['admin@test.com', 'user@test.com']

beforeEach(() => {
  localStorage.clear()
  Object.defineProperty(globalThis, 'crypto', { configurable: true, value: webcrypto })
})

afterEach(() => {
  jest.restoreAllMocks()
  localStorage.clear()
  Object.defineProperty(globalThis, 'crypto', originalCrypto)
})

test('demo credentials remove legacy plaintext and persist only salted verifiers', async () => {
  localStorage.setItem('test_account_passwords', JSON.stringify({ 'admin@test.com': 'old-plaintext-password' }))
  const credentials = await createDemoPasswords(emails)
  const stored = localStorage.getItem('test_account_password_hashes')!

  expect(localStorage.getItem('test_account_passwords')).toBeNull()
  expect(Object.keys(JSON.parse(stored))).toEqual(emails)
  for (const email of emails) {
    const password = credentials.passwords[email]
    expect(password).toHaveLength(20)
    expect(stored).not.toContain(password)
    expect(JSON.parse(stored)[email]).toMatch(/^pbkdf2-sha256:600000:/)
    await expect(credentials.verify(email, password)).resolves.toBe(true)
    await expect(credentials.verify(email, 'old-plaintext-password')).resolves.toBe(false)
  }
  await expect(credentials.verify('unknown@test.com', credentials.passwords[emails[0]])).resolves.toBe(false)
  await expect(credentials.verify('__proto__', 'password')).resolves.toBe(false)
})

test('a new page creates fresh credentials without invalidating another page in memory', async () => {
  const first = await createDemoPasswords([emails[0]])
  const second = await createDemoPasswords([emails[0]])

  expect(first.passwords[emails[0]]).not.toBe(second.passwords[emails[0]])
  await expect(first.verify(emails[0], first.passwords[emails[0]])).resolves.toBe(true)
  await expect(second.verify(emails[0], second.passwords[emails[0]])).resolves.toBe(true)
  await expect(second.verify(emails[0], first.passwords[emails[0]])).resolves.toBe(false)
})

test('blocked browser storage still permits in-memory password verification', async () => {
  jest.spyOn(Storage.prototype, 'removeItem').mockImplementation(() => {
    throw new Error('storage blocked')
  })
  jest.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
    throw new Error('storage blocked')
  })

  const credentials = await createDemoPasswords([emails[0]])
  await expect(credentials.verify(emails[0], credentials.passwords[emails[0]])).resolves.toBe(true)
  expect(localStorage.length).toBe(0)
})

test('unavailable Web Crypto clears old plaintext and fails initialization', async () => {
  localStorage.setItem('test_account_passwords', 'old-plaintext-password')
  Object.defineProperty(globalThis, 'crypto', { configurable: true, value: undefined })

  await expect(createDemoPasswords(emails)).rejects.toThrow(/HTTPS|localhost/)
  expect(localStorage.getItem('test_account_passwords')).toBeNull()
  expect(localStorage.getItem('test_account_password_hashes')).toBeNull()
})
