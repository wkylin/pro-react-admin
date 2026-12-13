import type { DataProvider } from '@platform/data/provider'
import type { AdministrationSchema, ManagedRole, ManagedUser } from './resources'

export type Directory = 'users' | 'roles' | 'roleCode'
export type DirectoryOption = { value: string; label: string; role?: ManagedRole }
type Provider = DataProvider<AdministrationSchema>

export function directoryOption(directory: Directory, record: ManagedRole | ManagedUser): DirectoryOption {
  if ('email' in record) return { value: record.id, label: `${record.name} · ${record.email}` }
  return directory === 'roleCode'
    ? { value: record.code, label: record.name, role: record }
    : { value: record.id, label: `${record.name} · ${record.code}` }
}

// User profiles carry a role code, while getOne expects the internal ID.
async function roleByCode(provider: Provider, code: string, signal: AbortSignal) {
  for (let page = 1; ; page++) {
    const { items, total } = await provider.list(
      'roles',
      { page, pageSize: 50, search: code },
      { signal, showError: false }
    )
    signal.throwIfAborted()
    const role = items.find((candidate) => candidate.code === code)
    if (role || !items.length || page * 50 >= total) return role
  }
}

export async function selectedOptions(provider: Provider, directory: Directory, values: string[], signal: AbortSignal) {
  const result = new Map<string, string>()
  // Limit concurrent reads when reopening a large restricted scope.
  const queue = values.values()
  async function resolve() {
    for (const value of queue) {
      if (signal.aborted) return
      try {
        const record =
          directory === 'roleCode'
            ? await roleByCode(provider, value, signal)
            : await provider.getOne(directory, value, { signal, showError: false })
        if (record) result.set(value, directoryOption(directory, record).label)
      } catch {
        // Keep the ID visible and removable if its record is no longer readable.
      }
    }
  }
  await Promise.all(Array.from({ length: Math.min(4, values.length) }, resolve))
  return result
}
