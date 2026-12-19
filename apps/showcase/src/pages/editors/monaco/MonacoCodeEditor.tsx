import { useEffect, useRef } from 'react'
import * as monaco from 'monaco-editor'
import styles from '../editorPage.module.less'

export default function MonacoCodeEditor({
  value,
  language,
  theme,
  ariaLabel,
}: {
  value: string
  language: string
  theme: 'light' | 'dark'
  ariaLabel: string
}) {
  const hostRef = useRef<HTMLDivElement>(null)
  const editorRef = useRef<monaco.editor.IStandaloneCodeEditor | null>(null)
  const initialRef = useRef({ value, language, theme, ariaLabel })

  useEffect(() => {
    const host = hostRef.current
    if (!host) return undefined
    const initial = initialRef.current
    const editor = monaco.editor.create(host, {
      value: initial.value,
      language: initial.language,
      theme: initial.theme === 'dark' ? 'vs-dark' : 'vs',
      automaticLayout: true,
      minimap: { enabled: false },
      fontSize: 14,
      scrollBeyondLastLine: false,
      ariaLabel: initial.ariaLabel,
    })
    editorRef.current = editor
    return () => {
      editor.dispose()
      editorRef.current = null
    }
  }, [])

  useEffect(() => {
    monaco.editor.setTheme(theme === 'dark' ? 'vs-dark' : 'vs')
  }, [theme])

  return <div ref={hostRef} className={styles.monaco} />
}
