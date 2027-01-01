import { expect, test, type CDPSession, type Page } from '@playwright/test'
import sharp from 'sharp'

test('controlled chapter selection follows entries through missing backs and text reflow', async ({ page }) => {
  const storyId = 'components-stateless-interactivebook--controlled-mode'
  await page.goto(`/iframe.html?id=${storyId}&viewMode=story&args=mode:single;reducedMotion:true`)
  const book = page.locator('[data-interactive-book]')
  await expect(book).toHaveAttribute('data-book-pagination-ready', 'true')
  const update = (args: Record<string, unknown>) =>
    page.evaluate(
      ({ storyId, args }) => {
        const channel = (
          window as unknown as {
            __STORYBOOK_ADDONS_CHANNEL__: { emit: (event: string, payload: unknown) => void }
          }
        ).__STORYBOOK_ADDONS_CHANNEL__
        channel.emit('updateStoryArgs', { storyId, updatedArgs: args })
      },
      { storyId, args }
    )
  await update({
    design: { generatedPages: false },
    pages: [
      { pageNumber: 1, title: '第一章', content: '一段较长的正文。'.repeat(400) },
      { pageNumber: 2, title: '第二章', content: '第二章正面', backContent: '第二章背面' },
      { pageNumber: 3, title: '第三章', content: '第三章正面' },
    ],
    page: 1,
  })
  const visible = book.locator('.bookFlipStage > [aria-hidden="false"]')
  await expect(visible).toContainText(['第二章正面'])
  await expect(book.locator('[data-book-animating]')).toHaveCount(0)
  const sheets = book.locator('.bookFlipStage > [data-density]')
  const previousCount = await sheets.count()
  await update({ readingSettings: { fontSize: 28 } })
  await expect.poll(() => sheets.count()).toBeGreaterThan(previousCount)
  await expect(visible).toContainText(['第二章正面'])
  await update({ page: 2 })
  await expect(visible).toContainText(['第三章正面'])
})

test('keyboard navigation and reading settings respect the host focus', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('/iframe.html?id=components-stateless-interactivebook--controlled-reading-settings&viewMode=story')
  const book = page.locator('[data-interactive-book]')
  const trigger = page.getByRole('button', { name: '打开组件设置' })
  const progress = book.getByRole('progressbar', { name: '阅读进度' })
  await expect(progress).toBeVisible()
  const initial = await progress.getAttribute('aria-valuenow')
  await trigger.focus()
  await page.keyboard.press('ArrowRight')
  await page.keyboard.press('Home')
  await expect(book).toHaveAttribute('data-book-view', 'pages')
  await expect(progress).toHaveAttribute('aria-valuenow', initial!)

  await trigger.press('Enter')
  await expect(page.getByRole('button', { name: '关闭阅读设置' })).toBeFocused()
  await page.keyboard.press('Escape')
  await expect(trigger).toBeFocused()
  await book.press('ArrowRight')
  await expect(progress).not.toHaveAttribute('aria-valuenow', initial!)
  await page.keyboard.press('Home')
  const cover = book.locator('[data-book-cover-trigger]')
  await expect(cover).toBeFocused()
  await cover.press('Enter')
  await expect(book).toHaveAttribute('data-book-view', 'pages')
  await expect.poll(() => book.evaluate((node) => node.contains(document.activeElement))).toBe(true)
})

async function updateBookDesign(page: Page, storyId: string, patch: Record<string, unknown>) {
  await page.waitForFunction((id) => {
    const preview = (
      window as unknown as {
        __STORYBOOK_PREVIEW__?: { storyStoreValue?: { args?: { argsByStoryId?: Record<string, unknown> } } }
      }
    ).__STORYBOOK_PREVIEW__
    return Boolean(preview?.storyStoreValue?.args?.argsByStoryId?.[id])
  }, storyId)
  await page.evaluate(
    ({ storyId, patch }) => {
      const api = window as unknown as {
        __STORYBOOK_ADDONS_CHANNEL__: { emit: (event: string, payload: unknown) => void }
        __STORYBOOK_PREVIEW__: {
          storyStoreValue: { args: { get: (id: string) => { design?: Record<string, unknown> } } }
        }
      }
      const current = api.__STORYBOOK_PREVIEW__.storyStoreValue.args.get(storyId).design ?? {}
      const next = { ...current, ...patch }
      for (const part of ['frontCover', 'backCover', 'spine', 'paper', 'binding', 'bindingPages']) {
        if (typeof current[part] === 'object' && current[part] && typeof patch[part] === 'object' && patch[part]) {
          next[part] = { ...current[part], ...patch[part] }
        }
      }
      api.__STORYBOOK_ADDONS_CHANNEL__.emit('updateStoryArgs', {
        storyId,
        updatedArgs: { design: next },
      })
    },
    { storyId, patch }
  )
}

for (const width of [1400, 390, 320]) {
  test(`pirate story uses a unique illustration on every page at ${width}px`, async ({ page }) => {
    test.setTimeout(90000)
    await page.setViewportSize({ width, height: 1000 })
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await page.goto(
      '/iframe.html?id=components-stateless-interactivebook-%E7%BE%8A%E7%9A%AE%E5%8D%B7%E8%88%AA%E6%B5%B7%E6%97%A5%E5%BF%97--pirate-atlas&viewMode=story&args=defaultOpen:true'
    )
    await expect(page.locator('[data-book-pagination-ready="true"]')).toHaveCount(1)
    const faces = page.locator('.bookFlipStage [data-book-source-face]')
    const otherPages = page.locator(
      '.bookFlipStage [data-book-binding], .bookFlipStage [data-book-contents-page], .bookFlipStage [data-book-matter]:not([data-book-binding])'
    )
    const seen = new Map<string, { source: number; offset: number; background: string }>()
    const otherIllustrations = new Map<string, string>()
    const collectFaces = async () => {
      const visible = await faces.evaluateAll((nodes) =>
        nodes.map((node) => ({
          source: Number(node.getAttribute('data-book-source-face')),
          offset: Number(node.getAttribute('data-book-source-offset')),
          background: (node as HTMLElement).style.getPropertyValue('--book-page-background'),
        }))
      )
      visible.forEach((face) => seen.set(`${face.source}:${face.offset}`, face))
      const other = await otherPages.evaluateAll((nodes) =>
        nodes.map((node) => {
          const element = node as HTMLElement
          const binding = element.getAttribute('data-book-binding')
          const contents = element.getAttribute('data-book-contents-page')
          const matter = element.getAttribute('data-book-matter')
          const part = element.getAttribute('data-book-matter-part')
          return {
            key: binding
              ? `binding:${binding}`
              : contents !== null
                ? `contents:${contents}`
                : `matter:${matter}:${part}`,
            background: binding
              ? element.style.getPropertyValue('--binding-background')
              : contents !== null
                ? element.style.getPropertyValue('--book-page-background')
                : (element.parentElement as HTMLElement).style.getPropertyValue('--book-page-background'),
          }
        })
      )
      other.forEach(({ key, background }) => {
        if (background.includes('url(')) otherIllustrations.set(key, background)
      })
    }
    await collectFaces()
    const next = page.getByRole('button', { name: '下一页', exact: true })
    for (let turn = 0; turn < 100 && (await next.count()) > 0 && (await next.isEnabled()); turn++) {
      await next.click()
      await expect(page.locator('[data-book-animating]')).toHaveCount(0)
      await collectFaces()
    }
    const illustrations = [...seen.values()].sort((a, b) => a.source - b.source || a.offset - b.offset)
    expect(illustrations.length).toBeGreaterThanOrEqual(16)
    expect(new Set(illustrations.map((face) => face.source)).size).toBe(16)
    expect(illustrations.some((face) => face.offset > 0)).toBe(true)
    for (let index = 1; index < illustrations.length; index++) {
      expect(illustrations[index].background, `source ${illustrations[index].source}`).not.toBe(
        illustrations[index - 1].background
      )
    }
    expect(otherIllustrations.size).toBeGreaterThanOrEqual(8)
    const allIllustrations = [...illustrations.map((face) => face.background), ...otherIllustrations.values()]
    const imageUrls = allIllustrations.map((background) => background.match(/url\(["']?([^"')]+)["']?\)/)?.[1])
    expect(imageUrls.every(Boolean)).toBe(true)
    const duplicates = imageUrls.filter((url, index) => imageUrls.indexOf(url) !== index)
    expect(duplicates).toEqual([])
  })
}

test('illustrated jacket stays behind the pages and the afterword keeps its background', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto(
    '/iframe.html?id=components-stateless-interactivebook-%E7%BE%8A%E7%9A%AE%E5%8D%B7%E8%88%AA%E6%B5%B7%E6%97%A5%E5%BF%97--pirate-atlas&viewMode=story'
  )
  await expect(page.locator('[data-book-mesh-ready="true"]')).toHaveCount(1)
  const jacketFaces = page.locator('[class*="textureSources"] [data-book-jacket-face]')
  await expect(jacketFaces).toHaveCount(3)
  const backgrounds = await jacketFaces.evaluateAll((faces) =>
    faces.map((face) => ({
      image: getComputedStyle(face).backgroundImage,
      position: getComputedStyle(face).backgroundPositionX,
    }))
  )
  expect(backgrounds.every((face) => face.image.includes('pirate-jacket-panorama'))).toBe(true)
  expect(new Set(backgrounds.map((face) => face.position)).size).toBe(3)
  const height = page.getByRole('slider', { name: '护封高度' })
  await height.fill('50')
  await expect
    .poll(() =>
      page
        .locator('[data-interactive-book]')
        .evaluate((book) => Number((book as HTMLElement).style.getPropertyValue('--book-jacket-height-ratio')))
    )
    .toBeCloseTo(0.5)
  await height.fill('35')
  await page.getByRole('button', { name: /拖动旋转封面或点击打开/ }).click()
  await expect(page.getByRole('region', { name: '封面内页', exact: true })).toBeVisible()

  const edges = page.locator('[class*="spreadBoards"] > div > [class*="jacketBoardEdge"]')
  await expect(edges.nth(1)).toHaveCSS('z-index', '1')
  const boardBackgrounds = await page
    .locator('[class*="spreadBoards"] > div')
    .evaluateAll((boards) => boards.map((board) => getComputedStyle(board, '::after').backgroundImage))
  expect(boardBackgrounds).toHaveLength(2)
  expect(boardBackgrounds.every((background) => background.includes('pirate-treasure-map'))).toBe(true)
  await expect(page.getByRole('region', { name: '前环衬', exact: true })).toBeVisible()
  await expect(page.getByRole('region', { name: '后勒口', exact: true })).not.toBeVisible()

  await page.locator('[data-interactive-book]').press('End')
  await expect(page.getByRole('region', { name: '后勒口', exact: true })).toBeVisible()
  await page.locator('[data-interactive-book]').press('ArrowLeft')
  const afterword = page.locator('[data-book-matter="afterword"]:visible')
  await expect(afterword).toBeVisible()
  const background = await afterword.evaluate((element) => getComputedStyle(element.parentElement!).backgroundImage)
  expect(background).toContain('pirate-afterword-sunset')
})

for (const viewport of [
  { width: 1400, height: 1000 },
  { width: 390, height: 844 },
]) {
  test(`jacket rulers stay in the view toolbar and update the jacket at ${viewport.width}px`, async ({ page }) => {
    await page.setViewportSize(viewport)
    await page.goto('/iframe.html?id=components-stateless-interactivebook--jacket-rulers&viewMode=story')
    const book = page.locator('[data-interactive-book]')
    const toolbar = page.getByRole('navigation', { name: '书本 3D 视角' })
    const jacketSwitch = toolbar.getByRole('switch', { name: '护封' })
    const position = toolbar.getByRole('slider', { name: '护封位置' })
    const height = toolbar.getByRole('slider', { name: '护封高度' })
    await expect(position).toBeEnabled()
    await expect(height).toBeEnabled()
    const [toolbarBox, positionBox, heightBox, switchBox] = await Promise.all([
      toolbar.boundingBox(),
      position.boundingBox(),
      height.boundingBox(),
      jacketSwitch.boundingBox(),
    ])
    expect(toolbarBox).not.toBeNull()
    expect(positionBox).not.toBeNull()
    expect(heightBox).not.toBeNull()
    expect(switchBox).not.toBeNull()
    expect(positionBox!.x).toBeGreaterThanOrEqual(switchBox!.x + switchBox!.width)
    expect(positionBox!.y + positionBox!.height).toBeLessThanOrEqual(heightBox!.y + 1)
    expect(positionBox!.x).toBeCloseTo(heightBox!.x, 0)
    expect(positionBox!.y).toBeGreaterThanOrEqual(toolbarBox!.y)
    expect(positionBox!.y + positionBox!.height).toBeLessThanOrEqual(toolbarBox!.y + toolbarBox!.height)
    expect(heightBox!.y).toBeGreaterThanOrEqual(toolbarBox!.y)
    expect(heightBox!.y + heightBox!.height).toBeLessThanOrEqual(toolbarBox!.y + toolbarBox!.height)
    expect(toolbarBox!.x).toBeGreaterThanOrEqual(0)
    expect(toolbarBox!.x + toolbarBox!.width).toBeLessThanOrEqual(viewport.width)
    await page.mouse.click(positionBox!.x + positionBox!.width * 0.25, positionBox!.y + positionBox!.height / 2)
    await expect(position).not.toHaveValue('100')
    await page.mouse.click(heightBox!.x + heightBox!.width * 0.2, heightBox!.y + heightBox!.height / 2)
    await expect(height).not.toHaveValue('35')
    await position.fill('25')
    await height.fill('50')
    await expect
      .poll(() =>
        book.evaluate((element) =>
          Number((element as HTMLElement).style.getPropertyValue('--book-jacket-height-ratio'))
        )
      )
      .toBeCloseTo(0.5)
    await expect
      .poll(() =>
        book.evaluate((element) => Number((element as HTMLElement).style.getPropertyValue('--book-jacket-top-ratio')))
      )
      .toBeCloseTo(0.125)
    await height.focus()
    await page.keyboard.press('End')
    await expect(height).toHaveValue('100')
    await expect
      .poll(() =>
        book.evaluate((element) =>
          Number((element as HTMLElement).style.getPropertyValue('--book-jacket-height-ratio'))
        )
      )
      .toBe(1)
    await expect(jacketSwitch).toBeEnabled()
    await jacketSwitch.click()
    await expect(jacketSwitch).toHaveAttribute('aria-checked', 'false')
    await expect(position).toHaveValue('0')
    await expect(height).toHaveValue('0')
  })
}

for (const mode of ['double', 'single']) {
  test(`jacket flaps cover full-size inner-board artwork without reflow in ${mode} mode`, async ({ page }) => {
    test.setTimeout(60_000)
    if (mode === 'single') await page.setViewportSize({ width: 375, height: 900 })
    await page.goto(
      `/iframe.html?id=components-stateless-interactivebook--hardcover-architecture&viewMode=story&args=mode:${mode};defaultOpen:true`
    )
    await expect(page.locator('[data-book-mesh-ready="true"]')).toHaveCount(1)
    const configure = async (dustJacket: false | { height: `${number}%`; position: 'bottom'; color: string }) => {
      await updateBookDesign(page, 'components-stateless-interactivebook--hardcover-architecture', {
        jacket: dustJacket,
      })
    }
    for (const side of ['front', 'back']) {
      if (side === 'back') await page.locator('[data-interactive-book]').press('End')
      const inside = page.getByRole('region', { name: side === 'front' ? '封面内页' : '封底内页', exact: true })
      await expect(inside).toBeVisible()
      await expect(page.locator('[data-book-animating]')).toHaveCount(0)
      const measure = () =>
        inside.evaluate((inside) => {
          const bounds = inside.getBoundingClientRect()
          const plate = inside.querySelector('[class*="plate"]')!
          const elements = [
            plate,
            ...plate.querySelectorAll('h2, [class*="imprint"], [class*="content"]'),
            inside.querySelector('[class*="actions"]'),
          ].filter(Boolean) as Element[]
          return elements.map((element) => {
            const box = element.getBoundingClientRect()
            const style = getComputedStyle(element)
            return {
              left: box.left - bounds.left,
              top: box.top - bounds.top,
              width: box.width,
              height: box.height,
              fontSize: style.fontSize,
              lineHeight: style.lineHeight,
            }
          })
        })
      await configure(false)
      await expect(page.locator('[data-book-jacket-flap]')).toHaveCount(0)
      const bare = await measure()
      for (const height of ['100%', '35%'] as const) {
        await configure({ height, position: 'bottom', color: '#d45f3e' })
        const flap = inside.locator('[data-book-jacket-flap]')
        await expect(flap).toBeVisible()
        expect(
          await measure(),
          'attaching a jacket must preserve every inner-board text and artwork measurement'
        ).toEqual(bare)
        const plateBounds = (await inside.locator('[class*="plate"]').boundingBox())!
        const flapBounds = (await flap.boundingBox())!
        const overlap =
          Math.min(plateBounds.x + plateBounds.width, flapBounds.x + flapBounds.width) -
          Math.max(plateBounds.x, flapBounds.x)
        expect(overlap, 'the printed plate should continue beneath the flap').toBeGreaterThan(20)
        const point = {
          x: side === 'front' ? flapBounds.x + flapBounds.width - 4 : flapBounds.x + 4,
          y: flapBounds.y + flapBounds.height * 0.5,
        }
        expect(
          await inside.evaluate(
            (inside, point) => Boolean(document.elementFromPoint(point.x, point.y)?.closest('[data-book-jacket-flap]')),
            point
          ),
          'the actual flap must occlude the original printed page'
        ).toBe(true)
        const pixel = await sharp(await page.screenshot())
          .extract({ left: Math.round(point.x), top: Math.round(point.y), width: 1, height: 1 })
          .removeAlpha()
          .raw()
          .toBuffer()
        expect(pixel[0] - pixel[1]).toBeGreaterThan(50)
        expect(pixel[0] - pixel[2]).toBeGreaterThan(80)
        for (const action of await inside.getByRole('button').all()) {
          expect(
            await action.evaluate((button) => {
              const bounds = button.getBoundingClientRect()
              return (
                document
                  .elementFromPoint(bounds.left + bounds.width / 2, bounds.top + bounds.height / 2)
                  ?.closest('button') === button
              )
            }),
            'the centered reading actions must remain usable above the full-page print'
          ).toBe(true)
        }
      }
    }
  })

  test(`open headbands span the binding proportionally without changing the paper trim in ${mode} mode`, async ({
    page,
  }) => {
    if (mode === 'single') await page.setViewportSize({ width: 375, height: 900 })
    await page.goto(
      `/iframe.html?id=components-stateless-interactivebook--hardcover-architecture&viewMode=story&args=mode:${mode};defaultOpen:true`
    )
    await expect(page.locator('[data-book-mesh-ready="true"]')).toHaveCount(1)
    const book = page.locator('[data-book-preview-surface]')
    const widths: number[] = []
    for (const thickness of [6, 38, 64]) {
      await updateBookDesign(page, 'components-stateless-interactivebook--hardcover-architecture', {
        paper: { thickness },
      })
      await expect
        .poll(() =>
          page.locator('[data-interactive-book]').evaluate((element) => element.style.getPropertyValue('--book-depth'))
        )
        .toBe(`${thickness}px`)
      await expect(page.locator('[data-book-mesh-ready="true"]')).toHaveCount(1)
      const paper = (await book.boundingBox())!
      const bands = book.locator('[data-book-binding-detail="headband"]')
      await expect(bands).toHaveCount(2)
      const top = (await bands.first().boundingBox())!
      const bottom = (await bands.last().boundingBox())!
      widths.push(top.width)
      expect(top.width).toBeCloseTo(thickness + 2 * 2.5, 1)
      expect(bottom.width).toBeCloseTo(top.width, 1)
      expect(top.y - paper.y).toBeCloseTo(-2, 1)
      expect(bottom.y + bottom.height - paper.y - paper.height).toBeCloseTo(2, 1)
      const center = paper.x + (mode === 'double' ? paper.width / 2 : 0)
      if (mode === 'double') expect(top.x + top.width / 2).toBeCloseTo(center, 1)
      else expect(top.x).toBeCloseTo(center - 2, 1)
      expect(top.x).toBeGreaterThanOrEqual(0)
      expect(top.x + top.width).toBeLessThanOrEqual(mode === 'single' ? 375 : 1400)
      const trim = (await book.boundingBox())!
      expect(trim).toEqual(paper)
    }
    expect(widths[1]).toBeGreaterThan(widths[0])
    expect(widths[2]).toBeGreaterThan(widths[1])
  })
}

test('the adjustable jacket spine centers its vertical title across the full paper width', async ({ page }) => {
  await page.goto('/iframe.html?id=components-stateless-interactivebook--adjustable-jacket&viewMode=story')
  await expect(page.locator('[data-book-mesh-ready="true"]')).toHaveCount(1)
  const offset = await page.locator('[class*="textureSources"] [class*="waistSpine"]').evaluate((spine) => {
    const paper = spine.closest('[data-book-jacket-face]')!.getBoundingClientRect()
    const range = document.createRange()
    range.selectNodeContents(spine)
    const text = range.getBoundingClientRect()
    return Math.abs(text.left + text.width / 2 - (paper.left + paper.width / 2))
  })
  expect(offset, 'the vertical title should sit on the horizontal center of the spine paper').toBeLessThan(1)
})

test('jacket flap copy is printed without a scrolling container on its corresponding inner boards', async ({
  page,
}) => {
  await page.goto(
    '/iframe.html?id=components-stateless-interactivebook--hardcover-architecture&viewMode=story&args=mode:double;defaultOpen:true'
  )
  await expect(page.locator('[data-book-mesh-ready="true"]')).toHaveCount(1)
  const copy = '这段长文用于检查纸面裁切，不应产生可滚动区域。'.repeat(80)
  await updateBookDesign(page, 'components-stateless-interactivebook--hardcover-architecture', {
    jacket: { frontFlap: { content: copy }, backFlap: { content: copy } },
  })
  for (const side of ['front', 'back']) {
    if (side === 'back') await page.locator('[data-interactive-book]').press('End')
    const flap = page.locator(`[data-book-jacket-flap="${side}"]`)
    await expect(flap).toBeVisible()
    await expect(flap.locator('xpath=ancestor::*[@data-book-binding][1]')).toHaveAttribute(
      'data-book-binding',
      `${side}-inside-cover`
    )
    const copy = flap.locator('[class*="copy"]')
    await expect(copy).toContainText('这段长文用于检查纸面裁切')
    expect(await copy.evaluate((element) => element.scrollHeight > element.clientHeight)).toBe(true)
    await expect(copy).toHaveCSS('overflow-y', 'clip')
    await expect(copy).not.toHaveAttribute('data-book-scroll')
    expect(
      await copy.evaluate((element) => {
        element.scrollTop = 100
        return element.scrollTop
      })
    ).toBe(0)
  }
})

test('a one-pixel jacket keeps both inner flaps inside the matching one-pixel band', async ({ page }) => {
  await page.goto(
    '/iframe.html?id=components-stateless-interactivebook--hardcover-architecture&viewMode=story&args=defaultOpen:true'
  )
  await expect(page.locator('[data-book-mesh-ready="true"]')).toHaveCount(1)
  await updateBookDesign(page, 'components-stateless-interactivebook--hardcover-architecture', {
    jacket: { height: 1, position: 'bottom' },
  })
  for (const side of ['front', 'back']) {
    if (side === 'back') await page.locator('[data-interactive-book]').press('End')
    const flap = page.locator(`[data-book-jacket-flap="${side}"]`)
    await expect(flap).toBeVisible()
    await expect(flap).toHaveCSS('height', '1px')
    const bounds = (await flap.boundingBox())!
    const footprint = (await page
      .locator('[class*="spreadBoards"] > div > [class*="jacketBoardEdge"]')
      .nth(side === 'front' ? 0 : 1)
      .boundingBox())!
    expect(bounds.height).toBeCloseTo(1, 1)
    expect(bounds.y).toBeCloseTo(footprint.y, 1)
    expect(bounds.y + bounds.height).toBeCloseTo(footprint.y + footprint.height, 1)
  }
})

for (const mode of ['double', 'single']) {
  test(`adjustable jacket keeps its outer band, matching inner returns and original case in ${mode} mode`, async ({
    page,
  }) => {
    test.setTimeout(90_000)
    if (mode === 'single') await page.setViewportSize({ width: 375, height: 900 })
    await page.goto(
      `/iframe.html?id=components-stateless-interactivebook--hardcover-architecture&viewMode=story&args=mode:${mode}`
    )
    const book = page.locator('[data-interactive-book]')
    const mesh = page.locator('[data-book-mesh]')
    await expect(mesh).toHaveAttribute('data-book-mesh-ready', 'true')
    const canvas = (await mesh.locator('canvas').elementHandle())!
    const stage = (await page.locator('.bookFlipStage').elementHandle())!
    const fullHeight = await book.evaluate((element) => {
      const style = getComputedStyle(element)
      return (
        parseFloat(getComputedStyle(element.querySelector('.bookFlipStage')!).height) +
        2 * parseFloat(style.getPropertyValue('--book-overhang'))
      )
    })
    await page.getByRole('button', { name: '俯视', exact: true }).click()
    const configure = async (height: number | `${number}%`, position: 'top' | 'center' | 'bottom') => {
      await updateBookDesign(page, 'components-stateless-interactivebook--hardcover-architecture', {
        frontCover: { color: '#193c45', textured: false },
        backCover: { color: '#6e3949' },
        jacket: { height, position, color: '#d45f3e', front: null, back: null, spine: null },
      })
      const expectedHeight = typeof height === 'number' ? height : (Number.parseFloat(height) / 100) * fullHeight
      const expectedTop = (fullHeight - expectedHeight) * (position === 'top' ? 0 : position === 'bottom' ? 1 : 0.5)
      await expect
        .poll(() => book.evaluate((element) => parseFloat(element.style.getPropertyValue('--book-jacket-top'))))
        .toBeCloseTo(expectedTop, 1)
      await expect(mesh).toHaveAttribute('data-book-mesh-ready', 'true')
      await expect(book).toHaveAttribute('aria-busy', 'false')
      expect(await canvas.evaluate((element) => element.isConnected)).toBe(true)
      expect(await stage.evaluate((element) => element.isConnected)).toBe(true)
      return { height: expectedHeight, top: expectedTop }
    }
    const assertSnapshot = async (side: 'front' | 'back', layout: { height: number; top: number }) => {
      const image = page.locator(`.bookFlipStage [data-book-${side}-snapshot]`)
      await expect(image).toHaveAttribute('src', /^data:image/)
      const src = (await image.getAttribute('src'))!
      const { data, info } = await sharp(Buffer.from(src.split(',')[1], 'base64'))
        .ensureAlpha()
        .raw()
        .toBuffer({ resolveWithObject: true })
      const caseRows: number[] = []
      const paperRows: number[] = []
      for (let y = 0; y < info.height; y++) {
        const offset = (y * info.width + Math.floor(info.width * 0.5)) * info.channels
        const [r, g, b, alpha] = data.subarray(offset, offset + 4)
        if (alpha < 245) continue
        caseRows.push(y)
        if (r - g > 45 && r - b > 70) paperRows.push(y)
      }
      const first = caseRows[0]
      const pixelHeight = caseRows.at(-1)! - first + 1
      expect(paperRows.length, `${side} must show the real short 3D jacket shell`).toBeGreaterThan(30)
      expect(paperRows.length / pixelHeight).toBeCloseTo(layout.height / fullHeight, 1)
      expect((paperRows[0] - first) / pixelHeight).toBeCloseTo(layout.top / fullHeight, 1)
      expect(caseRows.length - paperRows.length, 'original case art should remain beyond the band').toBeGreaterThan(
        pixelHeight * 0.4
      )
    }
    const assertReturn = async (side: 'front' | 'back', layout: { height: number; top: number }) => {
      const flap = page.locator(`[data-book-jacket-flap="${side}"]`)
      await expect(flap).toBeVisible()
      await expect(flap.locator('xpath=ancestor::*[@data-book-binding][1]')).toHaveAttribute(
        'data-book-binding',
        `${side}-inside-cover`
      )
      await expect(flap.locator('xpath=ancestor::*[@data-density][1]')).toHaveAttribute('data-density', 'hard')
      const bounds = (await flap.boundingBox())!
      const board = await page
        .locator('[class*="spreadBoards"] > div:visible')
        .nth(mode === 'double' && side === 'back' ? 1 : 0)
        .boundingBox()
      const footprint = await page
        .locator('[class*="spreadBoards"] > div:visible > [class*="jacketBoardEdge"]')
        .nth(mode === 'double' && side === 'back' ? 1 : 0)
        .boundingBox()
      expect(bounds.height).toBeCloseTo(layout.height, 0)
      expect(bounds.y - board!.y).toBeCloseTo(layout.top - 5, 0)
      expect(bounds.y).toBeCloseTo(footprint!.y, 0)
      expect(bounds.height).toBeCloseTo(footprint!.height, 0)
      await expect(page.locator('[data-book-binding="front-endpaper"] [data-book-jacket-flap]')).toHaveCount(0)
      await expect(page.locator('[data-book-binding="back-endpaper"] [data-book-jacket-flap]')).toHaveCount(0)
    }
    for (const position of ['top', 'center', 'bottom'] as const) {
      const previous = await page.locator('.bookFlipStage [data-book-front-snapshot]').getAttribute('src')
      const layout = await configure(position === 'center' ? 180 : '36%', position)
      await expect(page.locator('.bookFlipStage [data-book-front-snapshot]')).not.toHaveAttribute('src', previous!)
      await assertSnapshot('front', layout)
      await expect(page.getByRole('button', { name: '俯视', exact: true })).toHaveAttribute('aria-pressed', 'true')
    }
    await page.getByRole('button', { name: /拖动旋转封面或点击打开/ }).click()
    await expect(page.locator('[data-book-animating]')).toHaveCount(0)
    for (const position of ['bottom', 'center', 'top'] as const) {
      const layout = await configure('36%', position)
      await assertReturn('front', layout)
    }
    await page.locator('[data-interactive-book]').press('End')
    await expect(page.getByRole('region', { name: '封底内页', exact: true })).toBeVisible()
    const layout = await configure('36%', 'bottom')
    await assertReturn('back', layout)
    await page.getByRole('button', { name: '翻到封底', exact: true }).click()
    await expect(book).toHaveAttribute('aria-busy', 'false')
    await assertSnapshot('back', layout)
    await mesh.locator('canvas').evaluate((canvas: HTMLCanvasElement) => {
      canvas.getContext('webgl2')!.getExtension('WEBGL_lose_context')!.loseContext()
    })
    await expect(mesh).toHaveAttribute('data-book-mesh-ready', 'false')
    const band = page.locator('.bookFlipStage > [aria-hidden="false"] [class*="jacketOverlay"]')
    await expect(band).toBeVisible()
    const fallback = await band.evaluate((element) => {
      const bounds = element.getBoundingClientRect()
      const face = element.parentElement!.getBoundingClientRect()
      return { height: bounds.height / face.height, top: (bounds.top - face.top) / face.height }
    })
    expect(fallback.height).toBeCloseTo(0.36, 1)
    expect(fallback.top).toBeCloseTo(0.64, 1)
    await page.getByRole('button', { name: '封面', exact: true }).click()
    await expect(page.locator('[class*="turnoverSpine"] [class*="jacketOverlay"]')).toBeAttached()
    await expect(page.getByRole('button', { name: /拖动旋转封面或点击打开/ })).toBeVisible()
    await expect(band).toBeVisible()
  })
}

test('paper fore-edges travel with soft leaves through both pastedown turn directions', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 900 })
  await page.goto(
    '/iframe.html?id=components-stateless-interactivebook--hardcover-architecture&viewMode=story&args=mode:single;defaultOpen:true'
  )
  await updateBookDesign(page, 'components-stateless-interactivebook--hardcover-architecture', {
    paper: { thickness: 64 },
  })
  await expect(page.locator('[data-book-mesh-ready="true"]')).toHaveCount(1)
  const book = page.locator('[data-book-preview-surface]')
  for (const direction of ['下一页', '上一页']) {
    const turning = book.evaluate(
      (book) =>
        new Promise<boolean[]>((resolve) => {
          const samples: boolean[] = []
          let started = false
          const record = () => {
            const active = book.hasAttribute('data-book-animating')
            started ||= active
            if (active)
              samples.push(
                [...book.querySelectorAll('[class*="readingPageLayers"]')].every((layer) =>
                  Boolean(layer.closest('.bookFlipStage > [data-density="soft"]'))
                )
              )
            if (started && !active) {
              observer.disconnect()
              resolve(samples)
            }
          }
          const observer = new MutationObserver(record)
          observer.observe(book, { attributes: true, attributeFilter: ['style', 'data-book-animating'] })
        })
    )
    await page.getByRole('button', { name: direction, exact: true }).click()
    const samples = await turning
    expect(samples.length).toBeGreaterThan(2)
    expect(samples.every(Boolean), 'paper edges must share the rotating leaf clipping and occlusion').toBe(true)
  }
})

for (const mode of ['double', 'single']) {
  test(`reading fore-edges keep fixed page, board and jacket bounds while inset paper stacks transfer in ${mode} mode`, async ({
    page,
  }) => {
    test.setTimeout(60_000)
    if (mode === 'single') await page.setViewportSize({ width: 375, height: 900 })
    await page.goto(
      `/iframe.html?id=components-stateless-interactivebook--hardcover-architecture&viewMode=story&args=mode:${mode};defaultOpen:true`
    )
    await updateBookDesign(page, 'components-stateless-interactivebook--hardcover-architecture', {
      paper: { thickness: 64 },
    })
    await expect(page.locator('[data-book-mesh-ready="true"]')).toHaveCount(1)
    const book = page.locator('[data-book-preview-surface]')
    const measure = () =>
      book.evaluate((book) => {
        const trim = book.getBoundingClientRect()
        const boards = [...book.querySelectorAll<HTMLElement>('[class*="spreadBoards"] > div')].filter(
          (board) => getComputedStyle(board).display !== 'none'
        )
        const sheets = [...book.querySelectorAll<HTMLElement>('.bookFlipStage > [aria-hidden="false"]')]
        return {
          width: trim.width,
          left: trim.left,
          sides: boards.map((board, index) => {
            const bounds = board.getBoundingClientRect()
            const boardStyle = getComputedStyle(board, '::before')
            const paper = sheets[index].getBoundingClientRect()
            const edge = sheets[index].querySelector('[class*="readingPageLayers"] > span')?.getBoundingClientRect()
            const jacket = board.querySelector('[class*="jacketBoardEdge"]')!.getBoundingClientRect()
            return {
              boardLeft: bounds.left + Number.parseFloat(boardStyle.left),
              boardRight: bounds.right - Number.parseFloat(boardStyle.right),
              paperOuter: boards.length === 2 && index === 0 ? (edge ?? paper).left : (edge ?? paper).right,
              jacketLeft: jacket.left,
              jacketRight: jacket.right,
              depth: edge?.width ?? 0,
              topTrim: (edge ?? paper).top - trim.top,
              bottomTrim: (edge ?? paper).bottom - trim.bottom,
            }
          }),
        }
      })
    const settled = async () => {
      await expect(page.locator('[data-book-open]')).toHaveAttribute('data-book-open', 'true')
      await expect(book.locator('.bookFlipStage > [aria-hidden="false"]')).toHaveCount(mode === 'single' ? 1 : 2)
      await expect(page.locator('[data-book-animating]')).toHaveCount(0)
      return measure()
    }
    const first = await settled()
    if (mode === 'single') {
      expect(first.sides[0].depth).toBe(0)
      await page.getByRole('button', { name: '下一页', exact: true }).click()
      await expect(page.getByRole('region', { name: '前环衬', exact: true })).toBeVisible()
    }
    const early = await settled()
    expect(early.sides.at(-1)!.depth, 'the unread side should retain a visible layered cross-section').toBeGreaterThan(
      10
    )
    expect(early.sides.at(-1)!.depth).toBeLessThanOrEqual(14.1)
    if (mode === 'double')
      expect(first.sides[0].depth, 'the first pastedown should have only a thin edge').toBeLessThan(2)
    const assertBounds = (sample: typeof first) => {
      expect(Math.abs(sample.width - first.width)).toBeLessThan(0.1)
      expect(Math.abs(sample.left - first.left)).toBeLessThan(0.1)
      for (const [index, side] of sample.sides.entries()) {
        for (const edge of ['boardLeft', 'boardRight', 'paperOuter', 'jacketLeft', 'jacketRight'] as const)
          expect(
            Math.abs(side[edge] - first.sides[index][edge]),
            `${mode} ${index} ${edge} should stay fixed`
          ).toBeLessThan(0.1)
        expect(Math.abs(side.topTrim)).toBeLessThan(0.1)
        expect(Math.abs(side.bottomTrim)).toBeLessThan(0.1)
        expect(side.boardLeft).toBeGreaterThanOrEqual(0)
        expect(side.boardRight).toBeLessThanOrEqual(mode === 'single' ? 375 : 1400)
      }
    }
    await page.getByRole('button', { name: '进入目录', exact: true }).click()
    await page.getByRole('button', { name: /跳转至第 \d+ 页：第二章 观海/ }).click()
    await expect(page.getByRole('heading', { name: '第二章 观海', exact: true })).toBeVisible()
    const middle = await settled()
    assertBounds(middle)
    // Record intermediate ordinary-page frames as well as the settled spreads.
    const duringTurn = book.evaluate(
      (book) =>
        new Promise<Array<{ left: number; right: number }[]>>((resolve) => {
          const samples: Array<{ left: number; right: number }[]> = []
          let started = false
          const record = () => {
            const turning = book.hasAttribute('data-book-animating')
            started ||= turning
            samples.push(
              [...book.querySelectorAll<HTMLElement>('[class*="spreadBoards"] > div')]
                .filter((board) => getComputedStyle(board).display !== 'none')
                .map((board) => {
                  const bounds = board.getBoundingClientRect()
                  const style = getComputedStyle(board, '::before')
                  return {
                    left: bounds.left + Number.parseFloat(style.left),
                    right: bounds.right - Number.parseFloat(style.right),
                  }
                })
            )
            if (started && !turning) {
              observer.disconnect()
              resolve(samples)
            }
          }
          const observer = new MutationObserver(record)
          observer.observe(book, { attributes: true, attributeFilter: ['style', 'data-book-animating'] })
        })
    )
    await page.getByRole('button', { name: '下一页', exact: true }).click()
    const frames = await duringTurn
    expect(frames.length).toBeGreaterThan(2)
    for (const frame of frames)
      for (const [index, side] of frame.entries()) {
        expect(Math.abs(side.left - first.sides[index].boardLeft)).toBeLessThan(0.1)
        expect(Math.abs(side.right - first.sides[index].boardRight)).toBeLessThan(0.1)
      }
    await page.locator('[data-interactive-book]').press('End')
    await expect(page.getByRole('button', { name: '翻到封底', exact: true })).toBeVisible()
    const last = await settled()
    assertBounds(last)
    expect(last.sides.at(-1)!.depth).toBeLessThan(early.sides.at(-1)!.depth)
    if (mode === 'double') {
      expect(last.sides[0].depth).toBeGreaterThan(10)
      const total = first.sides[0].depth + first.sides[1].depth
      for (const sample of [middle, last])
        expect(Math.abs(sample.sides[0].depth + sample.sides[1].depth - total)).toBeLessThan(1)
    }
    await page.locator('[data-interactive-book]').press('Home')
    await page.getByRole('button', { name: /拖动旋转封面或点击打开/ }).click()
    await expect(page.getByRole('region', { name: '封面内页', exact: true })).toBeVisible()
    assertBounds(await settled())
    for (const decoration of await page.locator('[class*="readingPageLayers"], [class*="spreadBoards"]').all())
      await expect(decoration).toHaveCSS('pointer-events', 'none')
  })
}

test('the single-page fore-edge fits a narrow reader and jacket spine copy has physical end margins', async ({
  page,
}) => {
  await page.setViewportSize({ width: 375, height: 900 })
  await page.goto(
    '/iframe.html?id=components-stateless-interactivebook--hardcover-architecture&viewMode=story&args=mode:single;defaultOpen:true'
  )
  await updateBookDesign(page, 'components-stateless-interactivebook--hardcover-architecture', {
    paper: { thickness: 64 },
  })
  await expect(page.locator('[data-book-mesh-ready="true"]')).toHaveCount(1)
  const paperStack = page.locator('.bookFlipStage > [aria-hidden="false"] [class*="readingPageLayers"]')
  const layers = paperStack.locator('span')
  const assertFits = async () => {
    await expect(layers.first()).toBeVisible()
    for (const layer of await layers.all()) {
      const box = (await layer.boundingBox())!
      expect(box.x).toBeGreaterThanOrEqual(0)
      expect(box.x + box.width).toBeLessThanOrEqual(375)
      await expect(layer).toHaveCSS('pointer-events', 'none')
    }
  }
  await expect(paperStack).toHaveCount(0)
  await page.getByRole('button', { name: '下一页', exact: true }).click()
  await expect(page.getByRole('region', { name: '前环衬', exact: true })).toBeVisible()
  await expect(page.locator('[data-book-animating]')).toHaveCount(0)
  await assertFits()
  await page.locator('[data-interactive-book]').press('End')
  await expect(page.getByRole('button', { name: '翻到封底', exact: true })).toBeVisible()
  await expect(paperStack).toHaveCount(0)
  await page.getByRole('button', { name: '上一页', exact: true }).click()
  await expect(page.getByRole('region', { name: '后环衬', exact: true })).toBeVisible()
  await expect(page.locator('[data-book-animating]')).toHaveCount(0)
  await assertFits()
  await page.getByRole('button', { name: '合上书籍', exact: true }).click()
  const spine = page.locator('[class*="bindingSpine"] [data-book-jacket-face] > div')
  await expect(spine).toHaveText('山海之间山海文库')
  const inset = await spine.evaluate((element) => {
    const style = getComputedStyle(element)
    return {
      top: Number.parseFloat(style.paddingTop),
      bottom: Number.parseFloat(style.paddingBottom),
      width: element.clientWidth,
      scrollWidth: element.scrollWidth,
    }
  })
  expect(inset.top).toBeGreaterThanOrEqual(26)
  expect(inset.bottom).toBeGreaterThanOrEqual(26)
  expect(inset.scrollWidth).toBeLessThanOrEqual(inset.width)
})

for (const mode of ['double', 'single']) {
  test(`the jacket wraps both board fore-edges and pages occlude the full ribbon in ${mode} mode`, async ({ page }) => {
    test.setTimeout(60_000)
    if (mode === 'single') await page.setViewportSize({ width: 375, height: 900 })
    await page.goto(
      `/iframe.html?id=components-stateless-interactivebook--hardcover-architecture&viewMode=story&args=mode:${mode};defaultOpen:true`
    )
    await updateBookDesign(page, 'components-stateless-interactivebook--hardcover-architecture', {
      backCover: { color: '#6e3949' },
    })
    await expect(page.locator('[data-book-mesh-ready="true"]')).toHaveCount(1)
    const frontWrap = page.locator('[data-book-jacket-wrap="front"]')
    const rearWrap = page.locator('[data-book-jacket-wrap="back"]')
    const ribbon = page.locator('[data-book-ribbon="page"]')
    const strand = page.locator('[data-book-ribbon="strand"]')
    const samplePixel = async (x: number, y: number) => {
      const { data } = await sharp(await page.screenshot())
        .extract({ left: Math.round(x), top: Math.round(y), width: 1, height: 1 })
        .removeAlpha()
        .raw()
        .toBuffer({ resolveWithObject: true })
      return [...data]
    }
    const checkWrap = async (side: 'front' | 'back') => {
      await expect(page.locator('[data-book-animating]')).toHaveCount(0)
      // A pastedown exposes the hard board and its jacket, so a paper stack must not paint over the flap.
      await expect(page.locator('.bookFlipStage > [data-density="hard"] [class*="readingPageLayers"]')).toHaveCount(0)
      const wrap = side === 'front' ? frontWrap : rearWrap
      await expect(wrap).toBeVisible()
      const fold = (await wrap.boundingBox())!
      const flap = (await page.getByRole('region', { name: side === 'front' ? '前勒口' : '后勒口' }).boundingBox())!
      expect(Math.abs(fold.y - flap.y)).toBeLessThan(0.1)
      expect(Math.abs(fold.y + fold.height - flap.y - flap.height)).toBeLessThan(0.1)
      const inside = (await page
        .getByRole('region', { name: side === 'front' ? '封面内页' : '封底内页' })
        .boundingBox())!
      expect(flap.y).toBeLessThan(inside.y - 2)
      expect(flap.y + flap.height).toBeGreaterThan(inside.y + inside.height + 2)
      const rim = await page
        .locator('[class*="spreadBoards"] > div')
        .nth(mode === 'single' || side === 'back' ? 1 : 0)
        .evaluate((board) => {
          const bounds = board.getBoundingClientRect()
          const outer = getComputedStyle(board, '::before')
          return {
            top: bounds.top + Number.parseFloat(outer.top),
            bottom: bounds.bottom - Number.parseFloat(outer.bottom),
          }
        })
      expect(Math.abs(flap.y - rim.top)).toBeLessThan(0.1)
      expect(Math.abs(flap.y + flap.height - rim.bottom)).toBeLessThan(0.1)
      expect(fold.x).toBeGreaterThanOrEqual(0)
      expect(fold.x + fold.width).toBeLessThanOrEqual(mode === 'single' ? 375 : 1400)
      if (side === 'front') expect(fold.x + fold.width).toBeGreaterThanOrEqual(flap.x)
      else expect(fold.x).toBeLessThanOrEqual(flap.x + flap.width)
      await expect(wrap).toHaveCSS('pointer-events', 'none')
      // Paper must cover the board at both corners, with no exposed cloth step across the flap.
      for (const y of [flap.y + 2, flap.y + flap.height - 3]) {
        const color = await samplePixel(flap.x + flap.width / 2, y)
        expect(Math.max(...color.map((channel, index) => Math.abs(channel - [243, 239, 223][index])))).toBeLessThan(35)
      }
    }
    const checkRims = async (frontInside = false) => {
      await expect(page.locator('[data-book-animating]')).toHaveCount(0)
      const exposed = await page.locator('[class*="spreadBoards"] > div:visible').evaluateAll((boards) =>
        boards.flatMap((board, index, all) => {
          const bounds = board.getBoundingClientRect()
          const style = getComputedStyle(board)
          const overhang = Number.parseFloat(style.getPropertyValue('--book-overhang'))
          const thickness = Number.parseFloat(style.getPropertyValue('--book-board-thickness'))
          const fractions = all.length === 1 ? [0.5, 0.83] : index === 0 ? [0.65, 0.17] : [0.35, 0.83]
          return fractions.flatMap((fraction, sample) =>
            [
              bounds.top - overhang + thickness / 2,
              bounds.bottom + overhang - thickness / 2,
              ...(sample === 1 ? [Math.ceil(bounds.bottom + overhang)] : []),
            ].map((y) => ({
              x: bounds.left + bounds.width * fraction,
              y,
              front: all.length === 2 && index === 0,
              covered: sample === 1,
            }))
          )
        })
      )
      for (const point of exposed) {
        const color = await samplePixel(point.x, point.y)
        // The flap covers only part of the board. Exposed head/tail rims keep each case's own color.
        const expected = point.covered
          ? [243, 239, 223]
          : point.front || (mode === 'single' && frontInside)
            ? [25, 60, 69]
            : [110, 57, 73]
        const difference = Math.max(...color.map((channel, index) => Math.abs(channel - expected[index])))
        // Include the very bottom row: a case-colored outline must not leak under either paper flap.
        expect(difference).toBeLessThan(point.covered ? 40 : 25)
      }
    }
    await checkWrap('front')
    await checkRims(true)
    if (mode === 'single') await page.getByRole('button', { name: '下一页', exact: true }).click()
    await expect(page.getByRole('region', { name: '前环衬', exact: true })).toBeVisible()
    await expect(page.locator('[data-book-animating]')).toHaveCount(0)
    await expect(ribbon).toBeVisible()
    const body = (await ribbon.boundingBox())!
    const endpaper = (await page.getByRole('region', { name: '前环衬', exact: true }).boundingBox())!
    const full = (await strand.boundingBox())!
    expect(Math.abs(body.y - endpaper.y)).toBeLessThan(1.1)
    expect(Math.abs(body.height - endpaper.height)).toBeLessThan(2.1)
    expect(full.y).toBeLessThan(endpaper.y)
    const exposedTail = full.y + full.height - (endpaper.y + endpaper.height)
    expect(exposedTail).toBeGreaterThanOrEqual(18)
    expect(exposedTail).toBeLessThanOrEqual(20)
    const bookBounds = (await page.locator('[data-book-preview-surface]').boundingBox())!
    const spineX = bookBounds.x + (mode === 'double' ? bookBounds.width / 2 : 0)
    const { data: ribbonPixels, info: ribbonImage } = await sharp(await page.screenshot())
      .removeAlpha()
      .raw()
      .toBuffer({ resolveWithObject: true })
    const redRow = (y: number) => {
      const points: number[] = []
      for (let x = Math.floor(spineX); x < Math.ceil(spineX + 32); x++) {
        const offset = (Math.round(y) * ribbonImage.width + x) * ribbonImage.channels
        const [r, g, b] = ribbonPixels.subarray(offset, offset + 3)
        if (r - g > 40 && r - b > 45) points.push(x)
      }
      return points
    }
    const gaps: number[] = []
    for (let y = Math.round(bookBounds.y) - 1; y <= Math.round(bookBounds.y + bookBounds.height) + 12; y++) {
      if (redRow(y).length < 2) gaps.push(y - Math.round(bookBounds.y))
    }
    expect(gaps, 'the ribbon must cross both paper borders without a missing row').toEqual([])
    const centerAt = (y: number) => {
      const points = redRow(y)
      return points.reduce((sum, x) => sum + x, 0) / points.length
    }
    const centers = [0.12, 0.35, 0.62, 0.84].map((fraction) => centerAt(bookBounds.y + bookBounds.height * fraction))
    expect(centers[1] - centers[2], 'the satin should bend back gently across the page').toBeGreaterThan(1)
    expect(
      Math.abs(centerAt(bookBounds.y + bookBounds.height + 12) - centerAt(bookBounds.y + bookBounds.height + 7)),
      'the end of the short free tail should hang downward'
    ).toBeLessThan(1.6)
    const pixel = async (x: number, y: number) => {
      const data = await samplePixel(x, y)
      return data[0] - Math.max(data[1], data[2])
    }
    const middleY = body.y + body.height / 2
    const middleX = centerAt(middleY)
    const tailY = bookBounds.y + bookBounds.height + 10
    const tailX = centerAt(tailY)
    expect(await pixel(middleX, middleY)).toBeGreaterThan(35)
    await page.getByRole('button', { name: '下一页', exact: true }).click()
    await expect(page.locator('[data-book-animating]')).toHaveCount(0)
    await expect(ribbon).toBeHidden()
    await checkRims()
    expect(await pixel(middleX, middleY)).toBeLessThan(30)
    expect(await pixel(tailX, tailY)).toBeGreaterThan(35)
    await page.locator('[data-interactive-book]').press('End')
    await expect(page.getByRole('region', { name: '封底内页', exact: true })).toBeVisible()
    await checkWrap('back')
    await checkRims()
    await page.getByRole('button', { name: '翻到封底', exact: true }).click()
    await page.getByRole('switch', { name: '护封', exact: true }).click()
    await expect(page.getByRole('switch', { name: '护封', exact: true })).toBeEnabled()
    await expect(page.locator('[data-book-jacket-wrap]')).toHaveCount(0)
    await page.getByRole('button', { name: /点击返回.*末页/ }).click()
    await expect(rearWrap).toHaveCount(0)
    await expect(page.getByRole('region', { name: '封底内页', exact: true })).toBeVisible()
    await page.getByRole('button', { name: '翻到封底', exact: true }).click()
    await page.getByRole('switch', { name: '护封', exact: true }).click()
    await expect(page.getByRole('switch', { name: '护封', exact: true })).toBeEnabled()
    await page.getByRole('button', { name: /点击返回.*末页/ }).click()
    await checkWrap('back')
    await checkRims()
  })

  test(`the complete hardcover jacket stays attached to its boards and can be removed in ${mode} mode`, async ({
    page,
  }) => {
    test.setTimeout(60_000)
    await page.goto(
      `/iframe.html?id=components-stateless-interactivebook--hardcover-architecture&viewMode=story&args=mode:${mode}`
    )
    const book = page.locator('[data-interactive-book]')
    const mesh = page.locator('[data-book-mesh]')
    await expect(book).toHaveAttribute('aria-busy', 'false')
    await expect(mesh).toHaveAttribute('data-book-mesh-ready', 'true')
    const canvas = (await mesh.locator('canvas').elementHandle())!
    const stage = (await page.locator('.bookFlipStage').elementHandle())!
    const sameBook = async () => {
      expect(await canvas.evaluate((element) => element.isConnected)).toBe(true)
      expect(await stage.evaluate((element) => element.isConnected)).toBe(true)
    }
    await page.getByRole('button', { name: '俯视', exact: true }).click()
    const frontSnapshot = page.locator('.bookFlipStage [data-book-front-snapshot]')
    const jacketSnapshot = await frontSnapshot.getAttribute('src')
    const detach = page.getByRole('switch', { name: '护封', exact: true })
    await detach.click()
    await expect(book).toHaveAttribute('data-book-jacket', 'removed')
    await expect(page.getByRole('switch', { name: '护封', exact: true })).toBeEnabled()
    await expect(frontSnapshot).toHaveAttribute('src', /^data:image/)
    expect(await frontSnapshot.getAttribute('src')).not.toBe(jacketSnapshot)
    await expect(page.getByRole('button', { name: '俯视', exact: true })).toHaveAttribute('aria-pressed', 'true')
    await sameBook()
    await page.getByRole('switch', { name: '护封', exact: true }).click()
    await expect(detach).toBeEnabled()
    await sameBook()
    await page.getByRole('button', { name: /拖动旋转封面或点击打开/ }).click()
    const front = page.getByRole('region', { name: '前勒口', exact: true })
    await expect(front).toContainText('行走时记录看见的事')
    await expect(page.getByRole('heading', { name: '山海书房', exact: true })).toBeVisible()
    await expectBindingToFit(page)
    await expect(front.locator('xpath=ancestor::*[@data-density][1]')).toHaveAttribute('data-density', 'hard')
    if (mode === 'single') {
      await page.getByRole('button', { name: '下一页', exact: true }).click()
      await expect(page.getByRole('region', { name: '前环衬', exact: true })).toBeVisible()
      await expect(front).toBeHidden()
    }
    await page.getByRole('button', { name: '进入目录', exact: true }).click()
    await page.getByRole('button', { name: '跳转至第 1 页：第一章 山行', exact: true }).click()
    await expect(page.getByRole('group', { name: '书籍阅读控制' })).toContainText(/1(?:–2)?\s*\/\s*6/)
    await sameBook()
    await page.locator('[data-interactive-book]').press('End')
    await expect(page.getByRole('region', { name: '后勒口', exact: true })).toContainText('下一次出发的念头')
    await expectBindingToFit(page)
    await page.getByRole('button', { name: '翻到封底', exact: true }).click()
    await expect(detach).toBeEnabled()
    await detach.click()
    await expect(page.getByRole('switch', { name: '护封', exact: true })).toBeEnabled()
    await expect(page.getByRole('group', { name: '书籍阅读控制' })).toContainText('封底')
    await sameBook()
    await page.getByRole('button', { name: /点击返回.*末页/ }).click()
    await expect(page.getByRole('button', { name: '从头阅读', exact: true })).toBeVisible()
    await expect(page.getByRole('region', { name: '后勒口', exact: true })).toHaveCount(0)
    await page.getByRole('button', { name: '从头阅读', exact: true }).click()
    await expect(page.getByRole('heading', { name: '山海书房', exact: true })).toBeVisible()
    await sameBook()
  })
}

for (const mode of ['double', 'single']) {
  test(`ribbon colors and gradients survive page occlusion, closing and WebGL fallback in ${mode} mode`, async ({
    page,
  }) => {
    test.setTimeout(60_000)
    if (mode === 'single') await page.setViewportSize({ width: 375, height: 900 })
    await page.goto(
      `/iframe.html?id=components-stateless-interactivebook--gradient-ribbon&viewMode=story&args=mode:${mode}`
    )
    await expect(page.locator('[data-book-mesh-ready="true"]')).toHaveCount(1)
    if (mode === 'single') await page.getByRole('button', { name: '下一页', exact: true }).click()
    const ribbon = page.locator('[data-book-ribbon="page"]')
    await expect(ribbon).toBeVisible()
    await expect(page.locator('[data-book-animating]')).toHaveCount(0)
    const bounds = (await ribbon.boundingBox())!
    const sampleRow = async (y: number) => {
      const { data, info } = await sharp(await page.screenshot())
        .removeAlpha()
        .raw()
        .toBuffer({ resolveWithObject: true })
      let best = [0, 0, 0]
      for (let x = Math.ceil(bounds.x + 1); x < Math.floor(bounds.x + bounds.width - 1); x++) {
        const index = (Math.round(y) * info.width + x) * info.channels
        const pixel = Array.from(data.subarray(index, index + 3))
        if (Math.max(...pixel) - Math.min(...pixel) > Math.max(...best) - Math.min(...best)) best = pixel
      }
      return best
    }
    const top = await sampleRow(bounds.y + bounds.height * 0.15)
    const middle = await sampleRow(bounds.y + bounds.height * 0.5)
    const bottom = await sampleRow(bounds.y + bounds.height * 0.95)
    expect(top[0] - top[2], 'the upper cloth should have the first rose color').toBeGreaterThan(35)
    expect(middle[0] - middle[2], 'the middle cloth should pass through the gold stop').toBeGreaterThan(45)
    expect(middle[1] - middle[2]).toBeGreaterThan(25)
    expect(bottom[2] - bottom[0], 'the lower cloth should reach the final blue color').toBeGreaterThan(20)
    const tailY = bounds.y + bounds.height + 10
    await page.getByRole('button', { name: '下一页', exact: true }).click()
    await expect(page.locator('[data-book-animating]')).toHaveCount(0)
    await expect(ribbon).toBeHidden()
    const tail = await sampleRow(tailY)
    expect(tail[2] - tail[0], 'only the blue tail should remain outside the covering page').toBeGreaterThan(35)
    await page.getByRole('button', { name: '合上书籍', exact: true }).click()
    const book = page.locator('[data-interactive-book]')
    const mesh = page.locator('[data-book-mesh]')
    await expect(book).toHaveAttribute('aria-busy', 'false')
    await expect(mesh).toHaveAttribute('data-book-mesh-active', 'true')
    // The canvas can extend outside a narrow viewport. An element screenshot
    // scrolls it and can hide the ribbon under the toolbar; sample the visible
    // canvas area in the unscrolled viewport instead.
    const canvasBounds = (await mesh.locator('canvas').boundingBox())!
    const { data: closedPixels, info: closedImage } = await sharp(await page.screenshot())
      .removeAlpha()
      .raw()
      .toBuffer({ resolveWithObject: true })
    let bluePixels = 0
    for (
      let y = Math.max(0, Math.ceil(canvasBounds.y));
      y < Math.min(closedImage.height, canvasBounds.y + canvasBounds.height);
      y++
    ) {
      for (
        let x = Math.max(0, Math.ceil(canvasBounds.x));
        x < Math.min(closedImage.width, canvasBounds.x + canvasBounds.width);
        x++
      ) {
        const index = (y * closedImage.width + x) * closedImage.channels
        const [r, g, b] = closedPixels.subarray(index, index + 3)
        if (b - r > 25 && b - g > 20) bluePixels++
      }
    }
    expect(bluePixels, 'the closed 3D ribbon should retain the blue gradient end').toBeGreaterThan(12)
    const viewportBounds = (await page.locator('[data-interactive-book-viewport]').boundingBox())!
    const tailBounds = (pixels: Buffer, image: { width: number; height: number; channels: number }) => {
      const points: Array<{ x: number; y: number }> = []
      for (
        let y = Math.max(0, Math.floor(viewportBounds.y + viewportBounds.height) - 2);
        y < Math.min(image.height, Math.ceil(viewportBounds.y + viewportBounds.height) + 25);
        y++
      ) {
        for (
          let x = Math.max(0, Math.floor(viewportBounds.x) - 15);
          x < Math.min(image.width, Math.ceil(viewportBounds.x + viewportBounds.width) + 15);
          x++
        ) {
          const index = (y * image.width + x) * image.channels
          const [r, g, b] = pixels.subarray(index, index + 3)
          if (b - r > 25 && b - g > 20) points.push({ x, y })
        }
      }
      return {
        count: points.length,
        left: Math.min(...points.map((point) => point.x)),
        right: Math.max(...points.map((point) => point.x)),
        bottom: Math.max(...points.map((point) => point.y)),
      }
    }
    const closedTail = tailBounds(closedPixels, closedImage)
    expect(closedTail.count).toBeGreaterThan(12)
    await page.evaluate(() => {
      document.querySelector<HTMLElement>('[data-book-mesh]')!.style.visibility = 'hidden'
      document.querySelector('[data-book-preview-surface]')!.removeAttribute('data-mesh-closed')
    })
    await expect(page.locator('[data-book-front-snapshot]')).toBeVisible()
    const { data: snapshotPixels, info: snapshotImage } = await sharp(await page.screenshot())
      .removeAlpha()
      .raw()
      .toBuffer({ resolveWithObject: true })
    const snapshotTail = tailBounds(snapshotPixels, snapshotImage)
    expect(snapshotTail.count).toBeGreaterThan(closedTail.count * 0.7)
    expect(Math.abs(snapshotTail.left - closedTail.left)).toBeLessThanOrEqual(2)
    expect(Math.abs(snapshotTail.right - closedTail.right)).toBeLessThanOrEqual(2)
    expect(Math.abs(snapshotTail.bottom - closedTail.bottom)).toBeLessThanOrEqual(2)
    await page.evaluate(() => {
      document.querySelector<HTMLElement>('[data-book-mesh]')!.style.visibility = ''
      document.querySelector('[data-book-preview-surface]')!.setAttribute('data-mesh-closed', 'true')
    })
    await mesh.locator('canvas').evaluate((canvas: HTMLCanvasElement) => {
      canvas.getContext('webgl2')!.getExtension('WEBGL_lose_context')!.loseContext()
    })
    await expect(mesh).toHaveAttribute('data-book-mesh-ready', 'false')
    const fallback = page.locator('[data-book-ribbon="fallback"]:visible')
    await expect(fallback).toBeVisible()
    await expect(fallback.locator('linearGradient[id$="-color"] stop')).toHaveCount(3)
    const updateRibbon = (ribbon: boolean | { color: string }) =>
      updateBookDesign(page, 'components-stateless-interactivebook--gradient-ribbon', { binding: { ribbon } })
    await updateRibbon(false)
    await expect(page.locator('[data-book-ribbon]')).toHaveCount(0)
    await updateRibbon({ color: '#267862' })
    await expect(fallback).toBeVisible()
    await expect(fallback.locator('g > g > path').first()).toHaveAttribute('fill', '#267862')
    await expect(fallback.locator('linearGradient[id$="-color"]')).toHaveCount(0)
  })
}

test('the optional jacket remains usable after WebGL failure and the flat case can omit binding decorations', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('/iframe.html?id=components-stateless-interactivebook--hardcover-architecture&viewMode=story')
  await expect(page.getByRole('switch', { name: '护封', exact: true })).toBeEnabled()
  await page.locator('[data-book-mesh] canvas').evaluate((canvas: HTMLCanvasElement) => {
    canvas.getContext('webgl2')!.getExtension('WEBGL_lose_context')!.loseContext()
  })
  await expect(page.locator('[data-book-mesh]')).toHaveAttribute('data-book-mesh-ready', 'false')
  await page.getByRole('switch', { name: '护封', exact: true }).click()
  await expect(page.getByRole('switch', { name: '护封', exact: true })).toBeEnabled()
  await page.getByRole('button', { name: /拖动旋转封面或点击打开/ }).click()
  await expect(page.getByRole('heading', { name: '山海书房', exact: true })).toBeVisible()
  await expect(page.getByRole('region', { name: '前勒口', exact: true })).toHaveCount(0)
  await page.goto(
    '/iframe.html?id=components-stateless-interactivebook--flat-spine-hardcover&viewMode=story&args=defaultOpen:true'
  )
  await expect(page.locator('[data-book-mesh-ready="true"]')).toHaveCount(1)
  await expect(page.locator('[data-interactive-book]')).toHaveAttribute('data-book-spine-shape', 'flat')
  await expect(page.locator('[data-book-binding-detail]')).toHaveCount(0)
})

test('the CSS case and open pastedown follow the configured joint width after WebGL failure', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  const grooves: Array<{ cover: number; inside: string }> = []
  for (const jointWidth of [3, 16]) {
    await page.goto(
      '/iframe.html?id=components-stateless-interactivebook--flat-spine-hardcover&viewMode=story&args=rotation:0;tilt:0'
    )
    await expect(page.locator('[data-book-mesh-ready="true"]')).toHaveCount(1)
    // Storybook's inferred named-object type ignores nested URL overrides. Use
    // its Controls event so this exercises actual public prop changes.
    await updateBookDesign(page, 'components-stateless-interactivebook--flat-spine-hardcover', {
      binding: { spine: 'flat', boardThickness: 3, overhang: 6, jointWidth, headband: false, ribbon: false },
    })
    await expect
      .poll(() =>
        page
          .locator('[data-interactive-book]')
          .evaluate((book) => (book as HTMLElement).style.getPropertyValue('--book-joint-width'))
      )
      .toBe(`${jointWidth}px`)
    await page.locator('[data-book-mesh] canvas').evaluate((canvas: HTMLCanvasElement) => {
      canvas.getContext('webgl2')!.getExtension('WEBGL_lose_context')!.loseContext()
    })
    await expect(page.locator('[data-book-mesh]')).toHaveAttribute('data-book-mesh-ready', 'false')
    const cover = await page
      .locator('.bookFlipStage > [aria-hidden="false"] [data-book-cover-finish]')
      .evaluate((element) => parseFloat(getComputedStyle(element, '::before').width))
    await page.getByRole('button', { name: /拖动旋转封面或点击打开/ }).click()
    const pastedown = page.getByRole('region', { name: '封面内页', exact: true })
    await expect(pastedown).toBeVisible()
    const inside = await pastedown.evaluate((element) => getComputedStyle(element, '::after').backgroundImage)
    grooves.push({ cover, inside })
  }
  expect(grooves[1].cover - grooves[0].cover).toBeGreaterThan(10)
  expect(grooves[1].inside).not.toBe(grooves[0].inside)
})

test('the jacket spine remains on the CSS book while turning from back to front after WebGL failure', async ({
  page,
}) => {
  await page.goto('/iframe.html?id=components-stateless-interactivebook--hardcover-architecture&viewMode=story')
  await expect(page.getByRole('switch', { name: '护封', exact: true })).toBeEnabled()
  await page.locator('[data-book-mesh] canvas').evaluate((canvas: HTMLCanvasElement) => {
    canvas.getContext('webgl2')!.getExtension('WEBGL_lose_context')!.loseContext()
  })
  await expect(page.locator('[data-book-mesh]')).toHaveAttribute('data-book-mesh-ready', 'false')
  await page.getByRole('button', { name: /拖动旋转封面或点击打开/ }).click()
  await expect(page.locator('[data-book-view="pages"]')).toHaveCount(1)
  await expect(page.locator('[data-book-animating]')).toHaveCount(0)
  await page.locator('[data-interactive-book]').press('End')
  await page.getByRole('button', { name: '翻到封底', exact: true }).click()
  await expect(page.getByRole('button', { name: '封面', exact: true })).toBeEnabled()
  await page.getByRole('button', { name: '封面', exact: true }).click()
  const spine = page.locator('[class*="turnoverSpine"] [data-book-jacket-face]')
  await expect(spine).toBeAttached()
  await expect(spine).toContainText('山海文库')
  await expect(page.getByRole('button', { name: /拖动旋转封面或点击打开/ })).toBeVisible()
})

async function expectBindingToFit(page: Page) {
  await expect(page.locator('[data-book-animating]')).toHaveCount(0)
  const outside = await page
    .locator('.bookFlipStage > [aria-hidden="false"] [data-book-binding]')
    .evaluateAll((regions) =>
      regions.flatMap((region) => {
        const bounds = region.getBoundingClientRect()
        return [...region.querySelectorAll('h2, p, dt, dd, img, button, [class*="plate"], [class*="imprintFooter"]')]
          .filter((element) => {
            // Jacket copy is intentionally clipped to the physical flap, not reflowed or scrolled.
            if (element.closest('[data-book-jacket-flap]')) return false
            const box = element.getBoundingClientRect()
            return (
              box.width > 0 &&
              box.height > 0 &&
              (box.left < bounds.left - 1 ||
                box.right > bounds.right + 1 ||
                box.top < bounds.top - 1 ||
                box.bottom > bounds.bottom + 1)
            )
          })
          .map((element) => `${region.getAttribute('data-book-binding')}: ${element.textContent}`)
      })
    )
  expect(outside).toEqual([])
}

for (const mode of ['double', 'single']) {
  test.describe(`InteractiveBook ${mode}`, () => {
    test.beforeEach(async ({ page }) => {
      await page.goto(
        `/iframe.html?id=components-stateless-interactivebook--publisher-cover-layout&viewMode=story&args=mode:${mode};defaultOpen:true`
      )
      // Wait for the real WebGL overlay: mocking it would miss pointer interception.
      await expect(page.locator('[data-book-mesh-ready="true"][data-book-mesh-active="false"]')).toHaveCount(1)
      await expect
        .poll(() => page.locator('.bookFlipStage').evaluate((element) => element.clientWidth))
        .toBeGreaterThan(mode === 'single' ? 300 : 600)
    })

    test('page corners curl and turn, and chapter buttons remain clickable', async ({ page }) => {
      test.setTimeout(45_000)
      // The single-page opening is the hard pastedown; curl the following free endpaper.
      if (mode === 'single') {
        await page.getByRole('button', { name: '下一页', exact: true }).click()
        await expect(page.getByRole('region', { name: '前环衬', exact: true })).toBeVisible()
        await expect(page.locator('[data-book-animating]')).toHaveCount(0)
      }
      const stage = page.locator('.bookFlipStage')
      const bounds = await stage.boundingBox()
      if (!bounds) throw new Error('The reading surface is missing')
      const corner = { x: bounds.x + bounds.width - 18, y: bounds.y + bounds.height - 18 }

      await page.mouse.move(corner.x, corner.y)
      await expect(stage).toHaveClass(/bookFlipSoftActive/)
      await page.mouse.click(corner.x, corner.y)
      await expect(page.getByRole('button', { name: '上一页', exact: true })).toBeEnabled()
      await expect(stage).not.toHaveClass(/bookFlipSoftActive/)
      await expect(page.locator('[data-book-animating]')).toHaveCount(0)

      const contents = stage.locator('[aria-hidden="false"]').getByRole('button', { name: '进入目录', exact: true })
      const reopen = async () => {
        await page.getByRole('button', { name: /拖动旋转封面或点击打开/ }).click()
        await expect(page.getByRole('region', { name: '封面内页', exact: true })).toBeVisible()
        await expect(page.locator('[data-book-animating]')).toHaveCount(0)
        await expect(page.getByRole('button', { name: '上一页', exact: true })).toBeDisabled()
        if (mode === 'single') await page.getByRole('button', { name: '下一页', exact: true }).click()
        await expect(contents).toBeVisible()
        await expect(page.locator('[data-book-animating]')).toHaveCount(0)
      }
      // Home closes the cover. The contents link is on the free endpaper.
      await page.locator('[data-interactive-book]').press('Home')
      await expect(page.locator('[data-book-mesh-ready="true"][data-book-mesh-active="true"]')).toHaveCount(1)
      await reopen()
      await contents.click()
      await page.getByRole('button', { name: '跳转至第 3 页：第二章：AI Agent 的工作原理', exact: true }).click()
      await expect(page.getByRole('group', { name: '书籍阅读控制' })).toContainText(/3(?:–4)?\s*\/\s*16/)

      await page.getByRole('button', { name: '合上书籍', exact: true }).click()
      await reopen()
    })

    test('last-page actions work before and after reopening the back cover', async ({ page }) => {
      await page.locator('[data-interactive-book]').press('End')
      const restart = page.getByRole('button', { name: '从头阅读', exact: true })
      await expect(restart).toBeVisible()
      await expect(page.locator('[data-book-mesh-ready="true"][data-book-mesh-active="false"]')).toHaveCount(1)
      await page.getByRole('button', { name: '翻到封底', exact: true }).click()
      await page.getByRole('button', { name: /点击返回.*末页/ }).click()
      await expect(restart).toBeVisible()
      await expect(page.locator('[data-book-mesh-ready="true"][data-book-mesh-active="false"]')).toHaveCount(1)
      await restart.click()
      await expect(page.getByRole('group', { name: '书籍阅读控制' })).toContainText('封面内页')
    })

    test('clicking the middle of the outer edges turns both ways without hovering a corner', async ({ page }) => {
      const stage = page.locator('.bookFlipStage')
      const bounds = await stage.boundingBox()
      if (!bounds) throw new Error('The reading surface is missing')
      await page.mouse.click(bounds.x + bounds.width - 18, bounds.y + bounds.height / 2)
      const previous = page.getByRole('button', { name: '上一页', exact: true })
      await expect(previous).toBeEnabled()
      await expect(stage).not.toHaveClass(/bookFlipSoftActive/)
      await page.mouse.click(bounds.x + 18, bounds.y + bounds.height / 2)
      await expect(previous).toBeDisabled()
    })

    test('the case and endpapers stay together while either cover closes or reopens', async ({ page }) => {
      const sampleHinge = () =>
        page.locator('[class*="bookWrapper"]').evaluate(
          (book) =>
            new Promise<{
              opacity: string
              perspective: string
              projection: string
              layers: string
            }>((resolve) => {
              const observer = new MutationObserver(() => {
                const openness = Number((book as HTMLElement).style.getPropertyValue('--book-openness'))
                // Sample while the cover is nearly upright, before either face lands.
                if (book.hasAttribute('data-cover-turning') && openness > 0.35 && openness < 0.6) {
                  observer.disconnect()
                  const rim = getComputedStyle(book.querySelector('[class*="spreadBoards"]')!)
                  const stage = getComputedStyle(book.querySelector('.bookFlipStage')!)
                  resolve({
                    opacity: rim.opacity,
                    perspective: rim.perspective,
                    projection: stage.perspective,
                    layers: stage.transformStyle,
                  })
                }
              })
              observer.observe(book, { attributes: true, attributeFilter: ['style'] })
            })
        )
      const checkHinge = async (sample: ReturnType<typeof sampleHinge>) => {
        const { opacity, perspective, projection, layers } = await sample
        expect(opacity).toBe('1')
        expect(perspective).not.toBe('none')
        expect(projection).toBe(perspective)
        expect(layers).toBe('flat')
      }
      for (const back of [false, true]) {
        if (back) {
          await page.locator('[data-interactive-book]').press('End')
          await expect(page.getByRole('button', { name: '从头阅读', exact: true })).toBeVisible()
        }
        const closing = sampleHinge()
        await page.getByRole('button', { name: back ? '翻到封底' : '合上书籍', exact: true }).click()
        await checkHinge(closing)
        await expect(page.locator('[data-book-mesh-active="true"]')).toHaveCount(1)
        const opening = sampleHinge()
        await page.getByRole('button', { name: back ? /点击返回.*末页/ : /拖动旋转封面或点击打开/ }).click()
        await checkHinge(opening)
        await expect(page.locator('[data-book-animating]')).toHaveCount(0)
        await expect(page.locator('[class*="spreadBoards"]')).toBeVisible()
      }
    })

    test('cover decorations join and leave the reading spread continuously', async ({ page }) => {
      const trackDecorations = () =>
        page.locator('[data-book-preview-surface]').evaluate((book) => {
          const elements = ['spreadBoards', 'readingPageLayers'].map((name) =>
            book.querySelector<HTMLElement>(`[class*="${name}"]`)!
          )
          const samples: number[][] = []
          const frames: Array<{ time: number; openness: number }> = []
          let started = false
          const capture = () => {
            const turning = book.hasAttribute('data-cover-turning')
            frames.push({
              time: performance.now(),
              openness: Number((book as HTMLElement).style.getPropertyValue('--book-openness')),
            })
            samples.push(
              elements.map((element) => {
                const style = getComputedStyle(element)
                return style.display === 'none' || style.visibility === 'hidden' ? 0 : Number(style.opacity)
              })
            )
            started ||= turning
            if (started && !turning) {
              observer.disconnect()
              resolve(samples)
            }
          }
          let resolve!: (samples: number[][]) => void
          const result = new Promise<number[][]>((done) => {
            resolve = done
          })
          const observer = new MutationObserver(capture)
          observer.observe(book, { attributes: true })
          capture()
          return result.then((samples) => ({ samples, frames }))
        })
      for (const back of [false, true]) {
        if (back) {
          await page.locator('[data-interactive-book]').press('End')
          await expect(page.getByRole('button', { name: '从头阅读', exact: true })).toBeVisible()
        }
        for (const closing of [true, false]) {
          await expect(page.locator('[data-book-animating]')).toHaveCount(0)
          const trace = trackDecorations()
          await page
            .getByRole('button', {
              name: closing ? (back ? '翻到封底' : '合上书籍') : back ? /点击返回.*末页/ : /拖动旋转封面或点击打开/,
              exact: closing,
            })
            .click()
          const { samples, frames } = await trace
          await test.info().attach(`decoration-${back ? 'back' : 'front'}-${closing ? 'close' : 'open'}`, {
            body: JSON.stringify({ samples, frames }),
            contentType: 'application/json',
          })
          for (let part = 0; part < 2; part++) {
            const opacity = samples.map((sample) => sample[part])
            expect(opacity.filter((value) => value > 0.01 && value < 0.99).length).toBeGreaterThan(2)
            expect(Math.max(...opacity.slice(1).map((value, index) => Math.abs(value - opacity[index])))).toBeLessThan(
              0.6
            )
            expect(opacity[0]).toBe(closing ? 1 : 0)
            expect(opacity.at(-1)).toBe(closing ? 0 : 1)
          }
          await expect(page.locator('[data-book-animating]')).toHaveCount(0)
        }
      }
    })

    test.describe('reduced motion', () => {
      test.use({ reducedMotion: 'reduce' })

      test('paper layers settle immediately when reduced motion is requested', async ({ page }) => {
        const book = page.locator('[data-book-preview-surface]')
        for (const key of ['End', 'Home']) {
          await book.evaluate((element) => {
            const previous = (element as HTMLElement).style.getPropertyValue('--book-read-progress')
            element.setAttribute('data-paper-layer-motion', 'pending')
            const observer = new MutationObserver(() => {
              if ((element as HTMLElement).style.getPropertyValue('--book-read-progress') === previous) return
              observer.disconnect()
              const layers = element.querySelector('[class*="readingPageLayers"]')!
              const moving = layers
                .getAnimations({ subtree: true })
                .filter((animation) => animation.playState === 'running').length
              element.setAttribute('data-paper-layer-motion', String(moving))
            })
            observer.observe(element, { attributes: true, attributeFilter: ['style'] })
          })
          await page.locator('[data-interactive-book]').press(key)
          await expect(book).toHaveAttribute('data-paper-layer-motion', '0')
        }
      })
    })
  })
}

async function swipe(client: CDPSession, from: { x: number; y: number }, to: { x: number; y: number }) {
  await client.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ ...from, id: 1 }] })
  for (let step = 1; step <= 10; step++) {
    // Input pacing is intentional: exercise a slow, real browser touch gesture.
    await new Promise((resolve) => setTimeout(resolve, 55))
    await client.send('Input.dispatchTouchEvent', {
      type: 'touchMove',
      touchPoints: [{ x: from.x + ((to.x - from.x) * step) / 10, y: from.y + ((to.y - from.y) * step) / 10, id: 1 }],
    })
  }
  await client.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
}

for (const mode of ['double', 'single']) {
  test(`the preface flows directly into contents without an empty page in ${mode} mode`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await page.goto(
      `/iframe.html?id=components-stateless-interactivebook--default&viewMode=story&args=mode:${mode};defaultOpen:true`
    )
    await expect(page.locator('[data-book-pagination-ready="true"]')).toHaveCount(1)
    const preface = page.getByRole('region', { name: '卷首', exact: true })
    for (let turn = 0; turn < 8 && !(await preface.isVisible()); turn++) {
      await page.getByRole('button', { name: '下一页', exact: true }).click()
      await expect(page.locator('[data-book-animating]')).toHaveCount(0)
    }
    await expect(preface).toBeVisible()
    if (mode === 'single') await page.getByRole('button', { name: '下一页', exact: true }).click()
    const contents = page.getByRole('list', { name: '章节目录，第 1 页' })
    await expect(contents).toBeVisible()
    await expect(page.getByRole('group', { name: '书籍阅读控制' })).toContainText('目录 1/2')
    await contents.getByRole('button', { name: '跳转至第 3 页：第二章：AI Agent 的工作原理', exact: true }).click()
    await expect(page.getByRole('group', { name: '书籍阅读控制' })).toContainText(/3(?:–4)?\s*\/\s*16/)
    await page.locator('[data-interactive-book]').press('End')
    await expect(page.getByRole('region', { name: '封底内页', exact: true })).toBeVisible()
    if (mode === 'double') await expect(page.getByRole('region', { name: '后环衬', exact: true })).toBeVisible()
  })

  test(`the complete hardcover appears together after the 3D renderer loads in ${mode} mode`, async ({
    page,
  }, testInfo) => {
    let releaseRenderer!: () => void
    const rendererPending = new Promise<void>((resolve) => {
      releaseRenderer = resolve
    })
    await page.route(/HardcoverScene.*\.(?:js|tsx)(?:\?.*)?$/, async (route) => {
      await rendererPending
      await route.continue()
    })
    await page.goto(
      `/iframe.html?id=components-stateless-interactivebook--leather-hardcover&viewMode=story&args=mode:${mode}`,
      {
        waitUntil: 'domcontentloaded',
      }
    )
    try {
      await expect(page.locator('[data-book-pagination-ready="true"]')).toBeVisible()
      await expect(page.locator('[data-book-mesh-ready="true"]')).toHaveCount(0)
      // The differently shaped CSS preview must not precede the complete 3D volume.
      await expect(page.getByRole('status')).toHaveText('正在准备书籍…')
      await expect(page.locator('[data-interactive-book-viewport]')).toBeHidden()
    } finally {
      releaseRenderer()
    }
    await expect(page.locator('[data-book-mesh-ready="true"][data-book-mesh-active="true"]')).toBeVisible()
    await expect(page.getByRole('status')).toHaveCount(0)
    await expect(page.locator('[class*="closedVolume"]')).toBeHidden()
    const preview = await page.locator('[data-interactive-book-viewport]').screenshot()
    await testInfo.attach('first-complete-preview', { body: preview, contentType: 'image/png' })
    const { width, height } = await sharp(preview).metadata()
    const center = await sharp(preview)
      .extract({ left: Math.floor((width! - 160) / 2), top: Math.floor((height! - 160) / 2), width: 160, height: 160 })
      .removeAlpha()
      .raw()
      .toBuffer()
    // A painted frame must include its artwork, rather than an empty black texture.
    expect(center.reduce((sum, channel) => sum + channel, 0) / center.length).toBeGreaterThan(15)
    await page.locator('[data-book-mesh] canvas').evaluate((canvas: HTMLCanvasElement) => {
      canvas.getContext('webgl2')!.getExtension('WEBGL_lose_context')!.loseContext()
    })
    await expect(page.locator('.bookFlipStage > [data-density]').first()).toBeVisible()
    await expect(page.locator('[class*="closedVolume"]')).toBeVisible()
  })

  test(`resizing a ready preview shows preparation feedback immediately in ${mode} mode`, async ({ page }) => {
    await page.goto(`/iframe.html?id=components-stateless-interactivebook--default&viewMode=story&args=mode:${mode}`)
    const book = page.locator('[data-interactive-book]')
    await expect(book.locator('[data-book-mesh-ready="true"]')).toBeVisible()
    await expect
      .poll(() => book.locator('[role="status"]').evaluate((node) => getComputedStyle(node.parentElement!).opacity))
      .toBe('0')
    const feedback = page.evaluate(
      () =>
        new Promise<{ opacity: number; visibility: string }>((resolve, reject) => {
          const root = document.querySelector('[data-interactive-book]')!
          const timeout = window.setTimeout(() => {
            observer.disconnect()
            reject(new Error('Resizing did not trigger preview preparation'))
          }, 5000)
          const observer = new MutationObserver(() => {
            if (root.getAttribute('data-book-loading') !== 'true') return
            const status = root.querySelector('[role="status"]')!
            const style = getComputedStyle(status.parentElement!)
            observer.disconnect()
            clearTimeout(timeout)
            resolve({ opacity: Number(style.opacity), visibility: style.visibility })
          })
          observer.observe(root, { attributes: true, attributeFilter: ['data-book-loading'] })
        })
    )
    await book.evaluate((node: HTMLElement) => {
      node.style.width = '300px'
    })
    expect(await feedback).toEqual({ opacity: 1, visibility: 'visible' })
    await expect(book.locator('[data-book-mesh-ready="true"]')).toBeVisible()
    await expect(book.getByRole('status')).toHaveCount(0)
  })

  test(`closed front and back previews keep one volume during manual rotation in ${mode} mode`, async ({
    page,
  }, testInfo) => {
    await page.goto(`/iframe.html?id=components-stateless-interactivebook--default&viewMode=story&args=mode:${mode}`)
    const cssVolume = page.locator('[class*="closedVolume"]')
    for (const side of ['front', 'back']) {
      await expect(page.locator('[data-book-mesh-ready="true"][data-book-mesh-active="true"]')).toBeVisible()
      await expect.soft(cssVolume).toBeHidden({ timeout: 1000 })
      const cover = page.getByRole('button', { name: side === 'front' ? /点击打开/ : /点击返回.*末页/ })
      const bounds = await cover.boundingBox()
      if (!bounds) throw new Error('The cover drag surface is missing')
      const center = { x: bounds.x + bounds.width / 2, y: bounds.y + bounds.height / 2 }
      await page.mouse.move(center.x, center.y)
      await page.mouse.down()
      await page.mouse.move(center.x + 100, center.y - 80, { steps: 8 })
      await page.mouse.up()
      await expect(page.locator('[data-interactive-book]')).toHaveAttribute('data-book-view', side)
      await expect.soft(cssVolume).toBeHidden({ timeout: 1000 })
      await testInfo.attach(`${side}-rotation`, { body: await page.screenshot(), contentType: 'image/png' })
      if (side === 'front') {
        await cover.click()
        await expect(page.getByRole('button', { name: '下一页', exact: true })).toBeEnabled()
        await page.locator('[data-interactive-book]').press('End')
        await page.getByRole('button', { name: '翻到封底', exact: true }).click()
      }
    }
  })

  test(`the same prepared hardcover survives reading and both cover handoffs in ${mode} mode`, async ({ page }) => {
    await page.goto(
      `/iframe.html?id=components-stateless-interactivebook--leather-hardcover&viewMode=story&args=mode:${mode}`
    )
    const mesh = page.locator('[data-book-mesh]')
    await expect(mesh).toHaveAttribute('data-book-mesh-ready', 'true')
    const canvas = (await mesh.locator('canvas').elementHandle())!
    const expectSameCanvas = async () => {
      expect(await canvas.evaluate((element) => element.isConnected)).toBe(true)
      expect(await mesh.locator('canvas').evaluate((element, original) => element === original, canvas)).toBe(true)
    }
    await page.getByRole('button', { name: /拖动旋转封面或点击打开/ }).click()
    await page.getByRole('button', { name: '进入目录', exact: true }).click()
    await expect(page.locator('[data-book-animating]')).toHaveCount(0)
    await expectSameCanvas()
    await expect(mesh).toHaveAttribute('data-book-mesh-active', 'false')
    await expect(mesh).toHaveCSS('opacity', '0')
    await page.locator('[data-interactive-book]').press('End')
    await page.getByRole('button', { name: '翻到封底', exact: true }).click()
    await expect(mesh).toHaveAttribute('data-book-mesh-active', 'true')
    await expectSameCanvas()
    await page.getByRole('button', { name: /点击返回.*末页/ }).click()
    await expect(page.locator('[data-book-animating]')).toHaveCount(0)
    await expectSameCanvas()
    await expect(mesh).toHaveAttribute('data-book-mesh-active', 'false')
    await page.getByRole('button', { name: '合上书籍', exact: true }).click()
    await expect(page.getByRole('button', { name: /拖动旋转封面或点击打开/ })).toBeVisible()
    await expectSameCanvas()
  })

  test(`the back cover keeps identical shading at the renderer handoff in ${mode} mode`, async ({ page }, testInfo) => {
    await page.goto(
      `/iframe.html?id=components-stateless-interactivebook--default&viewMode=story&args=mode:${mode};defaultOpen:true`
    )
    await updateBookDesign(page, 'components-stateless-interactivebook--default', { frontCover: { style: 'classic' } })
    await expect(page.locator('.bookFlipStage')).toBeVisible()
    await page.locator('[data-interactive-book]').press('End')
    const snapshot = page.locator('.bookFlipStage [data-book-back-snapshot]')
    await expect
      .poll(() => snapshot.evaluate((image: HTMLImageElement) => image.complete && image.naturalWidth > 0))
      .toBe(true)
    await page.getByRole('button', { name: '翻到封底', exact: true }).click()
    const mesh = page.locator('[data-book-mesh-active="true"][data-book-mesh-ready="true"]')
    await expect(mesh).toBeVisible()
    const viewport = page.locator('[data-interactive-book-viewport]')
    const closedImage = await viewport.screenshot()
    const closedPixels = await sharp(closedImage).raw().toBuffer()

    // Compare the two surfaces at the identical flat pose, without antialiasing from a moving frame.
    await page.evaluate(() => {
      document.querySelector<HTMLElement>('[data-book-mesh]')!.style.visibility = 'hidden'
      document.querySelector('[data-book-preview-surface]')!.removeAttribute('data-mesh-closed')
    })
    await expect(snapshot).toBeVisible()
    const turningImage = await viewport.screenshot()
    const turningPixels = await sharp(turningImage).raw().toBuffer()
    await testInfo.attach('closed-back', { body: closedImage, contentType: 'image/png' })
    await testInfo.attach('turning-back', { body: turningImage, contentType: 'image/png' })
    expect(turningPixels.length).toBe(closedPixels.length)
    let difference = 0
    let ink = 0
    for (let channel = 0; channel < closedPixels.length; channel++) {
      difference += Math.abs(closedPixels[channel] - turningPixels[channel])
      if (closedPixels[channel] < 160) ink++
    }
    expect(ink / closedPixels.length).toBeGreaterThan(0.05)
    expect(difference / closedPixels.length).toBeLessThan(1)

    await page.evaluate(() => {
      document.querySelector<HTMLElement>('[data-book-mesh]')!.style.visibility = ''
      document.querySelector('[data-book-preview-surface]')!.setAttribute('data-mesh-closed', 'true')
    })
    const oldSnapshot = await snapshot.getAttribute('src')
    await page.getByRole('button', { name: '3/4', exact: true }).click()
    await page.locator('[class*="textureSources"] > div:nth-child(2) h3').evaluate((title) => {
      title.textContent = '更新后的封底'
    })
    await expect(snapshot).not.toHaveAttribute('src', oldSnapshot!)
    await expect(page.getByRole('button', { name: /点击返回.*末页/ })).toBeVisible()
    const updatedSnapshot = await snapshot.getAttribute('src')
    await page.setViewportSize({ width: 390, height: 900 })
    await expect(snapshot).not.toHaveAttribute('src', updatedSnapshot!)
    await page.getByRole('button', { name: /点击返回.*末页/ }).click()
    await expect(page.locator('[data-book-mesh-active="true"]')).toHaveCount(0)
    await expect(page.getByRole('button', { name: '从头阅读', exact: true })).toBeVisible()
    await expect
      .poll(() => snapshot.evaluate((image: HTMLImageElement) => image.complete && image.naturalWidth > 0))
      .toBe(true)
  })

  test(`contents and distant chapter links turn every intermediate page in ${mode} mode`, async ({ page }) => {
    await page.goto(
      `/iframe.html?id=components-stateless-interactivebook--publisher-cover-layout&viewMode=story&args=mode:${mode};defaultOpen:true`
    )
    const stage = page.locator('.bookFlipStage')
    await expect(page.locator('[data-book-mesh-ready="true"]')).toHaveCount(1)
    await stage.evaluate((element) => {
      const shells = [...element.querySelectorAll<HTMLElement>(':scope > [data-density]')]
      const visited: number[] = []
      const empty = new Set<number>()
      const record = () => {
        const current = shells.findIndex((shell) => shell.getAttribute('aria-hidden') === 'false')
        if (current !== visited.at(-1)) visited.push(current)
        shells.forEach((shell, index) => {
          if (shell.style.display !== 'none' && !shell.querySelector('.bookFlipContent')?.childElementCount)
            empty.add(index)
        })
        element.setAttribute('data-visited-pages', JSON.stringify(visited))
        element.setAttribute('data-empty-pages', JSON.stringify([...empty]))
      }
      new MutationObserver(record).observe(element, {
        subtree: true,
        attributes: true,
        attributeFilter: ['aria-hidden'],
      })
      record()
    })
    await page.getByRole('button', { name: '进入目录', exact: true }).click()
    await expect(page.getByRole('group', { name: '书籍阅读控制' })).toContainText('目录')
    await expect(page.locator('[data-book-animating]')).toHaveCount(0)
    const step = mode === 'single' ? 1 : 2
    const contentsPage = mode === 'single' ? 8 : 7
    const openingPages = Array.from({ length: (contentsPage - 1) / step + 1 }, (_, index) => 1 + index * step)
    await expect(stage).toHaveAttribute('data-visited-pages', JSON.stringify(openingPages))

    // This target is outside the portal window around the original spread.
    await page.getByRole('button', { name: '跳转至第 11 页：第六章：AI Agent 的未来发展', exact: true }).click()
    await expect(page.getByRole('group', { name: '书籍阅读控制' })).toContainText(/11(?:–12)?\s*\/\s*16/)
    await expect(page.locator('[data-book-animating]')).toHaveCount(0)
    const chapterPages = Array.from(
      { length: (21 - contentsPage) / step },
      (_, index) => contentsPage + (index + 1) * step
    )
    await expect(stage).toHaveAttribute('data-visited-pages', JSON.stringify([...openingPages, ...chapterPages]))
    await expect(stage).toHaveAttribute('data-empty-pages', '[]')
  })

  test(`book preliminaries and closing pages form a complete reading sequence in ${mode} mode`, async ({ page }) => {
    // Several full-book journeys now animate every intervening page; keep individual assertions at 10s.
    test.setTimeout(45_000)
    await page.goto(
      `/iframe.html?id=components-stateless-interactivebook--book-matter-design&viewMode=story&args=mode:${mode}`
    )
    const visibleMatter = page.locator('.bookFlipStage > [aria-hidden="false"] [data-book-matter]')
    const expected =
      mode === 'double'
        ? [['front-inside-cover', 'endpaper'], ['half-title', 'frontispiece'], ['title', 'copyright'], ['preface']]
        : [
            ['front-inside-cover'],
            ['endpaper'],
            ['half-title'],
            ['frontispiece'],
            ['title'],
            ['copyright'],
            ['preface'],
          ]
    for (const [index, kinds] of expected.entries()) {
      await expect
        .poll(() => visibleMatter.evaluateAll((elements) => elements.map((el) => el.getAttribute('data-book-matter'))))
        .toEqual(kinds)
      if (kinds.includes('title'))
        await expect(visibleMatter.getByText('从感知、决策到行动', { exact: true })).toBeVisible()
      if (kinds.includes('preface')) await expect(visibleMatter.getByText(/愿意追问/)).toBeVisible()
      if (mode === 'single' || index < expected.length - 1)
        await page.getByRole('button', { name: '下一页', exact: true }).click()
    }
    await page.getByRole('button', { name: '跳转至第 3 页：第二章：AI Agent 的工作原理', exact: true }).click()
    await expect(page.getByRole('group', { name: '书籍阅读控制' })).toContainText(/3(?:–4)?\s*\/\s*16/)
    await page.locator('[data-interactive-book]').press('End')
    await expect(page.getByRole('button', { name: '返回目录', exact: true })).toBeVisible()
    await expect(page.getByRole('region', { name: '封底内页' })).toContainText('阅读示例版')
    await page.getByRole('button', { name: '返回目录', exact: true }).click()
    await expect(page.getByRole('button', { name: '跳转至第 1 页：第一章：AI Agent 简介' })).toBeVisible()
    await page.locator('[data-interactive-book]').press('End')
    await page.getByRole('button', { name: '翻到封底', exact: true }).click()
    await page.getByRole('button', { name: /点击返回.*末页/ }).click()
    await page.getByRole('button', { name: '从头阅读', exact: true }).click()
    await expect(page.getByRole('group', { name: '书籍阅读控制' })).toContainText('封面内页')
  })

  test(`custom front and rear binding content stays usable through the reading journey in ${mode} mode`, async ({
    page,
  }) => {
    test.setTimeout(45_000)
    await page.goto(
      `/iframe.html?id=components-stateless-interactivebook--custom-book-binding&viewMode=story&args=mode:${mode}`
    )
    await expect(page.locator('[data-book-mesh-ready="true"]')).toHaveCount(1)
    const inside = page.getByRole('region', { name: '封面内页', exact: true })
    await expect(inside.getByRole('heading', { name: '技术阅读室' })).toBeVisible()
    await expect(inside).toContainText('藏书人：林舟')
    await expect(inside).toHaveCSS('background-color', 'rgb(228, 236, 232)')
    await expectBindingToFit(page)
    if (mode === 'single') await page.getByRole('button', { name: '下一页', exact: true }).click()
    const frontEndpaper = page.getByRole('region', { name: '前环衬', exact: true })
    await expect(frontEndpaper.getByRole('heading', { name: '带着问题，翻开这一页' })).toBeVisible()
    await expectBindingToFit(page)
    await frontEndpaper.getByRole('button', { name: '进入目录' }).click()
    await page.getByRole('button', { name: /跳转至第 .*第二章：AI Agent 的工作原理/ }).click()
    await expect(page.getByRole('group', { name: '书籍阅读控制' })).toContainText(/3(?:–4)?\s*\/\s*16/)
    await page.locator('[data-interactive-book]').press('End')
    const rearInside = page.getByRole('region', { name: '封底内页', exact: true })
    const rearEndpaper = page.getByRole('region', { name: '后环衬', exact: true })
    await expect(rearInside.getByRole('heading', { name: '技术阅读文库' })).toBeVisible()
    await expect(rearInside).toContainText('珍藏阅读版 · 2026 年秋')
    await expectBindingToFit(page)
    if (mode === 'single') await page.getByRole('button', { name: '上一页', exact: true }).click()
    await expect(rearEndpaper.getByRole('heading', { name: '留给下一次思考' })).toBeVisible()
    await expect(rearEndpaper).toHaveAttribute('data-binding-pattern', 'grid')
    await expectBindingToFit(page)
    if (mode === 'single') await page.getByRole('button', { name: '下一页', exact: true }).click()
    await page.getByRole('button', { name: '翻到封底', exact: true }).click()
    await page.getByRole('button', { name: /点击返回.*末页/ }).click()
    await expect(rearInside.getByText('阅读有记，常读常新。')).toBeVisible()
    await rearInside.getByRole('button', { name: '从头阅读' }).click()
    await expect(inside.getByRole('heading', { name: '技术阅读室' })).toBeVisible()
    await expectBindingToFit(page)
  })
}

test('reading rims and paper layers meet at the binding on the first, middle and last spreads', async ({ page }) => {
  await page.goto(
    '/iframe.html?id=components-stateless-interactivebook--publisher-cover-layout&viewMode=story&args=mode:double;defaultOpen:true'
  )
  await updateBookDesign(page, 'components-stateless-interactivebook--publisher-cover-layout', {
    paper: { thickness: 64 },
  })
  await expect(page.locator('[data-book-mesh-ready="true"]')).toHaveCount(1)
  const checkBinding = async () => {
    await expect(page.locator('[data-book-animating]')).toHaveCount(0)
    const edges = await page.evaluate(() => {
      const boards = [...document.querySelectorAll('[class*="spreadBoards"] > div')]
      const stage = document.querySelector('.bookFlipStage')!.getBoundingClientRect()
      const layers = [
        ...document.querySelectorAll('.bookFlipStage > [aria-hidden="false"] [class*="readingPageLayers"] span'),
      ]
      return {
        rims: boards.map((board) => {
          const outer = getComputedStyle(board, '::before')
          const inner = getComputedStyle(board, '::after')
          return {
            top: Number.parseFloat(outer.top),
            bottom: Number.parseFloat(outer.bottom),
            topWidth: Number.parseFloat(inner.top) - Number.parseFloat(outer.top),
            bottomWidth: Number.parseFloat(inner.bottom) - Number.parseFloat(outer.bottom),
          }
        }),
        paperEdges: layers.map((layer) => {
          const bounds = layer.getBoundingClientRect()
          return { top: bounds.top - stage.top, bottom: bounds.bottom - stage.bottom }
        }),
        contentEdges: [...document.querySelectorAll('.bookFlipStage > [aria-hidden="false"] > .bookFlipContent')].map(
          (content) => {
            const bounds = content.getBoundingClientRect()
            return { top: bounds.top, bottom: bounds.bottom }
          }
        ),
      }
    })
    expect(edges.rims[0]).toEqual(edges.rims[1])
    for (const rim of edges.rims) {
      expect(rim.top).toBe(rim.bottom)
      expect(rim.topWidth).toBe(2)
      expect(rim.bottomWidth).toBe(2)
    }
    for (const edge of edges.paperEdges) {
      expect(Math.abs(edge.top)).toBeLessThan(0.1)
      expect(Math.abs(edge.bottom)).toBeLessThan(0.1)
    }
    expect(edges.contentEdges).toHaveLength(2)
    expect(Math.abs(edges.contentEdges[0].top - edges.contentEdges[1].top)).toBeLessThan(0.1)
    expect(Math.abs(edges.contentEdges[0].bottom - edges.contentEdges[1].bottom)).toBeLessThan(0.1)
  }
  await checkBinding()
  await page.getByRole('button', { name: '进入目录', exact: true }).click()
  await page.getByRole('button', { name: '跳转至第 9 页：第五章：AI Agent 的挑战', exact: true }).click()
  await expect(page.getByRole('group', { name: '书籍阅读控制' })).toContainText(/9–10\s*\/\s*16/)
  await checkBinding()
  await page.locator('[data-interactive-book]').press('End')
  await expect(page.getByRole('button', { name: '从头阅读', exact: true })).toBeVisible()
  await checkBinding()
})

test.describe('InteractiveBook touch reading', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true })

  test('cover swipes scroll, rotate horizontally or freely, and a fresh tap opens the book', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 600 })
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await page.goto('/iframe.html?id=components-stateless-interactivebook--default&viewMode=story')
    const cover = page.locator('[data-book-cover-trigger]')
    const surface = page.locator('[data-book-preview-surface]')
    const freeRotation = page.getByRole('button', { name: '自由旋转', exact: true })
    await expect(cover).toBeVisible()
    await expect(cover).toHaveCSS('touch-action', 'pan-y pinch-zoom')
    const pitch = await surface.evaluate((el) => getComputedStyle(el).getPropertyValue('--book-preview-pitch'))
    const yaw = await surface.evaluate((el) => getComputedStyle(el).getPropertyValue('--book-preview-yaw'))
    const client = await page.context().newCDPSession(page)
    const drag = async (dx: number, dy: number) => {
      await cover.scrollIntoViewIfNeeded()
      const bounds = (await cover.boundingBox())!
      const center = { x: bounds.x + bounds.width / 2, y: bounds.y + bounds.height / 2 }
      await swipe(client, center, { x: center.x + dx, y: center.y + dy })
    }
    await cover.scrollIntoViewIfNeeded()
    const initialScroll = await page.evaluate(() => window.scrollY)
    await drag(2, -90)
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(initialScroll)
    await expect(surface).toHaveCSS('--book-preview-pitch', pitch)
    await expect(surface).toHaveCSS('--book-preview-yaw', yaw)

    await drag(60, 6)
    await expect(surface).not.toHaveCSS('--book-preview-yaw', yaw)
    await expect(surface).toHaveCSS('--book-preview-pitch', pitch)
    await freeRotation.tap()
    await expect(freeRotation).toHaveAttribute('aria-pressed', 'true')
    await drag(0, -50)
    await expect(surface).not.toHaveCSS('--book-preview-pitch', pitch)
    await freeRotation.tap()
    await expect(cover).toHaveCSS('touch-action', 'pan-y pinch-zoom')
    await cover.tap()
    await expect(page.locator('[data-interactive-book]')).toHaveAttribute('data-book-view', 'pages')
    await client.detach()
  })

  test('a narrow hardcover keeps the pastedown accessible while long flap copy is clipped', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await page.goto(
      '/iframe.html?id=components-stateless-interactivebook--hardcover-architecture&viewMode=story&args=mode:single;defaultOpen:true'
    )
    const flap = page.getByRole('region', { name: '前勒口', exact: true })
    await expect(flap).toBeVisible()
    await expectBindingToFit(page)
    const copy = flap.locator('[class*="copy"]')
    await expect(copy).toHaveCSS('overflow-y', 'clip')
    await expect(copy).not.toHaveAttribute('data-book-scroll')
    expect(
      await copy.evaluate((element) => {
        element.scrollTop = 100
        return element.scrollTop
      })
    ).toBe(0)
    await expect(page.getByRole('heading', { name: '山海书房', exact: true })).toBeVisible()
    await page.getByRole('button', { name: '进入目录', exact: true }).tap()
    await expect(page.getByRole('button', { name: '跳转至第 1 页：第一章 山行', exact: true })).toBeVisible()
    await page.locator('[data-interactive-book]').press('End')
    await expect(page.getByRole('region', { name: '后勒口', exact: true })).toBeVisible()
    await expectBindingToFit(page)
  })

  for (const story of ['custom-book-binding', 'long-book-matter']) {
    test(`${story} keeps all four binding pages within the mobile page`, async ({ page }) => {
      await page.emulateMedia({ reducedMotion: 'reduce' })
      await page.goto(`/iframe.html?id=components-stateless-interactivebook--${story}&viewMode=story&args=mode:single`)
      await expect(page.locator('[data-book-pagination-ready="true"]')).toHaveCount(1)
      const checkPage = async (name: string) => {
        await expect(page.getByRole('region', { name, exact: true })).toBeVisible()
        await expectBindingToFit(page)
        const stage = (await page.locator('.bookFlipStage').boundingBox())!
        expect(stage.x).toBeGreaterThanOrEqual(12)
        expect(stage.x + stage.width).toBeLessThanOrEqual(378)
      }
      await checkPage('封面内页')
      await page.getByRole('button', { name: '下一页', exact: true }).tap()
      await checkPage('前环衬')
      await page.locator('[data-interactive-book]').press('End')
      await checkPage('封底内页')
      await page.getByRole('button', { name: '上一页', exact: true }).tap()
      await checkPage('后环衬')
    })
  }

  test('paged text has no internal scroll and slow horizontal gestures turn in both directions', async ({ page }) => {
    await page.goto(
      '/iframe.html?id=components-stateless-interactivebook--publisher-cover-layout&viewMode=story&args=mode:single;defaultOpen:true'
    )
    await expect(page.locator('[data-book-mesh-ready="true"]')).toHaveCount(1)
    await page.getByRole('button', { name: '进入目录', exact: true }).tap()
    await page.getByRole('button', { name: '跳转至第 1 页：第一章：AI Agent 简介', exact: true }).tap()
    const controls = page.getByRole('group', { name: '书籍阅读控制' })
    await expect(controls).toContainText(/1\s*\/\s*\d+/)
    const text = page.locator('.bookFlipStage > [aria-hidden="false"] [data-book-flow]')
    await expect(text).toHaveCount(1)
    await expect
      .poll(() => text.evaluate((element) => element.scrollHeight - element.clientHeight))
      .toBeLessThanOrEqual(1)
    const bounds = await text.boundingBox()
    if (!bounds) throw new Error('The reading text is missing')
    const client = await page.context().newCDPSession(page)
    const center = { x: bounds.x + bounds.width / 2, y: bounds.y + bounds.height / 2 }

    await swipe(client, { ...center, y: bounds.y + bounds.height - 12 }, { ...center, y: bounds.y + 12 })
    await expect.poll(() => text.evaluate((element) => element.scrollTop)).toBe(0)
    await expect(controls).toContainText(/1\s*\/\s*\d+/)

    await swipe(client, { ...center, x: bounds.x + bounds.width - 10 }, { ...center, x: bounds.x + 10 })
    await expect(controls).toContainText(/2\s*\/\s*\d+/)
    await swipe(client, { ...center, x: bounds.x + 10 }, { ...center, x: bounds.x + bounds.width - 10 })
    await expect(controls).toContainText(/1\s*\/\s*\d+/)
    await client.detach()

    const stageBounds = await page.locator('.bookFlipStage').boundingBox()
    expect(stageBounds?.x).toBeGreaterThanOrEqual(12)
    expect((stageBounds?.x ?? 0) + (stageBounds?.width ?? 0)).toBeLessThanOrEqual(378)
  })
})

for (const mode of ['double', 'single']) {
  test(`long matter is complete across pages without scrolling in ${mode} mode`, async ({ page }) => {
    test.setTimeout(60_000)
    if (mode === 'single') await page.setViewportSize({ width: 390, height: 844 })
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await page.goto(
      `/iframe.html?id=components-stateless-interactivebook--long-book-matter&viewMode=story&args=mode:${mode}`
    )
    await expect(page.locator('[data-book-pagination-ready="true"]')).toHaveCount(1)
    const fullPublication = await page
      .locator('[inert] [data-book-matter="colophon"] [data-book-flow-content]')
      .first()
      .textContent()
    await page.locator('[data-interactive-book]').press('End')
    await expect(page.getByRole('button', { name: '翻到封底', exact: true })).toBeVisible()
    const parts = new Map<number, string>()
    const publicationParts = new Map<number, string>()
    for (let step = 0; step < 60; step++) {
      const visible = page.locator('.bookFlipStage > [aria-hidden="false"]')
      const flows = await visible.locator('[data-book-flow]').evaluateAll((elements) =>
        elements.map((element) => ({
          overflow: element.scrollHeight - element.clientHeight,
          horizontal: element.scrollWidth - element.clientWidth,
          scrolling: getComputedStyle(element).overflowY,
        }))
      )
      for (const flow of flows) {
        expect(flow.overflow).toBeLessThanOrEqual(1)
        expect(flow.horizontal).toBeLessThanOrEqual(1)
        expect(flow.scrolling).not.toMatch(/auto|scroll/)
      }
      const afterwords = await visible.locator('[data-book-matter="afterword"]').evaluateAll((elements) =>
        elements.map((element) => ({
          part: Number(element.getAttribute('data-book-matter-part')),
          text: element.querySelector('[data-book-flow-content]')!.textContent!,
        }))
      )
      afterwords.forEach(({ part, text }) => parts.set(part, text))
      const publication = await visible.locator('[data-book-matter="colophon"]').evaluateAll((elements) =>
        elements.map((element) => ({
          part: Number(element.getAttribute('data-book-matter-part')),
          text: element.querySelector('[data-book-flow-content]')!.textContent!,
          columns: [...element.querySelectorAll('dd')].map((value) => getComputedStyle(value).gridColumnStart),
        }))
      )
      publication.forEach(({ part, text, columns }) => {
        publicationParts.set(part, text)
        expect(columns.every((column) => column === '2')).toBe(true)
      })
      const previous = page.getByRole('button', { name: '上一页', exact: true })
      if (await previous.isDisabled()) break
      await previous.click()
      await expect(page.locator('[data-book-animating]')).toHaveCount(0)
    }
    expect(parts.size).toBeGreaterThan(1)
    const paragraph =
      '阅读之后，可以从一个熟悉的任务开始：记录输入信息、判断依据与行动结果，再检查哪些环节需要人的确认。这些具体的问题，比抽象的答案更能帮助我们理解工具。'
    expect(
      [...parts]
        .sort(([a], [b]) => a - b)
        .map(([, text]) => text)
        .join('')
    ).toBe('把问题带回日常工作' + paragraph.repeat(12))
    expect(
      [...publicationParts]
        .sort(([a], [b]) => a - b)
        .map(([, text]) => text)
        .join('')
    ).toBe(fullPublication)
    await page.getByRole('button', { name: '合上书籍', exact: true }).click()
    await expect(page.getByRole('button', { name: /拖动旋转封面或点击打开/ })).toBeVisible()
    const title = page.locator('[class*="textureSources"] [class*="coverHeading"]').first()
    const subtitle = page.locator('[class*="textureSources"] [class*="coverSubtitle"]').first()
    expect(await title.textContent()).toBe('从感知到行动')
    expect(await subtitle.textContent()).toBe('理解人工智能代理的工作方式与实践路径')
    const headingBox = (await title.boundingBox())!
    const subtitleBox = (await subtitle.boundingBox())!
    expect(subtitleBox.y - headingBox.y - headingBox.height).toBeGreaterThanOrEqual(10)
  })
}

test('switching from single to double keeps the opening spread aligned', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto(
    '/iframe.html?id=components-stateless-interactivebook--default&viewMode=story&args=mode:auto;defaultOpen:true'
  )
  // Centered stories otherwise keep their intrinsic narrow width after a viewport resize.
  await page.addStyleTag({ content: '#storybook-root { width: 100%; }' })
  const visiblePages = page.locator('.bookFlipStage > [aria-hidden="false"]')
  const controls = page.getByRole('group', { name: '书籍阅读控制' })
  await expect(visiblePages).toHaveCount(1)
  await expect(controls).toContainText('封面内页')
  await page.setViewportSize({ width: 1400, height: 1000 })
  await expect(visiblePages).toHaveCount(2)
  await expect(controls).toContainText('封面内页')
  await expect(page.getByRole('button', { name: '上一页', exact: true })).toBeDisabled()
  await expect(page.getByRole('button', { name: '进入目录', exact: true })).toBeVisible()
})

test('a narrow auto reader opens on the first page when its initial spread repaginates', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 740 })
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('/iframe.html?id=components-stateless-interactivebook--reading-settings&viewMode=story')
  // Both body faces fit the initial spread before the reader measures its narrow container.
  const faces = page.locator('.bookFlipStage [data-book-source-face]')
  await expect.poll(() => faces.count()).toBeGreaterThan(2)
  const visible = page.locator('.bookFlipStage > [aria-hidden="false"] [data-book-source-face]')
  await expect(visible).toHaveAttribute('data-book-source-face', '1')
  await expect(visible).toHaveAttribute('data-book-source-offset', '0')
  await expect(page.getByRole('button', { name: '上一页', exact: true })).toBeDisabled()
})

test('reader settings change printed text and repaginate the same source page', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto(
    '/iframe.html?id=components-stateless-interactivebook--reading-settings&viewMode=story&args=mode:single'
  )
  const face = page.locator('.bookFlipStage > [aria-hidden="false"] [data-book-source-face]')
  const paragraph = face.locator('[data-book-flow] p').first()
  await expect(paragraph).toContainText('渡口的石阶')
  const allFaces = page.locator('.bookFlipStage [data-book-source-face]')
  const pageCount = await allFaces.count()
  const settings = page.getByRole('button', { name: '阅读设置', exact: true })
  await settings.click()
  const panel = page.getByRole('dialog', { name: '阅读设置' })
  await expect(panel.getByRole('slider', { name: '字号' })).toHaveValue('16')
  await expect(panel.getByRole('slider', { name: '行间距' })).toHaveValue('1.65')
  await expect(panel.getByRole('slider', { name: '段间距' })).toHaveValue('12')
  await expect(panel.getByRole('slider', { name: '纸张留白' })).toHaveValue('24')
  await expect(panel.getByRole('radio', { name: '左对齐' })).toBeChecked()
  await panel.getByText('楷体', { exact: true }).click()
  await expect(panel.getByRole('radio', { name: '楷体' })).toBeChecked()
  await expect(paragraph).toHaveCSS('font-family', /kai|楷/i)
  await panel.getByRole('radio', { name: '两端对齐' }).press('Space')
  await expect(paragraph).toHaveCSS('text-align', 'justify')
  await panel.getByRole('slider', { name: '段间距' }).press('End')
  await expect(face.locator('[data-book-flow] p + p').first()).toHaveCSS('margin-block-start', '32px')
  await panel.getByRole('slider', { name: '纸张留白' }).press('End')
  await expect(face).toHaveCSS('padding', '64px')
  await panel.getByRole('slider', { name: '字号' }).press('End')
  await expect(paragraph).toHaveCSS('font-size', '32px')
  await panel.getByRole('slider', { name: '行间距' }).press('Home')
  await expect(paragraph).toHaveCSS('line-height', '38.4px')
  await expect.poll(() => allFaces.count()).toBeGreaterThan(pageCount)
  await expect(face).toHaveAttribute('data-book-source-face', '1')
  await expect(face).toHaveAttribute('data-book-source-offset', '0')
  await panel.getByRole('slider', { name: '纸张曲面' }).press('Home')
  await expect(face).toHaveCSS('--book-curvature', '0')
  await panel.getByRole('slider', { name: '中缝阴影' }).press('Home')
  await expect(face).toHaveCSS('--book-gutter-depth', '0')
  await page.keyboard.press('Escape')
  await expect(panel).toHaveCount(0)
  await expect(settings).toBeFocused()
  await expect(paragraph).toContainText('渡口的石阶')
})

test('a narrow comic reader can hide and recover its toolbar from reading settings', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 740 })
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('/iframe.html?id=components-stateless-interactivebook--cbz-book&viewMode=story')
  const settings = page.getByRole('button', { name: '阅读设置', exact: true })
  await settings.click()
  const panel = page.getByRole('dialog', { name: '阅读设置' })
  await expect(panel.getByRole('slider', { name: '字号' })).toBeDisabled()
  await expect(panel.getByRole('slider', { name: '纸张留白' })).toBeDisabled()
  await expect(panel.getByRole('slider', { name: '中缝阴影' })).toBeEnabled()
  const hideToolbar = panel.getByRole('switch', { name: '隐藏阅读工具栏' })
  await hideToolbar.check()
  await expect(hideToolbar).toBeChecked()
  await expect(page.getByRole('button', { name: '下一页', exact: true })).toHaveCount(0)
  await page.keyboard.press('Escape')
  const restore = page.getByRole('button', { name: '显示阅读工具栏', exact: true })
  await expect(restore).toBeFocused()
  await restore.click()
  await expect(settings).toBeVisible()
  const image = page.locator('.bookFlipStage > [aria-hidden="false"] img')
  await expect(image).toHaveAttribute('alt', '第 1 页')
  await page.getByRole('button', { name: '下一页', exact: true }).click()
  await expect(image).toHaveAttribute('alt', '第 2 页')
})

test('reflow preserves the source chapter and updates its contents destination', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto(
    '/iframe.html?id=components-stateless-interactivebook--publisher-cover-layout&viewMode=story&args=mode:single;defaultOpen:true'
  )
  await expect(page.locator('[data-book-pagination-ready="true"]')).toHaveCount(1)
  await page.getByRole('button', { name: '进入目录', exact: true }).click()
  await page.getByRole('button', { name: /跳转至第 .*第二章：AI Agent 的工作原理/ }).click()
  const source = page.locator('.bookFlipStage > [aria-hidden="false"] [data-book-source-face]')
  await expect(source).toHaveAttribute('data-book-source-face', '3')
  const previousPageCount = await page.locator('.bookFlipStage > [data-density]').count()
  await page.setViewportSize({ width: 390, height: 844 })
  // The old spread also matches this chapter; wait for the narrower layout to finish repaginating.
  await expect.poll(() => page.locator('.bookFlipStage > [data-density]').count()).toBeGreaterThan(previousPageCount)
  await expect(source).toHaveAttribute('data-book-source-face', '3')
  await expect(page.locator('[data-book-pagination-ready="true"]')).toHaveCount(1)
  await page.locator('[data-interactive-book]').press('Home')
  await page.getByRole('button', { name: /拖动旋转封面或点击打开/ }).click()
  await page.getByRole('button', { name: '进入目录', exact: true }).click()
  // The narrow viewport splits the table of contents into one chapter per page.
  await expect(page.getByRole('list', { name: '章节目录，第 1 页' })).toBeVisible()
  await page.getByRole('button', { name: '下一页', exact: true }).click()
  await page.getByRole('button', { name: /跳转至第 .*第二章：AI Agent 的工作原理/ }).click()
  await expect(source).toHaveAttribute('data-book-source-face', '3')
})

test('preparing the back cover preserves the upright front preview after closing', async ({ page }) => {
  await page.goto(
    '/iframe.html?id=components-stateless-interactivebook--long-book-matter&viewMode=story&args=mode:single;defaultOpen:false;rotation:0;tilt:0'
  )
  const mesh = page.locator('[data-book-mesh-active="true"][data-book-mesh-ready="true"]')
  await expect(mesh).toBeVisible()
  await page.getByRole('button', { name: '正面', exact: true }).click()
  // Use the matching canonical front pose: closing now deliberately stays here.
  await expect(page.locator('[data-book-front-snapshot]')).toHaveCount(1)
  const viewport = page.locator('[data-interactive-book-viewport]')
  const initial = await sharp(await viewport.screenshot())
    .raw()
    .toBuffer()
  await page.getByRole('button', { name: /拖动旋转封面或点击打开/ }).click()
  await expect(page.getByRole('button', { name: '合上书籍', exact: true })).toBeVisible()
  await page.locator('[data-interactive-book]').press('End')
  await expect(page.locator('.bookFlipStage [data-book-back-snapshot]')).toHaveCount(1)
  await page.getByRole('button', { name: '合上书籍', exact: true }).click()
  await expect(mesh).toBeVisible()
  await expect
    .poll(
      async () => {
        const restored = await sharp(await viewport.screenshot())
          .raw()
          .toBuffer()
        if (restored.length !== initial.length) return Infinity
        let difference = 0
        for (let index = 0; index < initial.length; index++) difference += Math.abs(initial[index] - restored[index])
        return difference / initial.length
      },
      { timeout: 10_000 }
    )
    .toBeLessThan(2)
})

for (const mode of ['single', 'double']) {
  test(`closing directly preserves the front shading and stays flat in ${mode} mode`, async ({ page }) => {
    await page.goto(
      `/iframe.html?id=components-stateless-interactivebook--default&viewMode=story&args=mode:${mode};defaultOpen:true`
    )
    await expect(page.locator('[data-book-mesh-ready="true"]')).toHaveCount(1)
    await page.locator('[data-interactive-book]').press('End')
    await expect(page.getByRole('button', { name: '翻到封底', exact: true })).toBeVisible()
    await page.getByRole('button', { name: '合上书籍', exact: true }).click()
    await expect(page.locator('[data-cover-turning]')).toHaveCount(1)
    await page.keyboard.press('Escape')
    await page.keyboard.press('Escape')
    const mesh = page.locator('[data-book-mesh-active="true"][data-book-mesh-ready="true"]')
    await expect(mesh).toBeVisible({ timeout: 4000 })
    await expect(page.getByRole('button', { name: '正面', exact: true })).toHaveAttribute('aria-pressed', 'true')
    const viewport = page.locator('[data-interactive-book-viewport]')
    const closed = await sharp(await viewport.screenshot())
      .raw()
      .toBuffer()
    await page.evaluate(() => {
      document.querySelector<HTMLElement>('[data-book-mesh]')!.style.visibility = 'hidden'
      document.querySelector('[data-book-preview-surface]')!.removeAttribute('data-mesh-closed')
    })
    await expect(page.locator('.bookFlipStage [data-book-front-snapshot]')).toBeVisible()
    const board = await sharp(await viewport.screenshot())
      .raw()
      .toBuffer()
    expect(board.length).toBe(closed.length)
    let difference = 0
    for (let index = 0; index < board.length; index++) difference += Math.abs(board[index] - closed[index])
    expect(difference / board.length).toBeLessThan(1)
    await expect(page.getByRole('button', { name: '正面', exact: true })).toHaveAttribute('aria-pressed', 'true')
  })
}

test('closing during opening reverses the cover without getting stuck', async ({ page }) => {
  await page.goto('/iframe.html?id=components-stateless-interactivebook--default&viewMode=story')
  const cover = page.getByRole('button', { name: /拖动旋转封面或点击打开/ })
  await cover.click()
  await expect(page.locator('[data-cover-turning]')).toHaveCount(1)
  await page.keyboard.press('Escape')
  await page.keyboard.press('Escape')
  await expect(cover).toBeVisible()
  await expect(page.getByRole('button', { name: '正面', exact: true })).toHaveAttribute('aria-pressed', 'true')
  await cover.click()
  await expect(page.getByRole('button', { name: '进入目录', exact: true })).toBeVisible()
})

for (const source of ['image', 'pdf'] as const) {
  test(`${source} pages switch between inset and full-page layouts`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' })
    if (source === 'image') {
      await page.route('https://picsum.photos/**', (route) =>
        route.fulfill({
          contentType: 'image/svg+xml',
          body: '<svg xmlns="http://www.w3.org/2000/svg" width="700" height="1000"><rect width="700" height="1000" fill="steelblue"/></svg>',
        })
      )
    }
    const storyId = `components-stateless-interactivebook--${source === 'image' ? 'image' : 'pdf'}-book`
    await page.goto(`/iframe.html?id=${storyId}&viewMode=story&args=defaultOpen:true;mode:double`)
    await page.getByRole('button', { name: '进入目录', exact: true }).click()
    await page.getByRole('button', { name: '开始阅读', exact: true }).click()
    const image = page.locator('.bookFlipStage img[alt="第 1 页"]')
    await expect(image).toBeVisible()
    await expect
      .poll(() => image.evaluate((node: HTMLImageElement) => node.complete && node.naturalWidth > 0))
      .toBe(true)
    const surface = image.locator('xpath=ancestor::*[@data-book-media-layout]')
    await expect(surface).toHaveAttribute('data-book-media-layout', 'inset')
    await expect(image).toHaveCSS('object-fit', 'contain')
    const inset = await image.evaluate((node) => {
      const area = node.closest('[data-book-media-layout]')!.getBoundingClientRect()
      const imageBox = node.getBoundingClientRect()
      return {
        area: area.width,
        image: imageBox.width,
        overlay: getComputedStyle(node.parentElement!.parentElement!, '::after').content,
      }
    })
    expect(inset.image).toBeLessThan(inset.area - 10)
    expect(['none', 'normal']).toContain(inset.overlay)

    await updateBookDesign(page, storyId, { paper: { mediaLayout: 'full' } })
    await expect(surface).toHaveAttribute('data-book-media-layout', 'full')
    await expect(image).toHaveCSS('object-fit', 'cover')
    const full = await image.evaluate((node) => {
      const area = node.closest('[data-book-media-layout]')!.getBoundingClientRect()
      const imageBox = node.getBoundingClientRect()
      return { width: Math.abs(area.width - imageBox.width), height: Math.abs(area.height - imageBox.height) }
    })
    expect(full.width).toBeLessThan(1)
    expect(full.height).toBeLessThan(1)
    await updateBookDesign(page, storyId, { paper: { mediaFit: 'contain' } })
    await expect(image).toHaveCSS('object-fit', 'contain')
  })
}

test('both PDF covers reach the case rim at the hinge and fore-edge', async ({ page }) => {
  await page.goto(
    '/iframe.html?id=components-stateless-interactivebook--pdf-book&viewMode=story&args=defaultOpen:true;mode:double;openTilt:0'
  )
  const book = page.locator('[data-book-pagination-ready="true"]')
  for (const side of ['front', 'back']) {
    if (side === 'back') await page.locator('[data-interactive-book]').press('End')
    const snapshot = book.locator(`.bookFlipStage [data-book-${side}-snapshot]`)
    await expect(snapshot).toHaveAttribute('src', /^data:image/)
    await expect(book.locator('[data-book-animating]')).toHaveCount(0)
    const { width, height, rim } = await book
      .locator('[class*="spreadBoards"] > div')
      .first()
      .evaluate((node) => ({
        width: node.clientWidth,
        height: node.clientHeight,
        rim: -parseFloat(getComputedStyle(node, '::before').top),
      }))
    // A snapshot contains transparent padding for rotation. Its element
    // bounds alone cannot detect a smaller board inside that padding.
    const src = (await snapshot.getAttribute('src'))!
    const { data, info } = await sharp(Buffer.from(src.split(',')[1], 'base64'))
      .ensureAlpha()
      .raw()
      .toBuffer({ resolveWithObject: true })
    const scale = info.width / (await snapshot.evaluate((img: HTMLImageElement) => parseFloat(img.style.width)))
    const alpha = (x: number, y: number) => {
      const col = Math.floor(info.width / 2 + (x - width / 2) * scale)
      const row = Math.floor(info.height / 2 + (y - height / 2) * scale)
      return data[(row * info.width + col) * info.channels + 3]
    }
    const fore = side === 'front' ? width + rim : -rim
    const hinge = side === 'front' ? 1 : width - 1
    const inside = side === 'front' ? -1 : 1
    for (const x of [hinge, width / 2, fore + inside * 2]) {
      expect(alpha(x, -rim + 1)).toBeGreaterThan(180)
      expect(alpha(x, height + rim - 1)).toBeGreaterThan(180)
    }
    expect(alpha(fore + inside * 1.5, height / 2)).toBeGreaterThan(180)
    expect(alpha(fore - inside * 1.5, height / 2)).toBeLessThan(40)
  }
})

test('optional reading guides preserve mixed spreads and keyboard navigation to the back cover', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  const storyId = 'components-stateless-interactivebook--few-pages'
  await page.goto(
    `/iframe.html?id=${storyId}&viewMode=story&args=mode:double;defaultOpen:true;enable3DViewControls:false`
  )
  const controls = page.getByRole('group', { name: '书籍阅读控制' })
  const label = controls.locator('[aria-live="polite"]')
  const visible = page.locator('.bookFlipStage > [aria-hidden="false"]')
  await expect(label).toHaveText('封面内页 · 前环衬')
  await updateBookDesign(page, storyId, {
    frontMatter: { sections: [] },
    backMatter: { sections: [] },
    bindingPages: { frontInsideCover: false, frontEndpaper: false, backEndpaper: false, backInsideCover: false },
    actions: { startReading: false },
  })

  // Without a guide, a single contents page shares its spread with the first body face.
  await expect(label).toHaveText('目录 1/1 · 1 / 3')
  await expect(visible.getByText('这本短篇手册支持正文、末页与封底之间的连续翻页。')).toBeVisible()
  await expect(page.getByRole('button', { name: '开始阅读', exact: true })).toHaveCount(0)
  await visible.getByRole('button', { name: '跳转至第 3 页：结束' }).click()
  await expect(label).toHaveText('2–3 / 3')
  await expect(visible.getByText('背面内容')).toBeVisible()
  await controls.getByRole('button', { name: '上一页' }).click()
  await expect(label).toHaveText('目录 1/1 · 1 / 3')

  await updateBookDesign(page, storyId, { contents: false })
  await expect(label).toHaveText('1–2 / 3')
  await expect(visible.locator('[data-book-contents-page]')).toHaveCount(0)
  await page.locator('[data-interactive-book]').press('End')
  await expect(label).toHaveText('3 / 3')
  await expect(visible.getByText('最后一页后继续翻动，即可显示封底；也可以从封底返回阅读。')).toBeVisible()
  await controls.getByRole('button', { name: '翻到封底' }).click()
  await expect(label).toHaveText('封底')
  await controls.getByRole('button', { name: '上一页' }).click()
  await expect(label).toHaveText('3 / 3')
  await controls.getByRole('button', { name: '合上书籍' }).click()
  await expect(page.getByRole('button', { name: '打开《简短手册》', exact: true })).toBeVisible()
})

test('EPUB keeps the chapter, illustration, caption and following paragraph in reading order', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('/iframe.html?id=components-stateless-interactivebook--epub-book&viewMode=story&args=mode:single')
  const reading = page.locator('.bookFlipStage > [aria-hidden="false"] [data-book-flow]')
  const illustration = reading.getByRole('img', { name: '小舟驶过灯塔前的潮线' })
  await expect(illustration).toBeVisible()
  await expect.poll(() => illustration.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBe(360)
  await expect(reading.locator('strong')).toHaveText('浅色的潮痕')
  await expect(reading.locator('figure figcaption')).toHaveText('图一　东堤观测点')
  await expect(reading).toHaveText(/清晨靠岸时.*图一\s*东堤观测点.*沿着图中的石阶向下数/s)

  await page.getByRole('button', { name: '下一页', exact: true }).click()
  await expect(reading).toContainText('傍晚，浮标贴近了第三阶')
  await page.getByLabel('打开本地书籍').setInputFiles('apps/showcase/src/assets/books/tide-log.cbr')
  const localPage = page.locator('.bookFlipStage > [aria-hidden="false"] img[alt="第 1 页"]')
  await expect(localPage).toBeVisible()
  await expect.poll(() => localPage.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBe(390)
})

test('a short EPUB page moves the illustration and its caption together', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 820 })
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto(
    '/iframe.html?id=components-stateless-interactivebook--epub-book&viewMode=story&args=mode:single;width:275;height:320'
  )
  const reading = page.locator('.bookFlipStage > [aria-hidden="false"] [data-book-flow]')
  await expect(reading).toContainText('浅色的潮痕')
  await expect(reading.locator('figure')).toHaveCount(0)
  await page.getByRole('button', { name: '下一页', exact: true }).click()
  const figure = reading.locator('figure')
  await expect(figure.getByRole('img', { name: '小舟驶过灯塔前的潮线' })).toBeVisible()
  await expect(figure.locator('figcaption')).toHaveText('图一　东堤观测点')
  await expect(reading).toContainText('沿着图中的石阶向下数')
  expect(await reading.evaluate((flow) => flow.scrollHeight - flow.clientHeight)).toBeLessThanOrEqual(1)
  // The last line can flow onto a third page with different font metrics.
  let text = await reading.innerText()
  if (!text.includes('第三阶刚露出水面')) {
    await page.getByRole('button', { name: '下一页', exact: true }).click()
    await expect(reading).not.toContainText('东堤观测点')
    text += await reading.innerText()
  }
  expect(text.replace(/\s+/g, '')).toContain('沿着图中的石阶向下数，第三阶刚露出水面。')
})

for (const format of ['cbz', 'cbr']) {
  test(`${format.toUpperCase()} presents the three comic pages in numeric filename order`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await page.goto(
      `/iframe.html?id=components-stateless-interactivebook--${format}-book&viewMode=story&args=mode:single`
    )
    // The archive stores 10, 2, 1. The sky on pages 1, 2 and 10 changes from dawn to dusk.
    const skies = ['242,188,130', '155,191,193', '48,63,91']
    for (const [index, sky] of skies.entries()) {
      const image = page.locator(`.bookFlipStage > [aria-hidden="false"] img[alt="第 ${index + 1} 页"]`)
      await expect(image).toBeVisible()
      await expect
        .poll(() =>
          image.evaluate(async (img: HTMLImageElement) => {
            await img.decode()
            const context = document.createElement('canvas').getContext('2d')!
            context.drawImage(img, 20, 55, 1, 1, 0, 0, 1, 1)
            return context.getImageData(0, 0, 1, 1).data.slice(0, 3).join(',')
          })
        )
        .toBe(sky)
      if (index < skies.length - 1) await page.getByRole('button', { name: '下一页', exact: true }).click()
    }
  })
}

test('PDF files render real pages with a local worker and no external worker setup', async ({ page }) => {
  const worker = page.waitForResponse((response) => /pdf\.worker.*\.mjs/.test(response.url()) && response.ok())
  const pdf = page.waitForResponse((response) => response.url().endsWith('/assets/pdf/sample.pdf') && response.ok())
  await page.goto(
    '/iframe.html?id=components-stateless-interactivebook--pdf-book&viewMode=story&args=defaultOpen:true;mode:double'
  )
  await Promise.all([worker, pdf])
  await expect(page.getByText('PDF 加载失败', { exact: true })).toHaveCount(0)
  await page.getByRole('button', { name: '进入目录', exact: true }).click()
  await page.getByRole('button', { name: '开始阅读', exact: true }).click()
  const image = page.locator('.bookFlipStage img[alt="第 1 页"]')
  await expect.poll(() => image.evaluate((node: HTMLImageElement) => node.complete && node.naturalWidth > 0)).toBe(true)
  await expect(image).toBeVisible()
  await expect(page.locator('[data-book-animating]')).toHaveCount(0)
  await page.locator('[data-interactive-book]').press('ArrowRight')
  const nextImage = page.locator('.bookFlipStage img[alt="第 3 页"]')
  await expect(nextImage).toBeVisible()
  await expect
    .poll(() => nextImage.evaluate((node: HTMLImageElement) => node.complete && node.naturalWidth > 0))
    .toBe(true)
})

test('an unavailable PDF reports a file error instead of a worker resolution error', async ({ page }) => {
  await page.route('**/assets/pdf/sample.pdf', (route) => route.fulfill({ status: 404, body: 'Missing PDF' }))
  await page.goto('/iframe.html?id=components-stateless-interactivebook--pdf-book&viewMode=story')
  await expect(page.getByText('PDF 加载失败', { exact: true })).toBeVisible()
  await expect(page.locator('body')).not.toContainText('Failed to resolve module specifier')
})

test('a multi-page journey keeps one rustling voice until its last turn', async ({ page }) => {
  await page.addInitScript(() => {
    const stats = { starts: 0, stops: 0, pulses: 0, loops: 0 }
    Object.assign(window, { bookAudioStats: stats })
    const start = AudioBufferSourceNode.prototype.start
    const stop = AudioBufferSourceNode.prototype.stop
    const ramp = AudioParam.prototype.linearRampToValueAtTime
    AudioBufferSourceNode.prototype.start = function (...args) {
      stats.starts++
      if (this.loop) stats.loops++
      return start.apply(this, args)
    }
    AudioBufferSourceNode.prototype.stop = function (...args) {
      stats.stops++
      return stop.apply(this, args)
    }
    AudioParam.prototype.linearRampToValueAtTime = function (...args) {
      if (args[0] > 0) stats.pulses++
      return ramp.apply(this, args)
    }
  })
  await page.goto('/iframe.html?id=components-stateless-interactivebook--default&viewMode=story&args=defaultOpen:true')
  await expect(page.locator('[data-book-mesh-ready="true"]')).toHaveCount(1)
  await page.getByRole('button', { name: '进入目录', exact: true }).click()
  await expect(page.getByRole('button', { name: /跳转至第 1 页/ })).toBeVisible()
  await expect(page.locator('[data-book-animating]')).toHaveCount(0)
  const stats = await page.evaluate(
    () =>
      (window as unknown as { bookAudioStats: { starts: number; stops: number; pulses: number; loops: number } })
        .bookAudioStats
  )
  expect(stats.starts).toBe(1)
  expect(stats.loops).toBe(1)
  expect(stats.pulses).toBeGreaterThan(1)
  expect(stats.stops).toBe(1)
})

const tiltedStory = '/iframe.html?id=components-stateless-interactivebook--open-tilt-reading&viewMode=story'

test('paper lighting settings reach the visible tilted sheet', async ({ page }) => {
  const storyId = 'components-stateless-interactivebook--default'
  await page.goto(`/iframe.html?id=${storyId}&viewMode=story&args=defaultOpen:true;defaultPage:0;openTilt:36`)
  const sheet = page.locator('.bookFlipStage > [aria-hidden="false"][data-density="soft"]').first()
  await expect(sheet).toBeVisible()
  const lighting = () => sheet.evaluate((node) => getComputedStyle(node, '::before').backgroundImage)
  const original = await lighting()
  await updateBookDesign(page, storyId, { paper: { curvature: 0, gutterDepth: 0 } })
  await expect(sheet).toHaveCSS('--book-curvature', '0')
  await expect(sheet).toHaveCSS('--book-gutter-depth', '0')
  expect(await lighting()).not.toEqual(original)
})

for (const mode of ['single', 'double'] as const) {
  test(`the ${mode}-page pastedown responds to the single-page gutter setting`, async ({ page }) => {
    const storyId = 'components-stateless-interactivebook--default'
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await page.goto(`/iframe.html?id=${storyId}&viewMode=story&args=mode:${mode};defaultOpen:true;openTilt:0`)
    const binding = page.getByRole('region', { name: '封面内页', exact: true })
    await expect(binding).toBeVisible()
    const plainPaper = { pattern: 'plain', backgroundColor: '#dddddd' }
    await updateBookDesign(page, storyId, { bindingPages: { frontInsideCover: plainPaper } })
    await expect(binding).toHaveAttribute('data-binding-pattern', 'plain')
    const innerEdge = async () => {
      const { data, info } = await sharp(await binding.screenshot({ scale: 'css' }))
        .removeAlpha()
        .raw()
        .toBuffer({ resolveWithObject: true })
      // The first 22 px of this unprinted margin include the binding overlay and contact line.
      return [1, 4, 12, 21].map((distance) => {
        const x = mode === 'single' ? distance : info.width - 1 - distance
        return data[(Math.floor(info.height / 2) * info.width + x) * info.channels]
      })
    }
    const original = await innerEdge()
    expect(original[0]).toBeLessThan(221 - 4)
    await updateBookDesign(page, storyId, {
      paper: { singlePageGutterDepth: 0 },
      bindingPages: { frontInsideCover: { ...plainPaper, accentColor: '#123456' } },
    })
    await expect(binding).toHaveCSS('--binding-accent', '#123456')
    const off = await innerEdge()
    if (mode === 'single') {
      expect(Math.abs(original[2] - 221)).toBeLessThanOrEqual(2)
      expect(Math.abs(original[3] - 221)).toBeLessThanOrEqual(2)
      for (const value of off) expect(Math.abs(value - 221)).toBeLessThanOrEqual(2)
    } else {
      expect(off).toEqual(original)
      expect(original[1]).toBeLessThan(221 - 10)
    }
  })
}

test('previewing either raised corner keeps the rest of the printed page still', async ({ page }) => {
  await page.setViewportSize({ width: 1400, height: 1000 })
  await page.goto(
    '/iframe.html?id=components-stateless-interactivebook--publisher-cover-layout&viewMode=story&args=defaultOpen:true;openTilt:32'
  )
  const stage = page.locator('[data-book-pagination-ready="true"] .bookFlipStage')
  await expect(stage).toBeVisible()
  await page.evaluate(() => document.fonts.ready)
  const { x, y, width, height } = (await stage.boundingBox())!
  // Compare ink well clear of the turning corner, including the title and the endpaper pattern.
  const clip = {
    x: Math.round(x + width * 0.53),
    y: Math.round(y + height * 0.12),
    width: Math.round(width * 0.32),
    height: Math.round(height * 0.68),
  }
  const print = async () =>
    sharp(await page.screenshot({ clip }))
      .greyscale()
      .raw()
      .toBuffer()
  const before = await print()
  const flap = stage.locator('.bookFlipMirrorContent')
  for (const top of [true, false]) {
    await page.mouse.move(x + width - (top ? 65 : 20), y + (top ? 10 : height - 28))
    await expect(flap).toBeVisible()
    const during = await print()
    const changed = during.reduce((count, value, i) => count + Number(Math.abs(value - before[i]) > 8), 0)
    expect(changed / before.length).toBeLessThan(0.001)
    await page.mouse.move(x + width / 2, y + height / 2)
    await expect(flap).toHaveCount(0)
  }
})

test('the inline tilt slider shares the jacket toolbar and updates its angle during a drag', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto(
    '/iframe.html?id=components-stateless-interactivebook-羊皮卷航海日志--pirate-atlas&viewMode=story&args=defaultOpen:true;openTilt:0'
  )
  const toolbar = page.getByRole('group', { name: '书籍阅读控制' })
  const slider = toolbar.getByRole('slider', { name: '调整阅读倾角' })
  await expect(slider).toBeVisible()
  await expect(slider).toHaveAttribute('min', '0')
  await expect(slider).toHaveAttribute('max', '36')
  await expect(toolbar.getByRole('switch', { name: '护封' })).toBeVisible()
  const bar = (await slider.boundingBox())!
  await page.mouse.move(bar.x + 4, bar.y + bar.height / 2)
  await page.mouse.down()
  await page.mouse.move(bar.x + bar.width / 2, bar.y + bar.height / 2, { steps: 6 })
  await expect(toolbar.getByText('18°', { exact: true })).toBeVisible()
  await page.mouse.up()
  await slider.press('ArrowRight')
  await expect(slider).toHaveAttribute('aria-valuetext', '19°')
  await slider.press('Home')
  await expect(slider).toHaveValue('0')
  await slider.press('End')
  await expect(slider).toHaveValue('36')
  await slider.fill('19')
  await expect(toolbar.getByText('19°', { exact: true })).toBeVisible()
  await expect(page.locator('[data-interactive-book]')).toHaveAttribute('data-open-3d', 'true')
  await expect(page.locator('[data-book-animating]')).toHaveCount(0)
  for (const width of [1400, 481, 401, 320]) {
    await page.setViewportSize({ width, height: 900 })
    await expect(slider).toBeVisible()
    await expect(toolbar.getByText('19°', { exact: true })).toBeVisible()
    const label = (await toolbar.getByText('19°', { exact: true }).boundingBox())!
    const track = (await slider.boundingBox())!
    expect(label.x + label.width / 2).toBeCloseTo(track.x + track.width / 2, 0)
    expect(label.y + label.height).toBeLessThanOrEqual(track.y)
    expect(await toolbar.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true)
    const close = (await toolbar.getByTitle('合上书籍').boundingBox())!
    expect(close.x + close.width).toBeLessThanOrEqual(width)
  }
})

test('the reading tilt story uses the 0 to 36 degree range', async ({ page }) => {
  await page.goto(tiltedStory)
  const slider = page.getByRole('slider', { name: '调整阅读倾角' })
  await expect(slider).toHaveAttribute('min', '0')
  await expect(slider).toHaveAttribute('max', '36')
  await expect(slider).toHaveValue('16')
  await slider.press('Home')
  await expect(slider).toHaveValue('0')
  await slider.press('End')
  await expect(slider).toHaveValue('36')
})

test('custom reading angle ranges expose their bounds to the slider', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('/iframe.html?id=components-stateless-interactivebook--custom-open-tilt-range&viewMode=story')
  const slider = page.getByRole('slider', { name: '调整阅读倾角' })
  await expect(slider).toHaveValue('12')
  await expect(slider).toHaveAttribute('min', '8')
  await expect(slider).toHaveAttribute('max', '24')
  await slider.press('Home')
  await expect(slider).toHaveValue('8')
  await slider.press('End')
  await expect(slider).toHaveValue('24')

  await page.evaluate(() => {
    const channel = (
      window as unknown as { __STORYBOOK_ADDONS_CHANNEL__: { emit: (event: string, payload: unknown) => void } }
    ).__STORYBOOK_ADDONS_CHANNEL__
    channel.emit('updateStoryArgs', {
      storyId: 'components-stateless-interactivebook--custom-open-tilt-range',
      updatedArgs: { openTilt: 0, openTiltRange: [-0.5, 1.5] },
    })
  })
  await expect(slider).toHaveAttribute('step', 'any')
  await expect(slider).toHaveValue('0')
  await slider.fill('0.25')
  await expect(slider).toHaveAttribute('aria-valuetext', '0.25°')
  await slider.press('ArrowRight')
  await expect(slider).toHaveValue('1.25')
})

test('a horizontal cover starts at its configured angle and drags past one turn', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('/iframe.html?id=components-stateless-interactivebook--horizontal-cover&viewMode=story')
  const cover = page.getByRole('button', { name: /拖动旋转封面或点击打开/ })
  const surface = page.locator('[data-book-preview-surface]')
  await expect(cover).toBeVisible()
  await expect(surface).toHaveCSS('--book-preview-pitch', '-90deg')
  await expect(surface).toHaveCSS('--book-preview-yaw', '-135deg')
  const box = (await cover.boundingBox())!
  const x = box.x + box.width / 2
  const y = box.y + box.height / 2
  await page.mouse.move(x, y)
  await page.mouse.down()
  await page.mouse.move(x + 500, y + 300, { steps: 12 })
  await page.mouse.up()
  await expect(surface).toHaveCSS('--book-preview-pitch', '75deg')
  await expect(surface).toHaveCSS('--book-preview-yaw', '240deg')
})

test('the horizontal rotation example switches poses and plays a full turn', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('/iframe.html?id=components-stateless-interactivebook--horizontal-spin-360&viewMode=story')
  const surface = page.locator('[data-book-preview-surface]')
  const rotation = page.getByRole('slider', { name: '合书旋转角' })
  const tilt = page.getByRole('slider', { name: '合书俯仰角' })
  await expect(page.locator('[data-book-mesh-ready="true"]')).toHaveCount(1)
  await expect(tilt).toHaveValue('-60')
  await expect(surface).toHaveCSS('--book-preview-pitch', '-60deg')
  await page.getByRole('button', { name: '水平 −90°' }).click()
  await expect(tilt).toHaveValue('-90')
  await expect(surface).toHaveCSS('--book-preview-pitch', '-90deg')
  await page.getByRole('button', { name: '斜视 −60°' }).click()
  await rotation.fill('90')
  await expect(surface).toHaveCSS('--book-preview-yaw', '-90deg')
  await page.getByRole('button', { name: '旋转一圈' }).click()
  await expect(page.getByRole('button', { name: '正在旋转…' })).toBeDisabled()
  await expect
    .poll(async () => {
      const angle = Number(await rotation.inputValue())
      return angle > 0 && angle < 360
    })
    .toBe(true)
  await expect(rotation).toHaveValue('360', { timeout: 10000 })
  await expect(surface).toHaveCSS('--book-preview-yaw', '-360deg')
  await expect(page.getByRole('button', { name: '旋转一圈' })).toBeEnabled()
})

test('a negatively tilted page can still be dragged from its projected corner', async ({ page }) => {
  await page.goto(
    '/iframe.html?id=components-stateless-interactivebook--custom-open-tilt-range&viewMode=story&args=defaultPage:2'
  )
  const book = page.locator('[data-book-pagination-ready="true"]')
  await expect(book).toBeVisible()
  await page.evaluate(() => {
    const channel = (
      window as unknown as { __STORYBOOK_ADDONS_CHANNEL__: { emit: (event: string, payload: unknown) => void } }
    ).__STORYBOOK_ADDONS_CHANNEL__
    channel.emit('updateStoryArgs', {
      storyId: 'components-stateless-interactivebook--custom-open-tilt-range',
      updatedArgs: { openTilt: -16, openTiltRange: [-45, 45] },
    })
  })
  const stage = book.locator('.bookFlipStage')
  await expect(book.locator('[data-book-preview-surface]')).toHaveCSS('--book-open-tilt', '-16deg')
  await expect(book).toHaveAttribute('data-open-3d', 'true')
  const { x, y, width, height } = (await stage.boundingBox())!
  await page.mouse.move(x + width - 16, y + height - 22)
  await page.mouse.down()
  await page.mouse.move(x + width * 0.52, y + height * 0.72, { steps: 12 })
  await expect(stage.locator('.bookFlipMirrorContent')).toBeVisible()
  await page.mouse.up()
  await expect(book.locator('[data-book-animating]')).toHaveCount(0)
})

test('returning from the back cover restores a multi-turn initial rotation', async ({ page }) => {
  await page.goto(
    '/iframe.html?id=components-stateless-interactivebook--default&viewMode=story&args=defaultOpen:true;rotation:1080'
  )
  const book = page.locator('[data-interactive-book]')
  await expect(book).toHaveAttribute('data-book-pagination-ready', 'true')
  await expect(book).toHaveAttribute('aria-busy', 'false')
  await expect(page.locator('[data-book-mesh-ready="true"]')).toHaveCount(1)
  await book.focus()
  await page.keyboard.press('End')
  await page.getByRole('button', { name: '翻到封底', exact: true }).click()
  await page.getByRole('button', { name: '封面', exact: true }).click()
  await expect(page.getByRole('button', { name: /拖动旋转封面或点击打开/ })).toBeVisible()
  await expect(page.locator('[data-book-preview-surface]')).toHaveCSS('--book-preview-yaw', '-1080deg')
})

test('a tilted spread seats both boards, the woven band and the original bookmark on one trim', async ({ page }) => {
  await page.goto(tiltedStory)
  const root = page.locator('[data-interactive-book]')
  await expect(root).toHaveAttribute('data-book-pagination-ready', 'true')
  await expect(root).toHaveAttribute('data-open-3d', 'true')
  await expect(root.locator('[data-open-stack]')).toHaveCount(1)
  await expect(root.locator('[data-open-stack="right"] [data-open-fore-edge]')).toBeVisible()
  const bookmark = root.locator('[data-book-ribbon="page"]')
  await expect(bookmark).toHaveCount(1)
  await expect(bookmark).toBeVisible()
  await expect(root.locator('[data-book-ribbon="strand"]')).toHaveCount(1)
  const stage = root.locator('.bookFlipStage')
  const depthAt16 = (await root.locator('[data-open-tail-edge]').boundingBox())!.height
  expect(depthAt16).toBeGreaterThan(6)
  await page.getByRole('button', { name: '进入目录', exact: true }).click()
  await page.getByRole('button', { name: /跳转至第 1 页/ }).click()
  await expect(root.locator('.bookFlipStage > [aria-hidden="false"] [data-book-source-face]').first()).toBeVisible()
  await expect(root.locator('[data-book-animating]')).toHaveCount(0)
  await expect(root.locator('[data-open-stack]')).toHaveCount(2)
  await expect(root.locator('[data-book-ribbon="page"]')).toBeHidden()

  const slider = page.getByRole('slider', { name: '调整阅读倾角' })
  const bar = (await slider.boundingBox())!
  await slider.fill('36')
  await expect(slider).toHaveValue('36')
  await expect(root.getByText('36°', { exact: true })).toBeVisible()
  expect((await slider.boundingBox())!.y).toBeCloseTo(bar.y, 0)

  const trim = (await stage.boundingBox())!
  const cut = (await root.locator('[data-open-tail-edge]').last().boundingBox())!
  const [left, right] = await root
    .locator('[data-open-board-tail]')
    .evaluateAll((boards) => boards.map((board) => board.getBoundingClientRect().toJSON()))
  expect(cut.height).toBeGreaterThan(depthAt16 + 2)
  expect(Math.abs(cut.y + cut.height - trim.y - trim.height)).toBeLessThan(1)
  expect(left.bottom).toBeCloseTo(right.bottom, 0)
  expect(left.right).toBeCloseTo(right.left, 0)
  expect(right.right).toBeGreaterThan(cut.x + cut.width)
  expect(right.bottom).toBeGreaterThan(cut.y + cut.height)
  const band = (await root.locator('[data-book-binding-detail="headband"]').last().boundingBox())!
  expect(band.y).toBeGreaterThan(cut.y)
  expect(band.y + band.height).toBeLessThanOrEqual(right.bottom + 1)
  expect(band.x + band.width / 2).toBeCloseTo(left.right, 0)
  expect(right.bottom).toBeLessThan(bar.y)
  const strand = root.locator('[data-book-ribbon="strand"]')
  const tail = (await strand.boundingBox())!
  expect(tail.y + tail.height).toBeGreaterThan(right.bottom)
  expect(tail.y + tail.height).toBeLessThan(bar.y)
  expect(await strand.evaluate((node) => getComputedStyle(node).getPropertyValue('--ribbon-tail'))).toBe('18px')
  await slider.fill('0')
  await expect(root.locator('[data-open-page-blocks]')).toHaveCount(0)
  await expect(root.locator('[data-book-ribbon="strand"]')).toHaveCount(1)
  await expect(root.getByText('0°', { exact: true })).toBeVisible()
})

for (const style of ['fold', 'rotate', 'slide']) {
  test(`36 degree ${style} turns transfer the paper stacks without moving the boards`, async ({ page }) => {
    await page.goto(`${tiltedStory}&args=openTilt:36;pageTurnStyle:${style};defaultPage:0`)
    const book = page.locator('[data-book-pagination-ready="true"]')
    await expect(book.locator('[data-open-stack]')).toHaveCount(2)
    const stackHeights = () =>
      book
        .locator('[data-open-tail-edge]')
        .evaluateAll((nodes) => nodes.map((node) => node.getBoundingClientRect().height))
    const before = await stackHeights()
    const board = book.locator('[data-open-board-tail]').first()
    const position = await board.boundingBox()
    const stage = (await page.locator('.bookFlipStage').boundingBox())!
    if (style === 'fold') await page.mouse.click(stage.x + stage.width - 10, stage.y + stage.height - 22)
    else await page.locator('[data-interactive-book]').press('ArrowRight')
    await expect.poll(async () => (await stackHeights())[0]).toBeGreaterThan(before[0])
    await expect(book.locator('[data-book-animating]')).toHaveCount(0)
    const after = await stackHeights()
    expect(after[1]).toBeLessThan(before[1])
    expect(after[0] + after[1]).toBeCloseTo(before[0] + before[1], 0)
    expect((await board.boundingBox())!.y).toBeCloseTo(position!.y, 0)
  })
}

test('tilted endpapers keep a flat pastedown, matching outer corners and the short original ribbon', async ({
  page,
}) => {
  await page.goto(`${tiltedStory}&args=openTilt:36`)
  const root = page.locator('[data-book-pagination-ready="true"]')
  const stage = root.locator('.bookFlipStage')
  const bounds = (await stage.boundingBox())!
  const ribbon = root.locator('[data-book-ribbon="strand"]')
  const tail = (await ribbon.boundingBox())!
  const { data, info } = await sharp(await page.screenshot())
    .removeAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true })
  // The bookmark stays continuous across the sloping trim and ends in
  // the original short notch. No detached, laterally extended fabric.
  const center = Math.round(bounds.x + bounds.width / 2)
  for (let y = Math.round(bounds.y + bounds.height) - 22; y < Math.floor(tail.y + tail.height) - 4; y++) {
    let red = 0
    for (let x = center + 4; x < center + 20; x++) {
      const offset = (y * info.width + x) * info.channels
      if (data[offset] - data[offset + 1] > 30) red++
    }
    expect(red, `ribbon at row ${y}`).toBeGreaterThan(1)
  }
  for (const side of ['left', 'right']) {
    if (side === 'right') {
      await page.locator('[data-interactive-book]').press('End')
      await expect(page.getByRole('region', { name: '封底内页', exact: true })).toBeVisible()
    }
    await expect(root.locator('[data-book-animating]')).toHaveCount(0)
    await expect(root.locator(`[data-open-stack="${side}"]`)).toHaveCount(0)
    await expect(stage.locator('[aria-hidden="false"][data-density="hard"]')).toHaveCSS('filter', 'none')
    const edge = root.locator('[data-open-tail-edge]')
    const corner = edge.locator('[data-open-corner]')
    const fore = (await root.locator('[data-open-fore-edge]').boundingBox())!
    const cut = (await edge.boundingBox())!
    const turn = (await corner.boundingBox())!
    expect(turn.y + turn.height).toBeCloseTo(cut.y + cut.height, 1)
    expect(Math.abs(fore.y + fore.height - turn.y)).toBeLessThan(1)
    // The tall fore-edge leans outward in perspective. Compare its
    // local width, since its screen bounding box includes that lean.
    const foreWidth = await root.locator('[data-open-fore-edge]').evaluate((node) => getComputedStyle(node).width)
    await expect(corner).toHaveCSS('width', foreWidth)
    expect(side === 'left' ? turn.x + turn.width : turn.x).toBeCloseTo(side === 'left' ? cut.x + cut.width : cut.x, 1)
    const paths = await corner.locator('path').evaluateAll((nodes) => nodes.map((path) => path.getAttribute('d')))
    expect(paths.length).toBeGreaterThan(10)
    expect(paths.every((path) => path?.includes('Q') && path.endsWith('V0'))).toBe(true)
  }
})

for (const side of ['left', 'right']) {
  test(`illustrated curl keeps the ${side} pastedown clear and trims both faces together`, async ({ page }) => {
    await page.setViewportSize({ width: 1400, height: 1000 })
    await page.goto(
      '/iframe.html?id=components-stateless-interactivebook-羊皮卷航海日志--pirate-atlas&viewMode=story&args=defaultOpen:true;openTilt:32'
    )
    const book = page.locator('[data-book-pagination-ready="true"]')
    const stage = book.locator('.bookFlipStage')
    const front = side === 'left'
    if (!front) {
      await expect(book).toBeVisible()
      await page.locator('[data-interactive-book]').press('End')
    }
    await expect(book.locator('[data-book-preview-surface]')).toHaveAttribute('data-open-hard-side', side)
    await expect(book.locator('[data-book-animating]')).toHaveCount(0)
    const { x, y, width, height } = (await stage.boundingBox())!
    const edge = front ? x + width : x
    const direction = front ? -1 : 1
    await page.mouse.move(edge + direction * 14, y + height - 30)
    await page.mouse.down()
    await page.mouse.move(edge + direction * width * 0.087, y + height * 0.917, { steps: 12 })
    const faces = stage.locator('.bookFlipTurning')
    await expect(faces).toHaveCount(2)
    const edges = await faces.evaluateAll(
      (nodes, left) =>
        nodes.map((node) => {
          const points = [...getComputedStyle(node).clipPath.matchAll(/(-?[\d.]+)px -?[\d.]+px/g)].map((match) =>
            Number(match[1])
          )
          return left ? node.clientWidth - Math.max(...points) : Math.min(...points)
        }),
      front
    )
    expect(edges[0]).toBeGreaterThan(0)
    expect(edges[0]).toBeCloseTo(edges[1], 1)
    const pastedownStack = book.locator(`[data-open-stack="${side}"]`)
    await expect(pastedownStack).toBeHidden()
    // Even just before landing the board is still exposed. Pull back
    // and cancel to verify the same trim survives the return motion.
    await page.mouse.move(edge + direction * width * 0.46, y + height * 0.976, { steps: 8 })
    await expect(pastedownStack).toBeHidden()
    await page.mouse.move(edge + direction * width * 0.087, y + height * 0.917, { steps: 8 })
    await page.mouse.up()
    await expect(book.locator('[data-book-animating]')).toHaveCount(0)
    await expect(book.locator('[data-book-preview-surface]')).toHaveAttribute('data-open-hard-side', side)
  })
}

test('peeling the last corner reveals just the pastedown under it and keeps the rest of the cut', async ({ page }) => {
  await page.goto(`${tiltedStory}&args=openTilt:36;defaultPage:7`)
  const book = page.locator('[data-book-pagination-ready="true"]')
  const stage = book.locator('.bookFlipStage')
  const wrapper = book.locator('[data-book-preview-surface]')
  await expect(stage).toBeVisible()
  await page.locator('[data-interactive-book]').press('End')
  await expect(wrapper).toHaveAttribute('data-open-hard-side', 'right')
  await expect(wrapper).not.toHaveAttribute('data-book-animating')
  await page.locator('[data-interactive-book]').press('ArrowLeft')
  await expect(wrapper).not.toHaveAttribute('data-open-hard-side')
  await expect(wrapper).not.toHaveAttribute('data-book-animating')
  const { x, y, width, height } = (await stage.boundingBox())!
  const cut = book.locator('[data-open-stack="right"] [data-open-tail-edge]')
  const thickness = (await cut.boundingBox())!.height
  expect(thickness).toBeGreaterThan(2)
  await page.mouse.move(x + width - 15, y + height - 21)
  const flap = stage.locator('.bookFlipMirrorContent')
  await expect(flap).toBeVisible()
  const board = stage.locator('[data-density="hard"].--right:visible')
  await expect(board).toHaveCSS('clip-path', /polygon/)
  await expect(cut).toBeVisible()
  expect((await cut.boundingBox())!.height).toBeGreaterThan(thickness * 0.85)
  // The crease highlight must stop at the paper surface, above the cut.
  await expect(stage.locator('.bookFlipShadowMask')).toHaveCSS('clip-path', /inset/)
  await expect
    .poll(() => wrapper.evaluate((el) => parseFloat(getComputedStyle(el).getPropertyValue('--book-crease-rise'))))
    .toBeGreaterThan(1)
  await page.mouse.move(5, 5)
  await expect(flap).toHaveCount(0)
  await expect(cut).toBeVisible()
  await page.locator('[data-interactive-book]').press('ArrowRight')
  await expect(wrapper).toHaveAttribute('data-open-hard-side', 'right')
  await expect(wrapper).not.toHaveAttribute('data-book-animating')
  await expect(cut).toBeHidden()
  await expect(board).toHaveCSS('clip-path', 'none')
})

test('the suspended leaf clears the gutter before settling into the sewing', async ({ page }) => {
  await page.goto(
    '/iframe.html?id=components-stateless-interactivebook--publisher-cover-layout&viewMode=story&args=defaultOpen:true;openTilt:30'
  )
  const book = page.locator('[data-book-pagination-ready="true"]')
  const stage = book.locator('.bookFlipStage')
  await expect(stage).toBeVisible()
  await page.locator('[data-interactive-book]').press('ArrowRight')
  await expect(book.locator('.bookFlipStage > [aria-hidden="false"] [data-book-matter="half-title"]')).toBeVisible()
  await expect(book.locator('[data-book-animating]')).toHaveCount(0)
  const { x, y, width, height } = (await stage.boundingBox())!
  await page.mouse.move(x + width - 18, y + height - 21)
  await page.mouse.down()
  // Sample above the woven band. The shadow in the gutter remains visible
  // until the paper reaches it, even when the flap already crosses the spine.
  const gutter = async () => {
    const clip = { x: Math.round(x + width / 2) - 1, y: Math.round(y + height) - 13, width: 3, height: 3 }
    const pixels = await sharp(await page.screenshot({ clip }))
      .greyscale()
      .raw()
      .toBuffer()
    return pixels.reduce((sum, value) => sum + value, 0) / pixels.length
  }
  await page.mouse.move(x + width * 0.52, y + height * 0.8, { steps: 12 })
  await expect(stage.locator('.bookFlipMirrorContent')).toBeVisible()
  const suspended = await gutter()
  await page.mouse.move(x + width * 0.35, y + height * 0.8, { steps: 8 })
  expect(await gutter()).toBeGreaterThan(suspended + 30)
  await page.mouse.up()
})

test('a horizontal pull raises the far trim without pressing the foot below the board', async ({ page }) => {
  await page.goto(`${tiltedStory}&args=openTilt:36;defaultPage:2`)
  const stage = page.locator('[data-book-pagination-ready="true"] .bookFlipStage')
  const { x, y, width, height } = (await stage.boundingBox())!
  await page.mouse.move(x + width - 16, y + height / 2)
  await page.mouse.down()
  await page.mouse.move(x + width * 0.54, y + height / 2, { steps: 8 })
  const trim = await stage.locator('.bookFlipMirrorContent').evaluate((node) => {
    const matrix = new DOMMatrix(getComputedStyle(node).transform)
    const head = matrix.transformPoint({ x: node.clientWidth, y: 0 })
    const foot = matrix.transformPoint({ x: node.clientWidth, y: node.clientHeight })
    return { head: head.y / head.w, foot: foot.y / foot.w - node.clientHeight }
  })
  expect(Math.abs(trim.foot)).toBeLessThan(1)
  expect(trim.head).toBeLessThan(-5)
  await page.mouse.up()
})

test('level corner drag rounds the moving paper and leaves resting pages flat', async ({ page }) => {
  await page.setViewportSize({ width: 1400, height: 1000 })
  await page.goto(`${tiltedStory}&args=openTilt:0;defaultPage:2`)
  const book = page.locator('[data-book-pagination-ready="true"]')
  const stage = book.locator('.bookFlipStage')
  const { x, y, width, height } = (await stage.boundingBox())!
  await page.mouse.move(x + 14, y + height - 22)
  await page.mouse.down()
  await page.mouse.move(x + width * 0.51, y + height * 0.72, { steps: 12 })
  await expect(stage.locator('.bookFlipMirrorContent')).toHaveCSS('filter', /-fold/)
  await expect(stage.locator('.bookFlipShadow')).toBeVisible()
  await expect(stage.locator('.bookFlipCast')).toBeVisible()
  const map = book.locator('filter[id$="-fold"] feDisplacementMap')
  expect(Number(await map.getAttribute('scale'))).toBeGreaterThan(0)
  await page.mouse.up()
  await expect(book.locator('[data-book-animating]')).toHaveCount(0)
  await expect(book.locator('[data-open-stack]')).toHaveCount(0)
  await expect(stage.locator('[data-density="soft"]:visible').first()).toHaveCSS('filter', 'none')
})

for (const corner of ['top', 'bottom']) {
  test(`tilted ${corner} corner drag carries its own bend and occludes the binding`, async ({ page }) => {
    await page.setViewportSize({ width: 1400, height: 1000 })
    const top = corner === 'top'
    await page.goto(`${tiltedStory}&args=openTilt:${top ? 18 : 36};defaultPage:${top ? 6 : 0}`)
    const stage = page.locator('[data-book-pagination-ready="true"] .bookFlipStage')
    const { x, y, width, height } = (await stage.boundingBox())!
    await page.mouse.move(top ? x + width * 0.91 : x + width - 13, top ? y + 12 : y + height - 22)
    await page.mouse.down()
    await page.mouse.move(x + width * 0.56, y + height * (top ? 0.315 : 0.64), { steps: 12 })
    const flap = stage.locator('.bookFlipMirrorContent')
    await expect(flap).toBeVisible()
    await expect(flap).toHaveCSS('filter', /-fold/)
    const faces = stage.locator('.bookFlipTurning')
    await expect(faces).toHaveCount(2)
    expect(await faces.evaluateAll((nodes) => new Set(nodes.map((node) => getComputedStyle(node).filter)).size)).toBe(1)
    expect(await stage.evaluate((node) => getComputedStyle(node.parentElement!).filter)).toBe('none')
    const { data, info } = await sharp(await page.screenshot())
      .removeAlpha()
      .raw()
      .toBuffer({ resolveWithObject: true })
    const seam = Math.round(top ? y + height : y)
    for (let row = seam - 2; row <= seam + 3; row++) {
      for (let col = Math.round(x + width / 2) - 8; col < Math.round(x + width / 2) + 17; col++) {
        const offset = (row * info.width + col) * info.channels
        expect(data[offset] - data[offset + 1], `binding leaking through the leaf at ${col},${row}`).toBeLessThan(24)
      }
    }
    // Crossing the spine is still part of the pull, not a completed turn.
    const cast = stage.locator('.bookFlipCast')
    const shadow = stage.locator('.bookFlipShadow')
    // Measure the projected free edge. With perspective, the raw matrix
    // coefficient also contains the height change along the crease.
    const twist = () =>
      flap.evaluate((node) => {
        const matrix = new DOMMatrix(getComputedStyle(node).transform)
        const head = matrix.transformPoint({ x: node.clientWidth, y: 0 })
        const foot = matrix.transformPoint({ x: node.clientWidth, y: node.clientHeight })
        const dx = foot.x / foot.w - head.x / head.w
        const dy = foot.y / foot.w - head.y / head.w
        return Math.abs(dx) / Math.hypot(dx, dy)
      })
    await page.mouse.move(x + width * 0.49, y + height * (top ? 0.32 : 0.68), { steps: 4 })
    await expect(shadow).toBeVisible()
    await expect(cast).toBeVisible()
    const middle = await twist()
    const lighting = await flap.evaluate((node) => {
      const style = getComputedStyle(node, '::after')
      return { span: parseFloat(style.getPropertyValue('--book-roll-span')), strength: Number(style.opacity) }
    })
    expect(lighting.span).toBeGreaterThan(120)
    expect(lighting.strength).toBeGreaterThan(0.25)
    expect(middle).toBeGreaterThan(0.05)
    expect(middle).toBeLessThan(0.22)
    expect(await cast.evaluate((node) => Number(getComputedStyle(node).opacity))).toBeGreaterThan(0.05)
    await page.mouse.move(x + width * 0.3, y + height * (top ? 0.32 : 0.68), { steps: 6 })
    expect(await twist()).toBeLessThan(middle / 2)
    await page.mouse.up()
    await expect(cast).toBeHidden()
    await expect(shadow).toBeHidden()
  })
}

test('tilting keeps both case rims at the flat book thickness', async ({ page }) => {
  await page.goto(`${tiltedStory}&args=openTilt:0`)
  const root = page.locator('[data-book-pagination-ready="true"]')
  const boards = root.locator('[class*="spreadBoards"] > div')
  await expect(boards).toHaveCount(2)
  const rim = () =>
    boards.evaluateAll((nodes) =>
      nodes.map((node) => {
        const outside = getComputedStyle(node, '::before')
        const lining = getComputedStyle(node, '::after')
        return ['top', 'bottom'].map(
          (edge) => parseFloat(lining.getPropertyValue(edge)) - parseFloat(outside.getPropertyValue(edge))
        )
      })
    )
  const flat = await rim()
  const slider = page.getByRole('slider', { name: '调整阅读倾角' })
  const edgeStyle = (tilted: boolean) =>
    root
      .locator(tilted ? '[data-open-fore-edge]' : '[aria-hidden="false"] [class*="readingPageLayers"] > span')
      .evaluate((el) => {
        const { width, backgroundColor, backgroundImage } = getComputedStyle(el)
        return { width, backgroundColor, backgroundImage }
      })
  const original = await edgeStyle(false)
  for (const value of [1, 4, 9, 16, 36, 0]) {
    await slider.fill(String(value))
    await expect(root.getByText(`${value}°`, { exact: true })).toBeVisible()
    expect(await rim()).toEqual(flat)
    expect(await edgeStyle(!!value)).toEqual(original)
    if (value) {
      const thickness = await root
        .locator('[data-open-board-tail]')
        .first()
        .evaluate((node) => getComputedStyle(node).height)
      expect(parseFloat(thickness)).toBe(flat[0][1])
    }
  }
})

test('both upper fore-edges slope from the raised sheet down to the board', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto(`${tiltedStory}&args=openTilt:36;defaultPage:2`)
  const edges = page.locator('[data-book-pagination-ready="true"] [data-open-fore-edge]')
  await expect(edges).toHaveCount(2)
  // Isolate the edge ink from the nearly identical paper and backdrop colors.
  await page.addStyleTag({
    content: '[data-open-fore-edge] { --book-edge-paper: magenta; --book-edge-line: magenta; }',
  })
  const samples = await edges.evaluateAll((nodes) =>
    nodes.map((edge) => {
      const rise = -parseFloat(getComputedStyle(edge).top)
      const point = document.createElement('i')
      Object.assign(point.style, { position: 'absolute', width: '0', height: '0' })
      edge.append(point)
      const result = [
        [65, 0.08],
        [45, 1.05],
      ].map(([across, depth]) => {
        point.style.left = `${across}%`
        point.style.top = `${depth * rise}px`
        const { x, y } = point.getBoundingClientRect()
        return { x, y }
      })
      point.remove()
      return result
    })
  )
  const { data, info } = await sharp(await page.screenshot({ scale: 'css' }))
    .raw()
    .toBuffer({ resolveWithObject: true })
  for (const pair of samples) {
    const ink = pair.map(({ x, y }) => {
      const offset = (Math.round(y) * info.width + Math.round(x)) * info.channels
      return data[offset] - data[offset + 1]
    })
    expect(ink[0]).toBeLessThan(25)
    expect(ink[1]).toBeGreaterThan(80)
  }
})

test('the curved head retains its margin above the copyright and contents and meets the outer edge', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto(
    '/iframe.html?id=components-stateless-interactivebook--golden-jacket&viewMode=story&args=defaultOpen:true;openTilt:36'
  )
  const book = page.locator('[data-book-pagination-ready="true"]')
  const stage = book.locator('.bookFlipStage')
  const { x, y, width } = (await stage.boundingBox())!
  await page.locator('[data-interactive-book]').press('ArrowRight')
  await expect(stage.locator('[aria-hidden="false"] [data-book-matter="half-title"]')).toBeVisible()
  for (const title of ['版权与出版信息', '目录']) {
    await page.locator('[data-interactive-book]').press('ArrowRight')
    await expect(stage.locator('[aria-hidden="false"]').getByText(title, { exact: true })).toBeVisible()
    await expect(book.locator('[data-book-animating]')).toHaveCount(0)
    const edge = (await book.locator('[data-open-stack="right"] [data-open-fore-edge]').boundingBox())!
    const { data, info } = await sharp(await page.screenshot())
      .removeAlpha()
      .raw()
      .toBuffer({ resolveWithObject: true })
    const topAt = (fraction: number) => {
      // The far edge is narrower in perspective than the stage's bounding box.
      const spineX = x + width / 2
      const col = Math.round(spineX + (edge.x - spineX) * fraction)
      // The warm sheet and the neutral backdrop can have the same red
      // channel. Detect the paper tint across the full width.
      const paperTint = (row: number) => {
        const offset = (row * info.width + col) * info.channels
        return data[offset] - data[offset + 2]
      }
      for (let row = Math.round(y) - 30; row <= y + 2; row++) {
        if (paperTint(row) > 2) return row
      }
      return y + 3
    }
    const shoulder = topAt(0.45)
    const outer = topAt(0.97)
    expect(shoulder).toBeLessThan(outer - 1)
    expect(outer).toBeLessThan(y - 4)
    expect(Math.abs(outer - edge.y)).toBeLessThan(2)
  }
})

for (const angle of [0, 36]) {
  test(`the print stays fixed to the sheet throughout a ${angle} degree turn`, async ({ page }) => {
    await page.goto(`${tiltedStory}&args=openTilt:${angle}`)
    const root = page.locator('[data-book-pagination-ready="true"]')
    const stage = root.locator('.bookFlipStage')
    const { x, y, width, height } = (await stage.boundingBox())!
    const fore = angle ? (await root.locator('[data-open-fore-edge]').boundingBox())! : null
    // Begin on the raised paper above the original rectangular stage.
    const grab = fore ? { x: fore.x - 12, y: fore.y + 4 } : { x: x + width - 15, y: y + 10 }
    if (fore) expect(grab.y).toBeLessThan(y)
    await page.mouse.move(grab.x, grab.y)
    await page.mouse.down()
    const print = stage.locator('.bookFlipMirrorContent > .bookFlipContent')
    for (const fraction of [0.73, 0.58, 0.43, 0.32]) {
      await page.mouse.move(x + width * fraction, y + height * 0.16, { steps: 4 })
      await expect(print).toBeVisible()
      const matrix = await print.evaluate((node) => {
        const m = new DOMMatrix(getComputedStyle(node).transform)
        return [m.is2D, m.a, m.b, m.c, m.d, m.e, m.f]
      })
      expect(matrix).toEqual([true, -1, 0, 0, 1, 0, 0])
    }
    await page.mouse.up()
    await expect(root.locator('[data-book-animating]')).toHaveCount(0)
  })
}
