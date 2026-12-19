import { useState } from 'react'
import { Segmented } from 'antd'
import { FixTabPanel } from '@pro-react-admin/business-ui'
import { useProThemeContext } from '@theme/hooks'
import { useTranslation } from 'react-i18next'
import MonacoCodeEditor from './MonacoCodeEditor'
import styles from '../editorPage.module.less'

const languages = [
  { value: 'typescript', label: 'TypeScript' },
  { value: 'javascript', label: 'JavaScript' },
  { value: 'json', label: 'JSON' },
  { value: 'html', label: 'HTML' },
  { value: 'css', label: 'CSS' },
  { value: 'markdown', label: 'Markdown' },
] as const

type EditorLanguage = (typeof languages)[number]['value']

const samples: Record<EditorLanguage, string> = {
  typescript: `function greet(name: string) {\n  return \`Hello, \${name}\`\n}\n\ngreet('Monaco')\n`,
  javascript: `function greet(name) {\n  return \`Hello, \${name}\`\n}\n\ngreet('Monaco')\n`,
  json: `{\n  "editor": "monaco",\n  "bundlers": ["webpack", "vite"]\n}\n`,
  html: `<main>\n  <h1>Monaco Editor</h1>\n</main>\n`,
  css: `main {\n  color: #1677ff;\n}\n`,
  markdown: `# Monaco\n\n- Webpack\n- Vite\n`,
}

const MonacoEditorPage = () => {
  const { resolvedTheme } = useProThemeContext()
  const { t } = useTranslation()
  const [language, setLanguage] = useState<EditorLanguage>('typescript')

  return (
    <FixTabPanel showScrollProgress={false}>
      <section className={styles.page} aria-label={t('menu.editorMonaco')}>
        <Segmented
          aria-label={t('menu.editorLanguage')}
          value={language}
          options={languages.map((item) => ({ label: item.label, value: item.value }))}
          onChange={(next) => setLanguage(next)}
        />
        <div className={styles.editor}>
          <MonacoCodeEditor
            key={language}
            value={samples[language]}
            language={language}
            theme={resolvedTheme}
            ariaLabel={t('menu.editorMonaco')}
          />
        </div>
      </section>
    </FixTabPanel>
  )
}

export default MonacoEditorPage
