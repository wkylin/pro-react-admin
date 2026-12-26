import { expect, test } from '@playwright/test'

test('public search uses the restricted visitor endpoint without an enterprise login', async ({ page }) => {
  test.skip(!process.env.REACT_APP_PUBLIC_TAVILY_ORIGIN, 'Requires a build with the public search origin configured')
  await page.addInitScript(() => {
    localStorage.setItem('token', JSON.stringify({ token: 'admin@test.com' }))
    localStorage.setItem('user_role', 'super_admin')
    localStorage.setItem('i18nextLng', 'en')
  })
  let loginRequests = 0
  let searchRequests = 0
  await page.route('**/api/auth/login', async (route) => {
    loginRequests += 1
    await route.abort()
  })
  await page.route('**/api/demo/tavily-search', async (route) => {
    if (route.request().method() === 'OPTIONS') {
      await route.fulfill({
        status: 204,
        headers: {
          'Access-Control-Allow-Origin': '*',
          'Access-Control-Allow-Headers': '*',
          'Access-Control-Allow-Methods': 'POST, OPTIONS',
        },
      })
      return
    }
    searchRequests += 1
    expect(route.request().headers().authorization).toBeUndefined()
    expect(route.request().headers()['x-tenant-id']).toBeUndefined()
    expect(route.request().postDataJSON()).toMatchObject({
      query: 'React',
      search_depth: 'basic',
      max_results: 5,
      include_raw_content: false,
      include_images: false,
    })
    await route.fulfill({
      headers: { 'Access-Control-Allow-Origin': '*' },
      json: { query: 'React', answer: 'A visitor result', results: [], images: [] },
    })
  })
  await page.goto('/#/ai-workbench')
  await expect(
    page.getByText(/Each IP can search 5 times per 10 minutes; the whole site can search 30 times per 24 hours/)
  ).toBeVisible()
  await expect(page.getByRole('combobox', { name: 'Search depth' })).toHaveCount(0)
  await page.getByRole('textbox', { name: 'Query' }).fill('React')
  await page.getByRole('button', { name: 'Run search' }).click()
  await expect(page.getByText('A visitor result')).toBeVisible()
  expect(searchRequests).toBe(1)
  expect(loginRequests).toBe(0)
})

for (const state of ['expired', 'revoked'] as const) {
  test(`a ${state} enterprise session uses visitor search without demo login`, async ({ page }) => {
    test.skip(!process.env.REACT_APP_PUBLIC_TAVILY_ORIGIN, 'Requires a public search build')
    await page.addInitScript((sessionState) => {
      localStorage.setItem('token', JSON.stringify({ token: 'admin@test.com' }))
      localStorage.setItem('user_role', 'super_admin')
      localStorage.setItem('i18nextLng', 'en')
      localStorage.setItem(
        'enterprise_session',
        JSON.stringify({
          token: 'a'.repeat(43),
          tenantId: 'alpha',
          expiresAt: Date.now() + (sessionState === 'expired' ? -1000 : 60000),
          user: { id: 'one', name: 'Test', email: 'test@example.com' },
        })
      )
    }, state)
    let loginRequests = 0
    await page.route('**/api/auth/login', async (route) => {
      loginRequests += 1
      await route.abort()
    })
    await page.route('**/api/ai/tavily-search', async (route) => {
      await route.fulfill({ status: 401, json: { error: 'session_revoked' } })
    })
    await page.route('**/api/demo/tavily-search', async (route) => {
      await route.fulfill({
        headers: { 'Access-Control-Allow-Origin': '*' },
        json: { query: 'React', answer: 'Guest result', results: [], images: [] },
      })
    })
    await page.goto('/#/ai-workbench')
    if (state === 'expired') {
      await expect(page).toHaveURL(/#\/signin/)
      expect(loginRequests).toBe(0)
      return
    }
    await page.getByRole('textbox', { name: 'Query' }).fill('React')
    await page.getByRole('button', { name: 'Run search' }).click()
    if (state === 'revoked') {
      await expect(
        page.getByText(/Each IP can search 5 times per 10 minutes; the whole site can search 30 times per 24 hours/)
      ).toBeVisible()
      await page.getByRole('button', { name: 'Run search' }).click()
    }
    await expect(page.getByText('Guest result')).toBeVisible()
    expect(loginRequests).toBe(0)
  })
}
