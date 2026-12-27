import { expect, test } from '@playwright/test'

test('Shell keeps its navigation visible while switching remote routes and reloading a deep link', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('i18nextLng', 'zh'))
  await page.goto('/#/portal')
  const shellNavigation = page.getByRole('navigation', { name: '子应用' })
  const shellPages = page.getByRole('navigation', { name: 'Shell 自有页面' })
  await expect(shellNavigation).toBeVisible()
  await expect(shellPages).toBeVisible()

  await shellNavigation.getByRole('link', { name: '研发需求中心' }).click()
  await expect(page).toHaveURL(/#\/projectA\/requirements/)
  await expect(page.getByRole('heading', { name: '研发需求中心' })).toBeVisible()
  await expect(shellNavigation).toBeVisible()
  await expect(shellNavigation.getByRole('link', { name: '研发需求中心' })).toHaveAttribute('aria-current', 'page')

  await page.getByRole('link', { name: '优化登录页面' }).click()
  await expect(page).toHaveURL(/#\/projectA\/requirements\/req-login/)
  await page.reload()
  await expect(page.getByRole('heading', { name: '优化登录页面' })).toBeVisible()
  await expect(shellNavigation).toBeVisible()

  await shellNavigation.getByRole('link', { name: '测试质量中心' }).click()
  await expect(page).toHaveURL(/#\/projectB\/tasks/)
  await expect(page.getByRole('heading', { name: '测试质量中心' })).toBeVisible()
  await expect(shellNavigation.getByRole('link', { name: '测试质量中心' })).toHaveAttribute('aria-current', 'page')
  await expect(shellPages).toBeVisible()
  await shellPages.getByRole('link', { name: '架构地图' }).click()
  await expect(page).toHaveURL(/#\/architecture/)
})

test('Shell navigation and remote content remain usable on a narrow screen', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.addInitScript(() => localStorage.setItem('i18nextLng', 'zh'))
  await page.goto('/#/projectA/requirements/req-login')
  const shellNavigation = page.getByRole('navigation', { name: '子应用' })
  await expect(shellNavigation).toBeVisible()
  await expect(page.getByRole('heading', { name: '优化登录页面' })).toBeVisible()
  await shellNavigation.getByRole('link', { name: '测试质量中心' }).click()
  await expect(page.getByRole('heading', { name: '测试质量中心' })).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
})

test('English navigation groups and test titles have room on a narrow screen', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.addInitScript(() => localStorage.setItem('i18nextLng', 'en'))
  await page.goto('/#/projectB/tasks')
  await expect(page.getByRole('heading', { name: 'Testing and quality' })).toBeVisible()
  for (const [name, firstLink] of [
    ['Shell pages', 'Application portal'],
    ['Remote applications', 'Requirements center'],
  ]) {
    const group = page.getByRole('navigation', { name })
    const label = await group.getByText(name, { exact: true }).boundingBox()
    const link = await group.getByRole('link', { name: firstLink }).boundingBox()
    expect(label).not.toBeNull()
    expect(link).not.toBeNull()
    expect(label!.y + label!.height).toBeLessThanOrEqual(link!.y)
  }
  const task = page.getByRole('link', { name: '验证列表筛选和重置' })
  const title = await task.boundingBox()
  const row = task.locator('xpath=ancestor::li[1]')
  const rowBox = await row.boundingBox()
  const details = await row.getByRole('link', { name: 'Test task details' }).boundingBox()
  expect(title).not.toBeNull()
  expect(rowBox).not.toBeNull()
  expect(details).not.toBeNull()
  expect(title!.width).toBeGreaterThan(90)
  expect(title!.height).toBeLessThan(64)
  expect(rowBox!.height).toBeLessThan(180)
  expect(details!.y - (title!.y + title!.height)).toBeLessThan(120)
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
})

test('both applications keep desktop filters aligned and content sections separated', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.addInitScript(() => localStorage.setItem('i18nextLng', 'zh'))
  for (const entry of [
    { path: '/#/projectA/requirements', title: '研发需求中心', search: '搜索需求标题或描述', status: '筛选状态' },
    { path: '/#/projectB/tasks', title: '测试质量中心', search: '搜索测试任务', status: '状态' },
  ]) {
    await page.goto(entry.path)
    await expect(page.getByRole('heading', { name: entry.title })).toBeVisible()
    const search = page.getByLabel(entry.search)
    const status = page.getByLabel(entry.status)
    const searchBox = await search.boundingBox()
    const statusBox = await status.boundingBox()
    const notice = await page.getByRole('alert').filter({ hasText: '演示' }).boundingBox()
    const navigation = await page
      .getByRole('navigation', { name: entry.title === '研发需求中心' ? '需求列表' : entry.title })
      .boundingBox()
    const panel = await search.locator('xpath=ancestor::div[contains(@class,"wui-ant-card")][1]').boundingBox()
    expect(searchBox).not.toBeNull()
    expect(statusBox).not.toBeNull()
    expect(notice).not.toBeNull()
    expect(navigation).not.toBeNull()
    expect(panel).not.toBeNull()
    expect(Math.abs(searchBox!.y - statusBox!.y)).toBeLessThan(5)
    expect(statusBox!.x - (searchBox!.x + searchBox!.width)).toBeGreaterThanOrEqual(8)
    expect(notice!.y - (navigation!.y + navigation!.height)).toBeGreaterThanOrEqual(8)
    expect(panel!.y - (notice!.y + notice!.height)).toBeGreaterThanOrEqual(12)
  }
})

test('Shell theme switch keeps the active application highlighted', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('i18nextLng', 'zh'))
  await page.goto('/#/projectA/requirements')
  const active = page.getByRole('navigation', { name: '子应用' }).getByRole('link', { name: '研发需求中心' })
  await expect(active).toHaveAttribute('aria-current', 'page')
  const toggleDark = page.getByRole('button', { name: '暗黑模式' })
  await expect(toggleDark).toHaveAttribute('aria-pressed', 'false')
  await toggleDark.click()
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')
  await expect(page.getByRole('button', { name: '明亮模式' })).toHaveAttribute('aria-pressed', 'true')
  expect(await active.evaluate((element) => getComputedStyle(element).backgroundColor)).not.toBe('rgba(0, 0, 0, 0)')
  await page.getByRole('button', { name: '明亮模式' }).click()
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light')
  expect(await active.evaluate((element) => getComputedStyle(element).backgroundColor)).not.toBe('rgba(0, 0, 0, 0)')
})

test('Project A and B can still run independently', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('i18nextLng', 'zh'))
  await page.goto('http://localhost:5081/#/projectA/requirements')
  await expect(page.getByRole('heading', { name: '研发需求中心' })).toBeVisible()
  await expect(page.getByRole('navigation', { name: '子应用' })).toHaveCount(0)
  await page.reload()
  await expect(page.getByRole('heading', { name: '研发需求中心' })).toBeVisible()

  await page.goto('http://localhost:5082/#/projectB/tasks')
  await expect(page.getByRole('heading', { name: '测试质量中心' })).toBeVisible()
  await expect(page.getByRole('navigation', { name: '子应用' })).toHaveCount(0)
})

test('Shell language control updates both embedded applications and persists after reload', async ({ page }) => {
  await page.goto('/#/portal')
  await page.evaluate(() => localStorage.setItem('i18nextLng', 'zh'))
  await page.reload()
  await page.goto('/#/projectA/requirements')
  const shellOrigin = new URL(page.url()).origin
  await expect(page.getByRole('heading', { name: '研发需求中心' })).toBeVisible()
  await page.getByRole('button', { name: 'Switch to English' }).click()
  await expect(page.getByRole('heading', { name: 'Requirements center' })).toBeVisible()
  await expect(page.getByRole('navigation', { name: 'Remote applications' })).toBeVisible()
  await page
    .getByRole('navigation', { name: 'Remote applications' })
    .getByRole('link', { name: 'Testing center' })
    .click()
  await expect(page.getByRole('heading', { name: 'Testing and quality' })).toBeVisible()
  expect(new URL(page.url()).origin).toBe(shellOrigin)
  await page.reload()
  await expect(page.getByRole('heading', { name: 'Testing and quality' })).toBeVisible()
  await page.getByRole('button', { name: '切换为中文' }).click()
  await expect(page.getByRole('heading', { name: '测试质量中心' })).toBeVisible()
})

for (const app of [
  { url: 'http://localhost:5081/#/projectA/requirements', zh: '研发需求中心', en: 'Requirements center' },
  { url: 'http://localhost:5082/#/projectB/tasks', zh: '测试质量中心', en: 'Testing and quality' },
]) {
  test(`${app.url}: standalone language control switches and persists`, async ({ page }) => {
    await page.goto(app.url)
    await page.evaluate(() => localStorage.setItem('i18nextLng', 'zh'))
    await page.reload()
    await expect(page.getByRole('heading', { name: app.zh })).toBeVisible()
    await page.getByRole('button', { name: 'Switch to English' }).click()
    await expect(page.getByRole('heading', { name: app.en })).toBeVisible()
    await page.reload()
    await expect(page.getByRole('heading', { name: app.en })).toBeVisible()
    await page.getByRole('button', { name: '切换为中文' }).click()
    await expect(page.getByRole('heading', { name: app.zh })).toBeVisible()
  })
}

test('Shell loads Project A after validating its manifest', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('i18nextLng', 'zh'))
  const manifestResponse = page.waitForResponse('**/projectA/remote-manifest.json')
  await page.goto('/#/projectA/requirements')

  const response = await manifestResponse
  expect(response.ok()).toBeTruthy()
  expect(await response.json()).toMatchObject({ name: 'projectA', protocolVersion: 1 })
  await expect(page.getByRole('heading', { name: '研发需求中心' })).toBeVisible()
  await expect(page.getByRole('link', { name: '优化登录页面' })).toBeVisible()
})

test('Project A hands a requirement to Project B and receives the test result', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('i18nextLng', 'zh'))
  await page.goto('/#/projectA/requirements/req-login')
  await expect(page.getByRole('heading', { name: '优化登录页面' })).toBeVisible()
  await page.getByRole('button', { name: /交给测试|提交测试/ }).click()
  await expect(page).toHaveURL(/#\/projectB\/tasks\/new\?requirementId=req-login/)
  await expect(page.getByText('新建测试任务', { exact: true })).toBeVisible()
  await page.getByLabel('任务标题').fill('验证登录页面')
  await page.getByRole('button', { name: /创\s*建/ }).click()
  await expect(page).toHaveURL(/#\/projectB\/tasks\/(?!new)/)
  await expect(page.getByText('验证登录页面', { exact: true })).toBeVisible()
  await page.getByLabel('结果').click()
  await page.getByTitle('通过', { exact: true }).click()
  await page.getByLabel('测试说明').fill('桌面和移动端均通过')
  await page.getByRole('button', { name: '提交测试结果' }).click()
  await expect(page.locator('.wui-ant-tag').filter({ hasText: /^通过$/ })).toBeVisible()
  await page.getByRole('link', { name: '查看关联需求' }).click()
  await expect(page).toHaveURL(/#\/projectA\/requirements\/req-login/)
  await expect(page.getByText('已通过', { exact: true })).toBeVisible()
  await page.reload()
  await expect(page.getByText('已通过', { exact: true })).toBeVisible()
})

test('Shell remains usable when Project B is unavailable', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('i18nextLng', 'zh'))
  let requestCount = 0
  await page.route('**/projectB/remote-manifest.json', async (route) => {
    requestCount += 1
    await route.fulfill({ status: 503, contentType: 'application/json', body: '{"error":"unavailable"}' })
  })
  await page.goto('/#/projectB/tasks')
  await expect(page.getByText('远程应用暂时不可用')).toBeVisible()
  await expect.poll(() => requestCount).toBe(2)
  await expect(page.getByRole('navigation', { name: '子应用' })).toBeVisible()
  await expect(page.getByRole('navigation', { name: 'Shell 自有页面' })).toBeVisible()
  await page.getByRole('button', { name: '返回门户' }).click()
  await expect(page).toHaveURL(/#\/portal/)
  await expect(page.getByRole('heading', { name: '一个工作台，三个独立应用' })).toBeVisible()
})

test('both remote applications use the host language context', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('i18nextLng', 'en'))
  await page.goto('/#/projectA/requirements')
  await expect(page.getByRole('heading', { name: 'Requirements center' })).toBeVisible()
  await page.goto('/#/projectB/tasks')
  await expect(page.getByRole('heading', { name: 'Testing and quality' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'New test task' })).toBeVisible()
})
