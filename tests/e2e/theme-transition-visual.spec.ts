import { expect, test, type Page } from '@playwright/test'
import sharp from 'sharp'

type Pixels = { data: Buffer; width: number; height: number; channels: number }
type Point = { x: number; y: number }

declare global {
  interface Window {
    radialVisualAnimation?: Animation
    radialVisualBeforeAnimation?: { pseudoElement: string; clipPath: string }
  }
}

async function pixels(page: Page): Promise<Pixels> {
  const { data, info } = await sharp(await page.screenshot({ animations: 'allow' }))
    .removeAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true })
  return { data, width: info.width, height: info.height, channels: info.channels }
}

function rgb(image: Pixels, { x, y }: Point) {
  const offset = (y * image.width + x) * image.channels
  return [image.data[offset], image.data[offset + 1], image.data[offset + 2]]
}

function difference(left: number[], right: number[]) {
  return Math.max(...left.map((value, index) => Math.abs(value - right[index])))
}

function uniform(image: Pixels, point: Point) {
  const color = rgb(image, point)
  return [-2, 0, 2].every((dx) =>
    [-2, 0, 2].every((dy) => difference(color, rgb(image, { x: point.x + dx, y: point.y + dy })) < 5)
  )
}

// Select stable, visibly different surfaces in both halves of the wipe, away from text and edges.
function samplePoints(light: Pixels, dark: Pixels, origin: Point) {
  const radius = Math.hypot(Math.max(origin.x, light.width - origin.x), Math.max(origin.y, light.height - origin.y))
  const inside: Point[] = []
  const outside: Point[] = []
  for (let y = 12; y < light.height - 12; y += 13) {
    for (let x = 12; x < light.width - 12; x += 13) {
      const point = { x, y }
      const distance = Math.hypot(x - origin.x, y - origin.y) / radius
      if (distance > 0.25 && distance < 0.75) continue
      if (difference(rgb(light, point), rgb(dark, point)) < 60 || !uniform(light, point) || !uniform(dark, point))
        continue
      const candidates = distance <= 0.25 ? inside : outside
      if (candidates.length < 3 && candidates.every((candidate) => Math.hypot(candidate.x - x, candidate.y - y) > 35))
        candidates.push(point)
    }
  }
  expect(inside.length, 'stable pixels inside the radial wipe').toBeGreaterThanOrEqual(3)
  expect(outside.length, 'stable pixels outside the radial wipe').toBeGreaterThanOrEqual(3)
  return { inside, outside }
}

function expectMatches(actual: Pixels, baseline: Pixels, points: Point[], label: string) {
  for (const point of points)
    expect(
      difference(rgb(actual, point), rgb(baseline, point)),
      `${label} at ${point.x},${point.y}`
    ).toBeLessThanOrEqual(20)
}

async function setProgress(page: Page, desired: number) {
  await page.evaluate(async (progress) => {
    const animation = window.radialVisualAnimation!
    const timing = animation.effect!.getComputedTiming()
    const duration = Number(timing.duration)
    let low = 0
    let high = duration
    // Find an animation time for the requested eased progress, without changing production easing.
    for (let index = 0; index < 24; index++) {
      const time = (low + high) / 2
      animation.currentTime = time
      if ((animation.effect!.getComputedTiming().progress ?? 0) < progress) low = time
      else high = time
    }
    animation.currentTime = (low + high) / 2
    await new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve())))
  }, desired)
}

async function finish(page: Page) {
  await page.evaluate(async () => {
    const animation = window.radialVisualAnimation!
    animation.finish()
    await animation.finished
    await new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve())))
  })
  await expect(page.locator('html')).not.toHaveAttribute('data-theme-radial')
}

test('radial theme snapshots remain stable at the beginning, midpoint and finish in both directions', async ({
  page,
}) => {
  await page.addInitScript(() => {
    localStorage.setItem('token', JSON.stringify({ token: 'admin@test.com' }))
    localStorage.setItem('user_role', 'super_admin')
    localStorage.setItem('i18nextLng', 'en')
    localStorage.setItem('pro-react-admin:default:theme', JSON.stringify({ themeMode: 'light' }))
    const startTransition = document.startViewTransition?.bind(document)
    if (startTransition) {
      document.startViewTransition = ((...args: Parameters<Document['startViewTransition']>) => {
        const transition = startTransition(...args)
        // Observe the pseudo-element before the app's ready callback starts the animation.
        void transition.ready.then(
          () => {
            const root = document.documentElement
            const pseudoElement =
              root.dataset.themeRadial === 'dark' ? '::view-transition-new(root)' : '::view-transition-old(root)'
            window.radialVisualBeforeAnimation = {
              pseudoElement,
              clipPath: getComputedStyle(root, pseudoElement).clipPath,
            }
          },
          () => {}
        )
        return transition
      }) as Document['startViewTransition']
    }
    const animate = Element.prototype.animate
    Element.prototype.animate = function (...args: Parameters<Element['animate']>) {
      const animation = animate.apply(this, args)
      const options = args[1]
      if (options && typeof options === 'object' && options.pseudoElement?.startsWith('::view-transition-')) {
        animation.pause()
        animation.currentTime = 0
        window.radialVisualAnimation = animation
      }
      return animation
    }
  })
  await page.goto('/#/patterns/basic-form')
  test.skip(
    !(await page.evaluate(() => typeof document.startViewTransition === 'function')),
    'View transitions unavailable'
  )
  await expect(page.getByRole('textbox', { name: /Request title/ })).toBeVisible()
  await page.evaluate(() => document.fonts.ready)
  await expect(page.locator('html')).not.toHaveAttribute('data-theme-switching')
  const light = await pixels(page)
  const darkButton = page.getByRole('button', { name: 'Dark mode', exact: true })
  const box = await darkButton.boundingBox()
  expect(box).not.toBeNull()
  const origin = { x: box!.x + box!.width / 2, y: box!.y + box!.height / 2 }

  await darkButton.click()
  await expect.poll(() => page.evaluate(() => Boolean(window.radialVisualAnimation))).toBe(true)
  const darkInitialClip = await page.evaluate(() => window.radialVisualBeforeAnimation)
  expect(darkInitialClip?.pseudoElement).toBe('::view-transition-new(root)')
  expect(darkInitialClip?.clipPath).toMatch(/^circle\(0px at /)
  await setProgress(page, 0)
  const darkStart = await pixels(page)
  await setProgress(page, 0.5)
  const darkMid = await pixels(page)
  await setProgress(page, 0.999)
  const darkEnd = await pixels(page)
  await finish(page)
  const dark = await pixels(page)
  const points = samplePoints(light, dark, origin)
  const all = [...points.inside, ...points.outside]
  expectMatches(darkStart, light, all, 'light to dark first frame')
  expectMatches(darkMid, dark, points.inside, 'light to dark midpoint inside')
  expectMatches(darkMid, light, points.outside, 'light to dark midpoint outside')
  expectMatches(darkEnd, dark, all, 'light to dark last frame')

  await page.evaluate(() => {
    window.radialVisualAnimation = undefined
  })
  await page.getByRole('button', { name: 'Light mode', exact: true }).click()
  await expect.poll(() => page.evaluate(() => Boolean(window.radialVisualAnimation))).toBe(true)
  const lightInitialClip = await page.evaluate(() => window.radialVisualBeforeAnimation)
  expect(lightInitialClip?.pseudoElement).toBe('::view-transition-old(root)')
  expect(lightInitialClip?.clipPath).toMatch(/^circle\([1-9]/)
  await setProgress(page, 0)
  const lightStart = await pixels(page)
  await setProgress(page, 0.5)
  const lightMid = await pixels(page)
  await setProgress(page, 0.999)
  const lightEnd = await pixels(page)
  await finish(page)
  const lightAfter = await pixels(page)
  expectMatches(lightStart, dark, all, 'dark to light first frame')
  expectMatches(lightMid, dark, points.inside, 'dark to light midpoint inside')
  expectMatches(lightMid, light, points.outside, 'dark to light midpoint outside')
  expectMatches(lightEnd, light, all, 'dark to light last frame')
  expectMatches(lightAfter, light, all, 'dark to light after cleanup')

  // Exercise cached theme styles repeatedly before inspecting the fifth dark snapshot.
  for (let round = 0; round < 3; round++) {
    for (const mode of ['dark', 'light'] as const) {
      await page.evaluate(() => {
        window.radialVisualAnimation = undefined
      })
      await page.getByRole('button', { name: mode === 'dark' ? 'Dark mode' : 'Light mode', exact: true }).click()
      await expect.poll(() => page.evaluate(() => Boolean(window.radialVisualAnimation))).toBe(true)
      await finish(page)
      await expect(page.locator('html')).toHaveAttribute('data-theme', mode)
    }
  }
  await page.evaluate(() => {
    window.radialVisualAnimation = undefined
  })
  await page.getByRole('button', { name: 'Dark mode', exact: true }).click()
  await expect.poll(() => page.evaluate(() => Boolean(window.radialVisualAnimation))).toBe(true)
  await setProgress(page, 0.5)
  const repeatedMid = await pixels(page)
  expectMatches(repeatedMid, dark, points.inside, 'fifth light to dark midpoint inside')
  expectMatches(repeatedMid, light, points.outside, 'fifth light to dark midpoint outside')
  await finish(page)
})
