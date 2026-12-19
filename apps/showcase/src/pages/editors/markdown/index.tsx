import { useEffect, useRef, useState, type KeyboardEvent, type MouseEvent } from 'react'
import MDEditor from '@uiw/react-md-editor'
import '@uiw/react-md-editor/markdown-editor.css'
import { FixTabPanel } from '@pro-react-admin/business-ui'
import { useProThemeContext } from '@theme/hooks'
import { useTranslation } from 'react-i18next'
import styles from '../editorPage.module.less'

const initialMarkdown = `# Markdown

- 列表
- **强调**
- \`code\`
`

const MarkdownEditorPage = () => {
  const { resolvedTheme } = useProThemeContext()
  const { t } = useTranslation()
  const [value, setValue] = useState(initialMarkdown)
  const [browserFullscreen, setBrowserFullscreen] = useState(false)
  const editorRef = useRef<HTMLDivElement>(null)
  const leavingFullscreen = useRef(false)
  const syncingLibrary = useRef(false)

  useEffect(() => {
    const onFullscreenChange = () => {
      const host = editorRef.current
      if (!host) return
      if (document.fullscreenElement === host) {
        leavingFullscreen.current = false
        setBrowserFullscreen(true)
        return
      }
      setBrowserFullscreen(false)
      if (leavingFullscreen.current) {
        leavingFullscreen.current = false
        return
      }
      if (!host.querySelector('.w-md-editor-fullscreen')) return
      const button = host.querySelector<HTMLButtonElement>('button[data-name="fullscreen"]')
      if (!button) return
      syncingLibrary.current = true
      button.click()
      syncingLibrary.current = false
    }
    document.addEventListener('fullscreenchange', onFullscreenChange)
    return () => document.removeEventListener('fullscreenchange', onFullscreenChange)
  }, [])

  const toggleBrowserFullscreen = () => {
    const host = editorRef.current
    if (!host || syncingLibrary.current) return
    if (document.fullscreenElement === host) {
      leavingFullscreen.current = true
      setBrowserFullscreen(false)
      void document.exitFullscreen().catch(() => {
        leavingFullscreen.current = false
        setBrowserFullscreen(true)
      })
      return
    }
    setBrowserFullscreen(true)
    void host.requestFullscreen().catch(() => {
      setBrowserFullscreen(false)
    })
  }

  const onClickCapture = (event: MouseEvent<HTMLDivElement>) => {
    if (!(event.target instanceof Element)) return
    if (!event.target.closest('button[data-name="fullscreen"]')) return
    toggleBrowserFullscreen()
  }

  const onKeyDownCapture = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key !== '0' || event.altKey || event.shiftKey) return
    if (!event.metaKey && !event.ctrlKey) return
    if (!(event.target instanceof HTMLTextAreaElement)) return
    event.preventDefault()
    toggleBrowserFullscreen()
  }

  return (
    <FixTabPanel showScrollProgress={false}>
      <section className={styles.page} aria-label={t('menu.editorMarkdown')}>
        <div
          ref={editorRef}
          className={styles.editor}
          data-color-mode={resolvedTheme}
          data-editor-fullscreen={browserFullscreen ? 'true' : undefined}
          onClickCapture={onClickCapture}
          onKeyDownCapture={onKeyDownCapture}
        >
          <MDEditor
            value={value}
            height="100%"
            preview="live"
            textareaProps={{ 'aria-label': t('menu.editorMarkdown') }}
            onChange={(next) => setValue(next ?? '')}
          />
        </div>
      </section>
    </FixTabPanel>
  )
}

export default MarkdownEditorPage
