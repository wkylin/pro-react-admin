import { expect, test } from '@playwright/test'

type ThemeAnimationTrace = {
  pseudoElement: string
  keyframes: unknown
}

function circles(keyframes: unknown) {
  return [...JSON.stringify(keyframes).matchAll(/circle\(([\d.]+)px at ([\d.]+)px ([\d.]+)px\)/g)].map((match) => ({
    radius: Number(match[1]),
    x: Number(match[2]),
    y: Number(match[3]),
  }))
}

declare global {
  interface Window {
    themeAnimationTrace: ThemeAnimationTrace[]
    themeTransitionStarts: number
    themeTransitionFinishes: number
    themeLastClick: { x: number; y: number } | undefined
  }
}

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('token', JSON.stringify({ token: 'admin@test.com' }))
    localStorage.setItem('user_role', 'super_admin')
    localStorage.setItem('i18nextLng', 'en')
    localStorage.setItem('pro-react-admin:default:theme', JSON.stringify({ themeMode: 'light' }))
    window.themeAnimationTrace = []
    window.themeTransitionStarts = 0
    window.themeTransitionFinishes = 0
    window.addEventListener(
      'click',
      (event) => {
        window.themeLastClick = { x: event.clientX, y: event.clientY }
      },
      true
    )

    const startTransition = document.startViewTransition?.bind(document)
    if (startTransition) {
      document.startViewTransition = ((...args: Parameters<Document['startViewTransition']>) => {
        window.themeTransitionStarts += 1
        const transition = startTransition(...args)
        void transition.finished.then(
          () => (window.themeTransitionFinishes += 1),
          () => (window.themeTransitionFinishes += 1)
        )
        return transition
      }) as Document['startViewTransition']
    }
    const animate = Element.prototype.animate
    Element.prototype.animate = function (...args: Parameters<Element['animate']>) {
      const options = args[1]
      if (options && typeof options === 'object' && options.pseudoElement?.startsWith('::view-transition-')) {
        window.themeAnimationTrace.push({ pseudoElement: options.pseudoElement, keyframes: args[0] })
      }
      return animate.apply(this, args)
    }
  })
})

test('radial theme animation follows the pointer into dark and the keyboard target back to light', async ({ page }) => {
  await page.goto('/#/patterns/basic-form')
  test.skip(
    !(await page.evaluate(() => typeof document.startViewTransition === 'function')),
    'View transitions unavailable'
  )
  const dark = page.getByRole('button', { name: 'Dark mode', exact: true })
  const box = await dark.boundingBox()
  expect(box).not.toBeNull()
  await dark.click({ position: { x: 4, y: 4 } })
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')
  await expect.poll(() => page.evaluate(() => window.themeAnimationTrace.length)).toBe(1)
  const darkTrace = await page.evaluate(() => window.themeAnimationTrace[0])
  expect(darkTrace.pseudoElement).toBe('::view-transition-new(root)')
  const darkCircles = circles(darkTrace.keyframes)
  expect(darkCircles).toHaveLength(2)
  expect(darkCircles[0].radius).toBe(0)
  expect(darkCircles[1].radius).toBeGreaterThan(0)
  const actualClick = await page.evaluate(() => window.themeLastClick)
  expect(darkCircles[0].x).toBe(actualClick?.x)
  expect(darkCircles[0].y).toBe(actualClick?.y)
  await expect.poll(() => page.evaluate(() => window.themeTransitionFinishes)).toBe(1)

  const light = page.getByRole('button', { name: 'Light mode', exact: true })
  const lightBox = await light.boundingBox()
  expect(lightBox).not.toBeNull()
  await light.focus()
  await page.keyboard.press('Enter')
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light')
  await expect.poll(() => page.evaluate(() => window.themeAnimationTrace.length)).toBe(2)
  const lightTrace = await page.evaluate(() => window.themeAnimationTrace[1])
  expect(lightTrace.pseudoElement).toBe('::view-transition-old(root)')
  const lightCircles = circles(lightTrace.keyframes)
  expect(lightCircles).toHaveLength(2)
  expect(lightCircles[0].radius).toBeGreaterThan(0)
  expect(lightCircles[1].radius).toBe(0)
  expect(Math.abs(lightCircles[0].x - (lightBox!.x + lightBox!.width / 2))).toBeLessThan(1)
  expect(Math.abs(lightCircles[0].y - (lightBox!.y + lightBox!.height / 2))).toBeLessThan(1)
})

test('reduced motion switches theme immediately without starting a view transition', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('/#/patterns/basic-form')
  await page.getByRole('button', { name: 'Dark mode', exact: true }).click()
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')
  await page.getByRole('button', { name: 'Light mode', exact: true }).click()
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light')
  expect(await page.evaluate(() => window.themeTransitionStarts)).toBe(0)
})

test('theme switching works when the View Transition API is unavailable', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(document, 'startViewTransition', { value: undefined, configurable: true })
  })
  await page.goto('/#/patterns/basic-form')
  await page.getByRole('button', { name: 'Dark mode', exact: true }).click()
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')
  await page.getByRole('button', { name: 'Light mode', exact: true }).click()
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light')
})

test('rapid opposite theme switches settle on the last choice', async ({ page }) => {
  await page.goto('/#/patterns/basic-form')
  await page.getByRole('button', { name: 'Dark mode', exact: true }).click()
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')
  await page.getByRole('button', { name: 'Light mode', exact: true }).click({ force: true })
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light')
  await expect(page.getByRole('button', { name: 'Dark mode', exact: true })).toHaveAttribute('aria-pressed', 'false')
})

test('two theme clicks in the same event loop settle back on the original theme', async ({ page }) => {
  await page.goto('/#/patterns/basic-form')
  test.skip(
    !(await page.evaluate(() => typeof document.startViewTransition === 'function')),
    'View transitions unavailable'
  )
  await page.getByRole('button', { name: 'Dark mode', exact: true }).evaluate((button: HTMLButtonElement) => {
    button.click()
    button.click()
  })
  await page.waitForFunction(
    () => window.themeTransitionStarts > 0 && window.themeTransitionFinishes >= window.themeTransitionStarts
  )
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light')
  await expect(page.getByRole('button', { name: 'Dark mode', exact: true })).toHaveAttribute('aria-pressed', 'false')
})
