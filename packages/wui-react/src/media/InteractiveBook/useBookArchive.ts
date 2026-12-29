import { useEffect, useState } from 'react'
import { readBookArchive, type BookArchiveFormat } from './bookArchive'

type ArchiveContents = Awaited<ReturnType<typeof readBookArchive>>
type ArchiveResult = { data: ArchiveContents; error?: never } | { error: string; data?: never }

export function useBookArchive(source: File | string, format?: BookArchiveFormat) {
  const [result, setResult] = useState<(ArchiveResult & { source: File | string; format?: BookArchiveFormat }) | null>(
    null
  )
  useEffect(() => {
    const controller = new AbortController()
    let contents: ArchiveContents | undefined
    setResult(null)
    readBookArchive(source, format, controller.signal).then(
      (data) => {
        if (controller.signal.aborted) {
          data.dispose()
          return
        }
        contents = data
        setResult({ source, format, data })
      },
      (error: unknown) => {
        if (!controller.signal.aborted) {
          setResult({ source, format, error: error instanceof Error ? error.message : '无法读取书籍内容。' })
        }
      }
    )
    return () => {
      controller.abort()
      contents?.dispose()
    }
  }, [source, format])
  return result && result.source === source && result.format === format ? result : null
}
