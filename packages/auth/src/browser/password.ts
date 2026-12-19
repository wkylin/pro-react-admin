const ITERATIONS = 600_000
const RECORD_PREFIX = `pbkdf2-sha256:${ITERATIONS}`
const DEFAULT_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789'

function requireCrypto(subtle = false): Crypto {
  if (!globalThis.crypto?.getRandomValues || (subtle && !globalThis.crypto.subtle)) {
    throw new Error('当前环境无法安全处理密码，请使用 HTTPS 或 localhost')
  }
  return globalThis.crypto
}

/** Independent, uniform character selection; no predictable random fallback. */
export function generatePassword(length = 20, alphabet = DEFAULT_ALPHABET): string {
  if (!Number.isSafeInteger(length) || length < 1 || length > 256) throw new RangeError('无效的密码长度')
  const characters = [...new Set(alphabet)]
  if (characters.length < 2) throw new RangeError('密码字符集至少需要两个不同字符')

  const crypto = requireCrypto()
  const limit = Math.floor(2 ** 32 / characters.length) * characters.length
  const buffer = new Uint32Array(length)
  let password = ''
  let selected = 0
  while (selected < length) {
    crypto.getRandomValues(buffer)
    for (const value of buffer) {
      if (value >= limit) continue
      password += characters[value % characters.length]
      if (++selected === length) break
    }
  }
  return password
}

const toHex = (bytes: Uint8Array): string => Array.from(bytes, (value) => value.toString(16).padStart(2, '0')).join('')

const fromHex = (hex: string): Uint8Array<ArrayBuffer> =>
  Uint8Array.from(hex.match(/../g)!, (value) => Number.parseInt(value, 16))

async function derivePassword(value: string, salt: Uint8Array<ArrayBuffer>): Promise<Uint8Array> {
  const crypto = requireCrypto(true)
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(value), 'PBKDF2', false, ['deriveBits'])
  const bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', hash: 'SHA-256', iterations: ITERATIONS, salt },
    key,
    256
  )
  return new Uint8Array(bits)
}

export async function hashPassword(value: string): Promise<string> {
  if (typeof value !== 'string' || !value.length || value.length > 256) throw new RangeError('无效的密码长度')
  const salt = requireCrypto(true).getRandomValues(new Uint8Array(16))
  return `${RECORD_PREFIX}:${toHex(salt)}:${toHex(await derivePassword(value, salt))}`
}

export async function verifyPassword(value: string, stored: string): Promise<boolean> {
  if (typeof value !== 'string' || !value.length || value.length > 256 || typeof stored !== 'string') return false
  // Accept only the supported cost, preventing malformed records from choosing unbounded work.
  const match = /^pbkdf2-sha256:600000:([a-f0-9]{32}):([a-f0-9]{64})$/.exec(stored)
  if (!match || match[0] !== stored) return false
  const actual = await derivePassword(value, fromHex(match[1]))
  const expected = fromHex(match[2])
  let difference = 0
  for (let index = 0; index < actual.length; index++) difference |= actual[index] ^ expected[index]
  return difference === 0
}
