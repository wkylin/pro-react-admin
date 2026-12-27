import { test, expect, type Page } from '@playwright/test'

async function openShelf(page: Page) {
  await page.addInitScript(() => {
    localStorage.setItem('token', JSON.stringify({ token: 'admin@test.com' }))
    localStorage.setItem('i18nextLng', 'zh')
  })
  await page.goto('/#/reading')
  await expect(page.getByRole('heading', { name: '把故事， 握在手里。' })).toBeVisible()
}

const visiblePage = (page: Page) => page.locator('[role="dialog"] .bookFlipStage > [aria-hidden="false"]')

type OpeningFrame = { pending: boolean; feedback: boolean; content: boolean }

for (const width of [1440, 390]) {
  test(`the shelf fits the complete rotatable book without angle buttons at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 1000 })
    await openShelf(page)
    const stage = page.getByRole('region', { name: '焦点书籍' })
    const preview = stage.locator('[data-interactive-book]')
    await expect(preview.locator('[data-book-mesh-ready="true"]')).toBeVisible()
    await expect(preview.getByRole('navigation', { name: '书本 3D 视角' })).toHaveCount(0)
    const pose = preview.locator('[data-book-preview-surface]')
    const yaw = () => pose.evaluate((node: HTMLElement) => node.style.getPropertyValue('--book-preview-yaw'))
    await expect.poll(yaw).toBe('-32deg')
    const viewport = await preview.locator('[data-interactive-book-viewport]').boundingBox()
    const canvas = await preview.locator('canvas').boundingBox()
    expect(canvas!.x).toBeLessThan(viewport!.x - 40)
    expect(canvas!.x + canvas!.width).toBeGreaterThan(viewport!.x + viewport!.width + 40)
    const space = await preview.boundingBox()
    expect(space!.height - viewport!.height).toBeGreaterThan(100)

    const cover = preview.getByRole('button', { name: /拖动旋转封面/ })
    await cover.scrollIntoViewIfNeeded()
    const box = await cover.boundingBox()
    const x = box!.x + box!.width / 2
    const y = box!.y + box!.height / 2
    await page.mouse.move(x, y)
    await page.mouse.down()
    await page.mouse.move(x + 50, y + 15, { steps: 6 })
    await page.mouse.up()
    await expect.poll(yaw).not.toBe('-32deg')
    await expect(page.getByRole('dialog')).toHaveCount(0)
    await page.getByRole('button', { name: '选中《三國志演義》', exact: true }).click()
    await expect.poll(yaw).toBe('-32deg')
  })
}

test('reading shares the 3D preview, paginates chapters and closes before leaving', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1000 })
  await openShelf(page)
  await page.getByRole('button', { name: '选中《孫子兵法》', exact: true }).click()
  const cover = page.getByRole('button', { name: '拖动旋转封面或点击打开《孫子兵法》', exact: true })
  await cover.click()
  const dialog = page.getByRole('dialog', { name: '阅读《孫子兵法》', exact: true })
  await expect(dialog.locator('[data-book-pagination-ready]')).toHaveAttribute('data-book-pagination-ready', 'true')
  await expect(visiblePage(page).locator('[data-book-matter="front-inside-cover"]')).toBeVisible()
  await expect(visiblePage(page).locator('[data-book-matter="endpaper"]')).toBeVisible()
  await expect(dialog.locator('[data-book-matter="half-title"]')).toHaveCount(0)
  await expect(dialog.locator('[data-book-matter="frontispiece"]')).toHaveCount(0)
  await dialog.getByRole('button', { name: '进入目录', exact: true }).click()
  const chapter = dialog.getByRole('button', { name: /跳转至第 1 页/ })
  await expect(chapter).toBeVisible()
  await chapter.click()
  await expect(visiblePage(page).locator('[data-book-source-face]').first()).toBeVisible()
  const text = await visiblePage(page).locator('[data-book-source-face]').first().getAttribute('data-book-source-face')
  await page.setViewportSize({ width: 720, height: 1000 })
  await expect(visiblePage(page).locator('[data-book-source-face]').first()).toHaveAttribute(
    'data-book-source-face',
    text!
  )
  await expect(visiblePage(page).locator('[data-book-source-face]')).toHaveCount(1)
  await expect(dialog).toHaveJSProperty('scrollHeight', await dialog.evaluate((el) => el.clientHeight))
  await dialog.getByRole('button', { name: '关闭阅读器', exact: true }).click()
  await expect(dialog.locator('[data-interactive-book]')).toHaveAttribute('aria-busy', 'true')
  await expect(dialog).toBeHidden()
  await expect(cover).toBeFocused()
})

test('a narrow reader keeps the bookmark and inline angle visible and closes with one Escape', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 })
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await openShelf(page)
  await page.getByRole('button', { name: '阅读《孫子兵法》', exact: true }).click()
  const dialog = page.getByRole('dialog')
  const slider = dialog.getByRole('slider', { name: '调整阅读倾角' })
  await expect(slider).toBeVisible()
  await expect(dialog.getByText('16°', { exact: true })).toBeVisible()
  await dialog.getByTitle('下一页').click()
  await expect(visiblePage(page).locator('[data-book-matter="endpaper"]')).toBeVisible()
  await slider.press('End')
  await expect(dialog.getByText('36°', { exact: true })).toBeVisible()
  await expect(visiblePage(page).locator('[data-book-matter="endpaper"]')).toBeVisible()
  const bookmark = (await dialog.locator('[data-book-ribbon="strand"]').boundingBox())!
  await expect(dialog.locator('[data-book-ribbon="strand"]')).toHaveCount(1)
  const close = (await dialog.getByTitle('合上书籍').boundingBox())!
  expect(bookmark.y + bookmark.height).toBeLessThan(close.y)
  expect(close.x + close.width).toBeLessThanOrEqual(320)
  await expect(dialog).toHaveJSProperty('scrollHeight', 640)
  await expect(dialog).toHaveJSProperty('scrollWidth', 320)
  await page.keyboard.press('Escape')
  await expect(dialog).toBeHidden()
})

test('closing while the resized shelf snapshot is decoding restores focus when the cover becomes ready', async ({
  page,
}) => {
  await page.addInitScript(() => {
    const state = window as typeof window & { holdShelfSnapshot: boolean; releaseShelfSnapshots: Array<() => void> }
    state.holdShelfSnapshot = false
    state.releaseShelfSnapshots = []
    const decode = HTMLImageElement.prototype.decode
    HTMLImageElement.prototype.decode = async function () {
      await decode.call(this)
      if (state.holdShelfSnapshot && this.src.startsWith('data:image') && this.naturalWidth < 650) {
        await new Promise<void>((resolve) => state.releaseShelfSnapshots.push(resolve))
      }
    }
  })
  await page.setViewportSize({ width: 1440, height: 1000 })
  await openShelf(page)
  await page.getByRole('button', { name: '选中《孫子兵法》', exact: true }).click()
  const cover = page.getByRole('button', { name: '拖动旋转封面或点击打开《孫子兵法》', exact: true })
  await cover.click()
  const dialog = page.getByRole('dialog', { name: '阅读《孫子兵法》', exact: true })
  await expect(dialog.locator('[data-book-mesh-ready="true"]')).toHaveCount(1)
  await page.evaluate(() => {
    ;(window as typeof window & { holdShelfSnapshot: boolean }).holdShelfSnapshot = true
  })
  await page.setViewportSize({ width: 720, height: 1000 })
  await expect
    .poll(() =>
      page.evaluate(() => (window as typeof window & { releaseShelfSnapshots: unknown[] }).releaseShelfSnapshots.length)
    )
    .toBeGreaterThan(0)
  await dialog.getByRole('button', { name: '关闭阅读器', exact: true }).click()
  await expect(dialog).toBeHidden()
  await page.evaluate(() => {
    const state = window as typeof window & { holdShelfSnapshot: boolean; releaseShelfSnapshots: Array<() => void> }
    state.holdShelfSnapshot = false
    state.releaseShelfSnapshots.splice(0).forEach((release) => release())
  })
  await expect(cover).toBeVisible()
  await expect(cover).toBeFocused()
})

test('a complete long novel reaches the reader without dropping chapters', async ({ page }) => {
  test.setTimeout(90_000)
  await page.setViewportSize({ width: 1440, height: 1000 })
  await openShelf(page)
  await page.evaluate(() => {
    const state = window as typeof window & { readingOpeningFrames: OpeningFrame[] }
    state.readingOpeningFrames = []
    const visible = (node: Element | null) => {
      if (!node || !node.getClientRects().length) return false
      let opacity = 1
      for (let parent: Element | null = node; parent; parent = parent.parentElement) {
        const style = getComputedStyle(parent)
        if (style.display === 'none' || style.visibility === 'hidden') return false
        opacity *= Number(style.opacity)
      }
      return opacity > 0.01
    }
    const sample = () => {
      const dialog = document.querySelector('[role="dialog"]')
      const book = dialog?.querySelector('[data-interactive-book]')
      const pending = book?.getAttribute('data-book-pagination-ready') !== 'true'
      const feedback = visible(dialog?.querySelector('[role="status"]') ?? null)
      const content = visible(dialog?.querySelector('[data-book-matter="front-inside-cover"]') ?? null)
      if (dialog && Number(getComputedStyle(dialog).opacity) > 0.8) {
        state.readingOpeningFrames.push({ pending: !!book && pending, feedback, content })
      }
      if (!dialog || pending || !content) requestAnimationFrame(sample)
    }
    requestAnimationFrame(sample)
  })
  await page.getByRole('button', { name: '翻开阅读', exact: true }).click()
  const dialog = page.getByRole('dialog', { name: '阅读《西遊記》', exact: true })
  await expect(dialog.locator('[data-book-pagination-ready]')).toHaveAttribute('data-book-pagination-ready', 'true', {
    timeout: 60_000,
  })
  await expect(visiblePage(page).locator('[data-book-matter="endpaper"]')).toBeVisible()
  const frames = await page.evaluate(
    () => (window as typeof window & { readingOpeningFrames: OpeningFrame[] }).readingOpeningFrames
  )
  expect(frames.some((frame) => frame.pending && frame.feedback)).toBe(true)
  expect(frames.filter((frame) => !frame.feedback && !frame.content)).toEqual([])
  expect(await dialog.locator('[data-density]').count()).toBeGreaterThan(1000)
  await page.keyboard.press('Escape')
  await expect(dialog).toBeHidden()
  await expect(page.getByRole('button', { name: '翻开阅读', exact: true })).toBeFocused()
})

test('a reader returned from the back cover to the front can still be dismissed', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1000 })
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await openShelf(page)
  await page.getByRole('button', { name: '阅读《孫子兵法》', exact: true }).click()
  const dialog = page.getByRole('dialog')
  const book = dialog.locator('[data-interactive-book]')
  await expect(book).toHaveAttribute('data-book-pagination-ready', 'true')
  await expect(book).toHaveAttribute('data-book-view', 'pages')
  await expect(visiblePage(page).locator('[data-book-matter="endpaper"]')).toBeVisible()
  await expect(dialog.getByTitle('下一页')).toBeEnabled()
  await page.keyboard.press('End')
  await expect(dialog.getByTitle('翻到封底')).toBeEnabled()
  await dialog.getByTitle('翻到封底').click()
  await expect(dialog.locator('[data-book-view]')).toHaveAttribute('data-book-view', 'back')
  const viewControls = dialog.getByRole('navigation', { name: '书本 3D 视角' })
  await expect(viewControls).toBeVisible()
  await viewControls.getByRole('button', { name: '封面', exact: true }).click()
  await expect(dialog.locator('[data-book-view]')).toHaveAttribute('data-book-view', 'front')
  await expect.poll(() => dialog.evaluate((element) => element.contains(document.activeElement))).toBe(true)
  await page.keyboard.press('Escape')
  await expect(dialog).toBeHidden()
})

test('large-book pagination yields to closing and does not replace the next selected book', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1000 })
  await openShelf(page)
  await page.getByRole('button', { name: '翻开阅读', exact: true }).click()
  const dialog = page.getByRole('dialog')
  await expect(dialog.locator('[data-book-pagination-ready="false"]')).toBeAttached()
  await expect(dialog.getByRole('status')).toBeVisible()
  await expect(dialog.getByRole('status')).toContainText('正在整理')
  await expect(dialog.locator('[data-interactive-book]')).toHaveAttribute('aria-busy', 'true')
  await expect(dialog.locator('[data-interactive-book-viewport]')).toHaveAttribute('aria-hidden', 'true')
  const close = dialog.getByRole('button', { name: '关闭阅读器', exact: true })
  await close.focus()
  await page.keyboard.press('Tab')
  await expect(close).toBeFocused()
  await page.keyboard.press('Shift+Tab')
  await expect(close).toBeFocused()
  await page.keyboard.press('Escape')
  await expect(dialog).toBeHidden({ timeout: 2000 })
  await page.getByRole('button', { name: '阅读《孫子兵法》', exact: true }).click()
  await expect(page.getByRole('dialog', { name: '阅读《孫子兵法》', exact: true })).toBeVisible()
  await expect(visiblePage(page).locator('[data-book-matter="front-inside-cover"]')).toContainText('孫子兵法')
  await expect(page.getByRole('dialog', { name: '阅读《西遊記》', exact: true })).toHaveCount(0)
})

test.describe('touch reader', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true })
  for (const height of [844, 640]) {
    test(`a swipe turns the single page without clipping the reader at ${height}px tall`, async ({ page }) => {
      await page.setViewportSize({ width: 390, height })
      await openShelf(page)
      await page.getByRole('button', { name: '阅读《孫子兵法》', exact: true }).tap()
      const dialog = page.getByRole('dialog')
      const surface = dialog.locator('[data-interactive-book-viewport]')
      await expect(visiblePage(page).locator('[data-book-matter="front-inside-cover"]')).toBeVisible()
      const bounds = await surface.boundingBox()
      expect(bounds!.x).toBeGreaterThan(0)
      expect(bounds!.x + bounds!.width).toBeLessThan(390)
      const cdp = await page.context().newCDPSession(page)
      const y = bounds!.y + bounds!.height * 0.5
      const x = bounds!.x + bounds!.width * 0.85
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] })
      for (let step = 1; step <= 8; step++) {
        await cdp.send('Input.dispatchTouchEvent', {
          type: 'touchMove',
          touchPoints: [{ x: x - (bounds!.width * 0.65 * step) / 8, y }],
        })
      }
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
      await expect(visiblePage(page).locator('[data-book-matter="endpaper"]')).toBeVisible()
      await expect(dialog).toHaveJSProperty('scrollWidth', 390)
      await expect(dialog).toHaveJSProperty('scrollHeight', height)
      await dialog.getByRole('button', { name: '关闭阅读器', exact: true }).tap()
      await expect(dialog).toBeHidden()
    })
  }
})
