import { render, screen } from '@testing-library/react'
import { createInstance } from 'i18next'
import { I18nextProvider, initReactI18next } from 'react-i18next'
import en from '../../../../i18n/src/locales/en/translation'
import zh from '../../../../i18n/src/locales/zh/translation'

jest.doMock('../../assets/images/pro-logo.png', () => 'logo.png')
const { default: PageLoading } = require('./index') as typeof import('./index')

test.each([
  ['zh', '正在准备页面…'],
  ['en', 'Preparing page…'],
])('announces the page loading state in %s', async (language, message) => {
  const i18n = createInstance()
  await i18n.use(initReactI18next).init({
    lng: language,
    resources: { zh: { translation: zh }, en: { translation: en } },
    interpolation: { escapeValue: false },
  })
  render(
    <I18nextProvider i18n={i18n}>
      <PageLoading />
    </I18nextProvider>
  )
  expect(screen.getByRole('status')).toHaveTextContent(message)
  expect(screen.getByRole('status')).toHaveAttribute('data-page-loading')
})
