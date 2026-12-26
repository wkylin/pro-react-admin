import { expect, test } from '@playwright/test'
import { expectPageLoading, holdLazyScripts } from './fixtures/pageLoading'

for (const { mode, width, height } of [
  { mode: 'light', width: 1280, height: 844 },
  { mode: 'dark', width: 390, height: 844 },
  { mode: 'light', width: 640, height: 360 },
] as const) {
  test(`showcase lazy route displays its page loading state in ${mode} at ${width}x${height}`, async ({ page }) => {
    await page.setViewportSize({ width, height })
    await page.addInitScript((themeMode) => {
      localStorage.setItem('token', JSON.stringify({ token: 'admin@test.com' }))
      localStorage.setItem('user_role', 'super_admin')
      localStorage.setItem('i18nextLng', 'en')
      localStorage.setItem('pro-react-admin:default:theme', JSON.stringify({ themeMode }))
    }, mode)
    await page.goto('/#/')
    await expect(page.getByRole('heading', { name: 'Pro React Admin', level: 1 })).toBeVisible()
    await expect(page.locator('html')).toHaveAttribute('data-theme', mode)

    const held = await holdLazyScripts(page)
    try {
      await page.evaluate(() => {
        window.location.hash = '#/profile'
      })
      const loading = await expectPageLoading(page, held)
      held.release()
      await expect(page.getByRole('heading', { name: 'Profile', exact: true })).toBeVisible()
      await expect(loading).toHaveCount(0)
    } finally {
      held.release()
    }
  })
}
