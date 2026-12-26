import { expect, test } from '@playwright/test'

test.use({ serviceWorkers: 'block' })

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('token', JSON.stringify({ token: 'admin@test.com' }))
    localStorage.setItem('i18nextLng', 'en')
    localStorage.removeItem('global_search_recent_v1')
  })
})

test('closing the loading dialog does not reopen it when the search chunk arrives', async ({ page }) => {
  test.skip(process.env.BUILD_TOOL !== 'vite', 'Vite asset interception')
  let release = () => {}
  const blocked = new Promise<void>((resolve) => {
    release = resolve
  })
  let requested = false
  await page.route(/\/assets\/GlobalSearch-[^/]+\.js$/, async (route) => {
    requested = true
    await blocked
    await route.continue()
  })
  try {
    await page.goto('/#/')
    await page.getByRole('button', { name: 'Global menu search (Ctrl+K)' }).click()
    await expect.poll(() => requested).toBe(true)
    await expect(page.getByLabel('Loading menu search…')).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(page.getByRole('dialog')).not.toBeVisible()
    const response = page.waitForResponse(/\/assets\/GlobalSearch-[^/]+\.js$/)
    release()
    await response
    await expect(page.getByRole('dialog')).not.toBeVisible()
    await page.getByRole('button', { name: 'Global menu search (Ctrl+K)' }).click()
    await expect(page.getByPlaceholder('Search menus by name, Chinese pinyin, or English')).toBeFocused()
  } finally {
    release()
  }
})

test('a failed search chunk leaves the page usable and provides a clear recovery action', async ({ page }) => {
  test.skip(process.env.BUILD_TOOL !== 'vite', 'Vite asset interception')
  await page.route(/\/assets\/GlobalSearch-[^/]+\.js$/, (route) => route.abort('failed'))
  await page.goto('/#/')
  await page.getByRole('button', { name: 'Global menu search (Ctrl+K)' }).click()
  await expect(page.getByRole('alert')).toContainText('Check your connection and refresh the page.')
  await page.keyboard.press('Escape')
  await expect(page.getByRole('dialog')).not.toBeVisible()
  await expect(page.getByRole('button', { name: 'Global menu search (Ctrl+K)' })).toBeVisible()
  await page.getByRole('button', { name: 'Global menu search (Ctrl+K)' }).click()
  await expect(page.getByRole('alert')).toContainText('Check your connection and refresh the page.')
})

test('a failed Webpack search chunk does not take down the application', async ({ page }) => {
  test.skip(process.env.BUILD_TOOL === 'vite', 'Webpack asset interception')
  await page.goto('/#/')
  await expect(page.getByRole('button', { name: 'Global menu search (Ctrl+K)' })).toBeVisible()
  await page.route(/\/static\/js\/[^/]+\.js$/, (route) => route.abort('failed'))
  await page.getByRole('button', { name: 'Global menu search (Ctrl+K)' }).click()
  await expect(page.getByRole('alert')).toContainText('Check your connection and refresh the page.')
  await page.keyboard.press('Escape')
  await expect(page.getByRole('dialog')).not.toBeVisible()
  await expect(page.getByRole('button', { name: 'Global menu search (Ctrl+K)' })).toBeVisible()
})

test('search loads on first shortcut, focuses the input and keeps recent navigation on reopening', async ({ page }) => {
  const searchRequests: string[] = []
  page.on('request', (request) => {
    if (/\/assets\/GlobalSearch-[^/]+\.js$/.test(request.url())) searchRequests.push(request.url())
  })
  await page.goto('/#/')
  await expect(page.getByRole('button', { name: 'Global menu search (Ctrl+K)' })).toBeVisible()
  if (process.env.BUILD_TOOL === 'vite') expect(searchRequests).toHaveLength(0)
  await page.keyboard.press('ControlOrMeta+k')
  const input = page.getByPlaceholder('Search menus by name, Chinese pinyin, or English')
  await expect(input).toBeVisible()
  await expect(input).toBeFocused()
  if (process.env.BUILD_TOOL === 'vite') expect(searchRequests).toHaveLength(1)
  await input.fill('Basic form')
  const result = page
    .getByRole('dialog')
    .getByRole('button', { name: /Basic form/ })
    .first()
  await expect(result).toBeVisible()
  await result.click()
  await expect(page).toHaveURL(/#\/patterns\/basic-form$/)
  await page.getByRole('button', { name: 'Global menu search (Ctrl+K)' }).click()
  await expect(input).toBeVisible()
  await expect(input).toHaveValue('')
  await expect(input).toBeFocused()
  await expect(
    page
      .getByRole('dialog')
      .getByRole('button', { name: /Basic form/ })
      .first()
  ).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(input).not.toBeVisible()
  if (process.env.BUILD_TOOL === 'vite') expect(searchRequests).toHaveLength(1)
})
