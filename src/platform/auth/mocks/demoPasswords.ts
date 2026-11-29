import { generatePassword, hashPassword, verifyPassword } from '@shared/lib/password'

export interface DemoPasswords {
  readonly passwords: Readonly<Record<string, string>>
  verify(email: string, password: string): Promise<boolean>
}

/** Public demo credentials; production authentication belongs to the enterprise API. */
export async function createDemoPasswords(emails: readonly string[]): Promise<DemoPasswords> {
  try {
    localStorage.removeItem('test_account_passwords')
  } catch {
    // Restricted storage must not introduce a plaintext fallback.
  }

  const entries = await Promise.all(
    emails.map(async (email) => {
      const password = generatePassword()
      return { email, password, hash: await hashPassword(password) }
    })
  )
  const hashes = new Map(entries.map(({ email, hash }) => [email, hash]))
  try {
    localStorage.setItem('test_account_password_hashes', JSON.stringify(Object.fromEntries(hashes)))
  } catch {
    // This page can still verify its in-memory records when storage is unavailable.
  }

  return {
    passwords: Object.freeze(Object.fromEntries(entries.map(({ email, password }) => [email, password]))),
    async verify(email, password) {
      // Other tabs may rotate their demo passwords without changing this page's credentials.
      const hash = hashes.get(email)
      return hash ? verifyPassword(password, hash) : false
    },
  }
}
