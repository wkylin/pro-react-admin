import { FixTabPanel } from '@pro-react-admin/business-ui'
import ProMdxEditor from '@wui/editor/MdxEditor'
import { useProThemeContext } from '@theme/hooks'
import { useTranslation } from 'react-i18next'
import styles from './index.module.less'

const RichTextEditor = () => {
  const { resolvedTheme, updateSettings } = useProThemeContext()
  const { t } = useTranslation()
  return (
    <FixTabPanel showScrollProgress={false}>
      <section className={styles.page} aria-label={t('menu.editorTiptap')}>
        <ProMdxEditor
          title={t('menu.editorTiptap')}
          theme={resolvedTheme}
          onThemeChange={(themeMode, origin) => updateSettings({ themeMode }, { origin })}
        />
      </section>
    </FixTabPanel>
  )
}

export default RichTextEditor
