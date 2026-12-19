import { FixTabPanel } from '@pro-react-admin/business-ui'
import SandpackBasic from '@wui/editor/SandpackBasic'
import { useProThemeContext } from '@theme/hooks'
import { useTranslation } from 'react-i18next'
import styles from '../editorPage.module.less'

const files = {
  '/App.js': `export default function App() {
  return <h1>Hello Sandpack</h1>
}
`,
}

const SandpackEditorPage = () => {
  const { resolvedTheme } = useProThemeContext()
  const { t } = useTranslation()

  return (
    <FixTabPanel showScrollProgress={false}>
      <section className={styles.page} aria-label={t('menu.editorSandpack')}>
        <div className={styles.editor}>
          <SandpackBasic
            template="react"
            theme={resolvedTheme}
            files={files}
            options={{ showNavigator: true, editorHeight: '100%' }}
          />
        </div>
      </section>
    </FixTabPanel>
  )
}

export default SandpackEditorPage
