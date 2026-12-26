import { expect, type Page } from '@playwright/test'

/** Keep dynamically requested scripts pending until the loading state has been observed. */
export async function holdLazyScripts(page: Page) {
  let release!: () => void
  let requested = 0
  const gate = new Promise<void>((resolve) => {
    release = resolve
  })
  await page.route(/\.(?:m?js)(?:\?.*)?$/, async (route) => {
    if (route.request().resourceType() !== 'script') return route.continue()
    requested += 1
    await gate
    await route.continue().catch(() => {})
  })
  return { release, requested: () => requested }
}

export async function expectPageLoading(page: Page, held: { requested: () => number }) {
  await expect.poll(held.requested).toBeGreaterThan(0)
  const loading = page.locator('[data-page-loading]:visible')
  await expect(loading).toHaveCount(1)
  await expect(loading).toHaveAttribute('role', 'status')
  await expect(loading).toContainText('Preparing page')
  expect(
    await loading.evaluate((element) => {
      const bounds = element.getBoundingClientRect()
      return bounds.left >= 0 && bounds.right <= window.innerWidth && element.scrollWidth <= element.clientWidth + 1
    })
  ).toBe(true)
  // The panel clips overflow: check the artwork and label themselves,
  // including at short landscape heights, rather than only the outer container.
  for (const element of [loading.locator('img'), loading.getByText('Preparing page…')]) {
    await expect(element).toBeVisible()
    expect(
      await element.evaluate((node) => {
        const bounds = node.getBoundingClientRect()
        const panel = node.closest('.layout-tabpanel')?.getBoundingClientRect()
        return (
          !!panel &&
          bounds.width > 0 &&
          bounds.height > 0 &&
          bounds.top >= Math.max(0, panel.top) &&
          bounds.bottom <= Math.min(window.innerHeight, panel.bottom) &&
          bounds.left >= Math.max(0, panel.left) &&
          bounds.right <= Math.min(window.innerWidth, panel.right)
        )
      })
    ).toBe(true)
  }
  return loading
}
