import { expect, test, type Page } from '@playwright/test'
import { expectPageLoading, holdLazyScripts } from './fixtures/pageLoading'

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('i18nextLng', 'en'))
})
async function fillCredential(page: Page, label: 'Tenant ID' | 'Email' | 'Password', value: string) {
  const input = page.getByLabel(label, { exact: true })
  await input.click()
  await input.fill(value)
}
async function signIn(page: Page, tenant = 'alpha') {
  await page.goto('/#/signin')
  await fillCredential(page, 'Tenant ID', tenant)
  await fillCredential(page, 'Email', 'admin@example.com')
  await fillCredential(page, 'Password', 'Browser-test-password-42')
  await page.getByRole('button', { name: 'Sign in', exact: true }).click()
  await expect(page).toHaveURL(/#\/$/)
}
async function signOut(page: Page) {
  await page.getByRole('button', { name: 'Admin alpha', exact: true }).click()
  await page.getByRole('menuitem', { name: /Sign out|Logout|Log out|退出/ }).click()
  await expect(page.getByRole('heading', { name: 'Sign in to your workspace' })).toBeVisible()
}

test('enterprise sign-in exposes a named main landmark, page heading, and labeled fields', async ({ page }) => {
  await page.goto('/#/signin')
  await expect(page.getByRole('main', { name: 'Sign in to your workspace' })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Sign in to your workspace', exact: true, level: 1 })).toBeVisible()
  await expect(page.getByLabel('Tenant ID', { exact: true })).toBeVisible()
  await expect(page.getByLabel('Email', { exact: true })).toBeVisible()
  await expect(page.getByLabel('Password', { exact: true })).toBeVisible()
})

test('notifications center opens from the workspace header and lazy detail route', async ({ page }) => {
  await signIn(page)
  await page.getByRole('button', { name: 'Notifications', exact: true }).click()
  const drawer = page.getByRole('dialog')
  await expect(drawer).toBeVisible()
  await drawer.getByText('CI notification', { exact: true }).click()
  await expect(page).toHaveURL(/#\/notification\/ci-notification-alpha$/)
  const detail = page.getByRole('tabpanel', { name: 'Notification details', exact: true })
  await expect(detail.getByText('Browser fixture notification details.', { exact: true })).toBeVisible()
  await detail.getByRole('button', { name: 'Back to notification center', exact: true }).click()
  await expect(page).toHaveURL(/#\/notifications$/)
  await expect(page.getByRole('heading', { name: 'Notification center', exact: true })).toBeVisible()
})

test('enterprise notification route shows a page loading state until its lazy chunk is ready', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await signIn(page)
  await expect(page.getByRole('heading', { name: 'Workspace', exact: true })).toBeVisible()
  const held = await holdLazyScripts(page)
  try {
    await page.evaluate(() => {
      window.location.hash = '#/notifications'
    })
    const loading = await expectPageLoading(page, held)
    held.release()
    await expect(page.getByRole('heading', { name: 'Notification center', exact: true })).toBeVisible()
    await expect(loading).toHaveCount(0)
  } finally {
    held.release()
  }
})

test(
  'real user creation remains disabled for independent review and survives a reload with server audit',
  { tag: '@cross-browser' },
  async ({ page }) => {
    await signIn(page)
    await page.goto('/#/administration/users')
    await expect(page.getByRole('heading', { name: 'Users', exact: true })).toBeVisible()
    await page.getByRole('button', { name: 'Add user', exact: true }).click()
    const dialog = page.getByRole('dialog', { name: 'Add user' }),
      address = `browser-${test.info().project.name}-${test.info().testId}-${test.info().repeatEachIndex}@example.com`
    await dialog.getByLabel('Name', { exact: true }).fill('Persistent browser member')
    await dialog.getByLabel('Email', { exact: true }).fill(address)
    await dialog.getByLabel('Password', { exact: true }).fill('Member-password-42')
    const role = dialog.getByRole('combobox', { name: /Role/ })
    await role.click()
    await role.fill('tenant-admin')
    await expect(page.getByRole('option')).toHaveCount(1)
    await role.press('ArrowDown')
    await role.press('Enter')
    const creationResponse = page.waitForResponse(
      (response) => response.request().method() === 'POST' && new URL(response.url()).pathname === '/api/admin/users'
    )
    await dialog.getByRole('button', { name: 'Save changes', exact: true }).click()
    const creation = await creationResponse
    expect(creation.status()).toBe(201)
    const createdUser = (await creation.json()) as { id: string }
    expect(createdUser.id).toBeTruthy()
    await expect(dialog).toBeHidden()
    const preview = page.getByRole('dialog', { name: 'Preview access change' })
    await expect(preview).toBeVisible()
    await preview.getByRole('textbox', { name: 'Reason for request' }).fill('Grant workspace access')
    await preview.getByRole('button', { name: 'Submit for review' }).click()
    await expect(preview).toBeHidden()
    // Repetitions share a database; find the new user even when it is on a later page.
    const search = page
      .getByRole('searchbox', { name: 'Search records' })
      .or(page.getByRole('textbox', { name: 'Search records' }))
    await search.fill(address)
    await search.press('Enter')
    await expect(page.getByRole('row').filter({ hasText: address })).toContainText('Disabled')
    await page.reload()
    await expect(page.getByRole('heading', { name: 'Users', exact: true })).toBeVisible()
    await search.fill(address)
    await search.press('Enter')
    await expect(page.getByRole('row').filter({ hasText: address })).toContainText('Disabled')
    await page.getByRole('menuitem', { name: 'Audit log', exact: true }).click()
    await expect(
      page
        .getByRole('row')
        .filter({ hasText: 'users' })
        .filter({ hasText: createdUser.id })
        .filter({ hasText: 'Create' })
    ).toBeVisible()
  }
)
test('sales persists customer, follow-up, opportunity stages, and workspace metrics', async ({ page }) => {
  const run = test.info().repeatEachIndex + 1
  const company = `Northstar Systems ${run}`
  const customerEmail = `jules-${test.info().testId}-${run}@northstar.example`
  const opportunityTitle = `Annual platform agreement ${run}`
  await signIn(page)
  await expect(page.getByRole('heading', { name: 'Workspace', exact: true })).toBeVisible()
  await expect(page.getByText('Open opportunities', { exact: true })).toBeVisible()
  await page.goto('/#/sales/customers')
  await expect(page.getByRole('heading', { name: 'Customers', exact: true })).toBeVisible()
  await page.getByRole('button', { name: /New customer$/ }).click()
  const customerForm = page.getByRole('dialog', { name: 'New customer' })
  await customerForm.getByLabel('Company').fill(company)
  await customerForm.getByLabel('Contact').fill('Jules Parker')
  await customerForm.getByLabel('Email').fill(customerEmail)
  await customerForm.getByRole('button', { name: 'Save', exact: true }).click()
  await expect(customerForm).toBeHidden()
  await page.getByRole('link', { name: company, exact: true }).click()
  await expect(page.getByRole('heading', { name: company, exact: true })).toBeVisible()
  await page.getByRole('button', { name: /Record follow-up$/ }).click()
  const followUpForm = page.getByRole('dialog', { name: 'Record follow-up' })
  await followUpForm.getByLabel('Conversation notes').fill('Reviewed the annual service requirements.')
  await followUpForm.getByRole('button', { name: 'Save', exact: true }).click()
  await expect(page.getByText('Reviewed the annual service requirements.')).toBeVisible()
  await page.getByRole('button', { name: /New opportunity$/ }).click()
  const opportunityForm = page.getByRole('dialog', { name: 'New opportunity' })
  await opportunityForm.getByLabel('Opportunity title').fill(opportunityTitle)
  await opportunityForm.getByLabel('Amount (CNY)').fill('125000')
  await opportunityForm.getByLabel('Expected close date').fill('2027-06-30')
  await opportunityForm.getByRole('button', { name: 'Save', exact: true }).click()
  await expect(page.getByText(opportunityTitle, { exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'Prepare proposal', exact: true }).click()
  const opportunityRow = page.getByRole('row').filter({ hasText: opportunityTitle })
  const negotiate = page.getByRole('button', { name: 'Start negotiation', exact: true })
  await expect(negotiate).toBeEnabled()
  await negotiate.click()
  await expect(opportunityRow).toContainText('Negotiation')
  const markWon = opportunityRow.getByRole('button', { name: 'Mark won', exact: true })
  await expect(markWon).toBeEnabled()
  await expect(markWon).toBeEnabled()
  await markWon.click()
  const winDialog = page.getByRole('dialog', { name: 'Mark won' })
  await winDialog.getByRole('button', { name: 'Mark won', exact: true }).click()
  await expect(page.getByText('Won', { exact: true })).toBeVisible()
  await page.goto('/#/')
  const totalWon = new Intl.NumberFormat('en', { style: 'currency', currency: 'CNY' }).format(125_000 * run)
  await expect(page.getByRole('link', { name: /Won revenue/ })).toContainText(totalWon)
  await page.reload()
  await page.goto('/#/sales/customers')
  await expect(page.getByRole('link', { name: company, exact: true })).toBeVisible()
})

test(
  'logout and another tenant login clear cached data and previously opened tabs',
  { tag: '@cross-browser' },
  async ({ page, request }) => {
    await signIn(page)
    await page.goto('/#/administration/users')
    await expect(page.getByRole('row').filter({ hasText: 'Admin alpha' })).toBeVisible()
    const oldSession = await page.evaluate(() => JSON.parse(localStorage.getItem('enterprise_session') || '{}'))
    expect(oldSession.token).toBeUndefined()
    const oldCookie = (await page.context().cookies()).find((cookie) => cookie.name === 'enterprise_session')
    expect(oldCookie?.value).toBeTruthy()
    await signOut(page)
    await signIn(page, 'beta')
    await expect(page.getByRole('tab', { name: 'Users', exact: true })).toHaveCount(0)
    await page.goto('/#/administration/users')
    await expect(page.getByRole('row').filter({ hasText: 'Admin beta' })).toBeVisible()
    await expect(page.getByRole('row').filter({ hasText: 'Admin alpha' })).toHaveCount(0)
    // The browser's request context shares its cookie jar; use the independent
    // fixture so the new beta cookie cannot replace the revoked alpha cookie.
    const response = await request.get('/api/auth/session', {
      headers: { Cookie: `enterprise_session=${oldCookie!.value}` },
    })
    expect(response.status()).toBe(401)
  }
)

test(
  'failed logout clears local state across tabs and warns that the server session may remain active',
  { tag: '@cross-browser' },
  async ({ page, request }) => {
    await signIn(page)
    const oldCookie = (await page.context().cookies()).find((cookie) => cookie.name === 'enterprise_session')
    expect(oldCookie?.value).toBeTruthy()
    const peer = await page.context().newPage()
    try {
      await peer.goto('/#/administration/users')
      await expect(peer.getByRole('heading', { name: 'Users', exact: true })).toBeVisible()
      const failLogout = async (route: import('@playwright/test').Route) => {
        if (route.request().method() === 'DELETE') await route.fulfill({ status: 503, body: 'Unavailable' })
        else await route.continue()
      }
      await page.route('**/api/auth/session**', failLogout)
      await signOut(page)
      const warning = /local session was cleared, but the server session may still be active/i
      await expect(page.getByRole('main').getByRole('alert').filter({ hasText: warning })).toBeVisible()
      await expect(peer.getByRole('heading', { name: 'Sign in to your workspace' })).toBeVisible()
      expect(await page.evaluate(() => localStorage.getItem('enterprise_session'))).toBeNull()
      expect(await page.evaluate(() => localStorage.getItem('enterprise_csrf'))).toBeNull()
      expect(await peer.evaluate(() => sessionStorage.getItem('enterprise_csrf'))).toBeNull()
      expect(await page.evaluate(() => localStorage.getItem('enterprise_logout_unconfirmed'))).toBeTruthy()

      // The failure cannot revoke the HttpOnly cookie on the server.
      const response = await request.get('/api/auth/session', {
        headers: { Cookie: `enterprise_session=${oldCookie!.value}` },
      })
      expect(response.status()).toBe(200)
      await page.unroute('**/api/auth/session**', failLogout)
      await page.reload()
      await expect(page.getByRole('heading', { name: 'Sign in to your workspace' })).toBeVisible()
      await expect(page.getByRole('main').getByRole('alert').filter({ hasText: warning })).toBeVisible()
      await signIn(page)
      expect(await page.evaluate(() => localStorage.getItem('enterprise_logout_unconfirmed'))).toBeNull()
    } finally {
      await peer.close()
    }
  }
)

test(
  'invalid credentials preserve the form and never create a browser session',
  { tag: '@cross-browser' },
  async ({ page }) => {
    await page.goto('/#/signin')
    await fillCredential(page, 'Tenant ID', 'alpha')
    await fillCredential(page, 'Email', 'admin@example.com')
    await fillCredential(page, 'Password', 'Incorrect-password-42')
    await page.getByRole('button', { name: 'Sign in', exact: true }).click()
    await expect(page.getByRole('alert')).toContainText('Check your tenant, email and password.')
    await expect(page.getByLabel('Tenant ID')).toHaveValue('alpha')
    expect(await page.evaluate(() => localStorage.getItem('enterprise_session'))).toBeNull()
  }
)
