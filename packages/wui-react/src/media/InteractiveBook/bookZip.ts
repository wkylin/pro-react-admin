import { unzip, type Unzipped } from 'fflate'

// The browser holds the expanded files and their display resources in memory at the same time.
export const MAX_BOOK_EXPANDED_BYTES = 512 * 1024 * 1024

function entryPath(name: string) {
  return name
    .split('/')
    .filter((part) => part && part !== '.')
    .join('/')
}

export async function readZip(bytes: Uint8Array, signal?: AbortSignal, filter?: (path: string) => boolean) {
  signal?.throwIfAborted()
  if (bytes.length < 22) throw new Error('ZIP 文件不完整。')
  return new Promise<Unzipped>((resolve, reject) => {
    let expanded = 0
    let stop: (() => void) | undefined
    const abort = () => {
      stop?.()
      reject(signal?.reason)
    }
    signal?.addEventListener('abort', abort, { once: true })
    try {
      stop = unzip(
        bytes,
        {
          filter: ({ name, size, originalSize }) => {
            if (/^\/|\\|(?:^|\/)\.\.(?:\/|$)|\/$/.test(name)) return false
            const path = entryPath(name)
            if (!path || Object.hasOwn(Object.prototype, path) || (filter && !filter(path))) return false
            expanded += Math.max(size, originalSize)
            return expanded <= MAX_BOOK_EXPANDED_BYTES
          },
        },
        (error, files) => {
          signal?.removeEventListener('abort', abort)
          if (error) reject(error)
          else if (expanded > MAX_BOOK_EXPANDED_BYTES) reject(new Error('书籍解包后的内容超过 512 MiB。'))
          else {
            const entries: Unzipped = Object.create(null)
            for (const [name, data] of Object.entries(files)) entries[entryPath(name)] = data
            resolve(entries)
          }
        }
      )
    } catch (error) {
      signal?.removeEventListener('abort', abort)
      reject(error)
    }
  })
}
