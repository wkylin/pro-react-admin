import { expect, test } from '@playwright/test'

// Opt-in local integration run only. The caller supplies an existing, disposable
// non-draft requirement and credentials; this test does not change business records.
const baseURL = process.env.MFE_LIVE_URL
const tenantId = process.env.MFE_LIVE_TENANT
const email = process.env.MFE_LIVE_EMAIL
const password = process.env.MFE_LIVE_PASSWORD
const requirementId = process.env.MFE_LIVE_REQUIREMENT_ID

test('enterprise login restores the Shell and navigates from A to B', async ({ page }) => {
  test.skip(!baseURL || !tenantId || !email || !password || !requirementId, 'Live enterprise fixture not configured')
  await page.addInitScript(() => localStorage.setItem('i18nextLng', 'en'))
  await page.goto(`${baseURL}/#/signin`)
  for (const [label, value] of [
    ['Tenant ID', tenantId!],
    ['Email', email!],
    ['Password', password!],
  ]) {
    const input = page.getByLabel(label, { exact: true })
    await input.click()
    await input.fill(value)
  }
  await page.getByRole('button', { name: 'Sign in', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'One workspace, three independent applications' })).toBeVisible()
  const response = await page.request.get(
    `${baseURL}/api/admin/mfe-workflow/requirements/${encodeURIComponent(requirementId!)}`
  )
  expect(response.ok()).toBeTruthy()
  const requirement = await response.json()
  expect(['ready', 'in_test', 'passed', 'failed']).toContain(requirement.status)
  await page.goto(`${baseURL}/#/projectA/requirements/${encodeURIComponent(requirementId!)}`)
  await page.getByRole('button', { name: 'Send to testing' }).click()
  await expect(page).toHaveURL(/#\/projectB\/tasks\/new\?requirementId=/)
  await expect(page.getByRole('heading', { name: 'Testing and quality' })).toBeVisible()
  await expect(page.getByLabel('Task title')).toBeVisible()
})
