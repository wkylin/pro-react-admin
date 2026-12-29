import type { ReactNode } from 'react'

export type BookArchiveFormat = 'epub' | 'cbz' | 'cbr'

export interface BookChapter {
  title?: string
  content: ReactNode
}

interface ArchiveContents {
  title?: string
  author?: string
  chapters?: BookChapter[]
  pageImages?: string[]
  dispose(): void
}

export async function readBookArchive(
  source: File | string,
  format: BookArchiveFormat | undefined,
  signal: AbortSignal
): Promise<ArchiveContents> {
  const name =
    typeof source === 'string' ? (new URL(source, document.baseURI).pathname.split('/').pop() ?? '') : source.name
  const extension = format ?? name.split('.').pop()?.toLowerCase()
  if (extension !== 'epub' && extension !== 'cbz' && extension !== 'cbr') {
    throw new Error('请选择 EPUB、CBZ 或 CBR 文件。无扩展名的地址需要指定 bookFormat。')
  }
  let bytes: Uint8Array<ArrayBuffer>
  if (typeof source === 'string') {
    const response = await fetch(source, { signal })
    if (!response.ok) throw new Error(`无法读取书籍文件（HTTP ${response.status}）`)
    bytes = new Uint8Array(await response.arrayBuffer())
  } else {
    bytes = new Uint8Array(await source.arrayBuffer())
  }
  signal.throwIfAborted()
  if (extension === 'epub') {
    const { readEpub } = await import('./epubBook')
    return readEpub(bytes, signal)
  }
  const { loadComic } = await import('./comicArchive')
  const images = await loadComic(bytes, extension, signal)
  signal.throwIfAborted()
  const pageImages: string[] = []
  const dispose = () => pageImages.forEach((url) => URL.revokeObjectURL(url))
  try {
    for (const image of images) pageImages.push(URL.createObjectURL(image))
    return { pageImages, dispose }
  } catch (error) {
    dispose()
    throw error
  }
}
