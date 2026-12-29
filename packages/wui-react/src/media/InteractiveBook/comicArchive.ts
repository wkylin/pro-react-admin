import { MAX_BOOK_EXPANDED_BYTES, readZip } from './bookZip.ts'

const imageTypes = new Map([
  ['jpg', 'image/jpeg'],
  ['jpeg', 'image/jpeg'],
  ['jfif', 'image/jpeg'],
  ['png', 'image/png'],
  ['apng', 'image/apng'],
  ['gif', 'image/gif'],
  ['webp', 'image/webp'],
  ['avif', 'image/avif'],
  ['bmp', 'image/bmp'],
  ['svg', 'image/svg+xml'],
])

const pageOrder = new Intl.Collator('en', { numeric: true, sensitivity: 'base' })

function imageType(path: string) {
  const parts = path.split(/[/\\]/)
  if (parts.some((part) => !part || part.startsWith('.') || part === '__MACOSX')) return
  const filename = parts.at(-1)!
  const dot = filename.lastIndexOf('.')
  if (dot > 0) return imageTypes.get(filename.slice(dot + 1).toLowerCase())
}

interface ComicPage {
  name: string
  blob: Blob
}

async function readRarPages(bytes: Uint8Array, signal?: AbortSignal): Promise<ComicPage[]> {
  const { unrarRaw } = await import('unrarit')
  signal?.throwIfAborted()
  const { rar, entries } = await unrarRaw(bytes)
  try {
    const pages: ComicPage[] = []
    let expanded = 0
    for (const entry of entries) {
      signal?.throwIfAborted()
      const type = imageType(entry.name)
      if (entry.isDirectory || !type) continue
      if (entry.encrypted) throw new Error('此 CBR 的漫画图片已加密。')
      expanded += entry.size
      if (expanded > MAX_BOOK_EXPANDED_BYTES) throw new Error('书籍解包后的内容超过 512 MiB。')
      pages.push({ name: entry.name, blob: await entry.blob(type) })
    }
    return pages
  } finally {
    rar.dispose()
  }
}

export async function loadComic(bytes: Uint8Array, format: 'cbz' | 'cbr', signal?: AbortSignal): Promise<Blob[]> {
  signal?.throwIfAborted()
  let pages: ComicPage[]
  if (format === 'cbr') {
    pages = await readRarPages(bytes, signal)
  } else {
    const entries = await readZip(bytes, signal, (name) => !!imageType(name))
    pages = Object.entries(entries).map(([name, data]) => ({
      name,
      blob: new Blob([data], { type: imageType(name) }),
    }))
  }
  signal?.throwIfAborted()
  if (!pages.length) throw new Error('漫画压缩包中没有可阅读的图片。')
  return pages.sort((a, b) => pageOrder.compare(a.name, b.name)).map((page) => page.blob)
}
