import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { dirname, extname, join, resolve, sep } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { chromium } from '@playwright/test'

// Tests the shipped preview, never the Vite development server.
const projectRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const previewRoot = join(projectRoot, 'preview-dist')
const artifactRoot = join(projectRoot, 'artifacts')
const offlinePath = join(previewRoot, 'Ethen-UI-Preview.html')
assert(existsSync(join(previewRoot, 'index.html')), 'Run npm run build before browser verification.')
assert(existsSync(offlinePath), 'The standalone offline preview is missing. Run npm run build:preview.')
mkdirSync(artifactRoot, { recursive: true })

const report = {
  startedAt: new Date().toISOString(),
  target: 'production preview and standalone file',
  checks: [],
  screenshots: [],
  pageErrors: [],
  consoleErrors: [],
  failedRequests: [],
}
const mimeTypes = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png' }
const server = createServer((request, response) => {
  const pathname = decodeURIComponent(new URL(request.url ?? '/', 'http://localhost').pathname)
  if (pathname === '/favicon.ico') { response.writeHead(204); response.end(); return }
  const file = resolve(previewRoot, `.${pathname === '/' ? '/index.html' : pathname}`)
  if (!file.startsWith(previewRoot + sep) || !existsSync(file) || !statSync(file).isFile()) {
    response.writeHead(404); response.end('Not found'); return
  }
  response.writeHead(200, { 'content-type': mimeTypes[extname(file)] ?? 'application/octet-stream', 'cache-control': 'no-store' })
  response.end(readFileSync(file))
})
await new Promise((accept, reject) => { server.once('error', reject); server.listen(Number(process.env.PORT ?? 0), '127.0.0.1', accept) })
const address = server.address()
const baseUrl = `http://127.0.0.1:${address.port}/`
let browser
let page
let suite = 'startup'

async function frames() {
  await page.evaluate(() => new Promise(accept => requestAnimationFrame(() => requestAnimationFrame(accept))))
}
async function screenshot(name) {
  await frames()
  await page.screenshot({ path: join(artifactRoot, name), fullPage: true, animations: 'disabled' })
  report.screenshots.push(name)
}
async function check(name, run) {
  suite = name
  const started = performance.now()
  try {
    const evidence = await run()
    report.checks.push({ name, passed: true, durationMs: Math.round(performance.now() - started), ...(evidence ? { evidence } : {}) })
    console.log(`PASS ${name}`)
  } catch (error) {
    report.checks.push({ name, passed: false, durationMs: Math.round(performance.now() - started), error: error.stack ?? String(error) })
    console.error(`FAIL ${name}: ${error.message}`)
    if (page && !page.isClosed()) {
      try { await screenshot(`failure-${name.replace(/[^a-z0-9]+/gi, '-').toLowerCase()}.png`) } catch { /* Keep the original failure. */ }
    }
  }
}
async function fresh(width = 1440, height = 1100, url = baseUrl) {
  await page.setViewportSize({ width, height })
  await page.emulateMedia({ colorScheme: 'light', reducedMotion: 'no-preference' })
  await page.goto(url, { waitUntil: 'load' })
  await page.getByRole('heading', { name: '好界面，从这里开始。' }).waitFor()
  await frames()
}
async function navigate(name) {
  const navigation = page.getByRole('navigation', { name: '主导航' })
  const target = navigation.getByRole('button', { name })
  if (!await target.isVisible()) await page.getByRole('button', { name: '展开导航', exact: true }).click()
  await target.click()
  await frames()
}
async function noOverflow(label) {
  const dimensions = await page.evaluate(() => ({
    viewport: innerWidth,
    document: document.documentElement.scrollWidth,
    body: document.body.scrollWidth,
    offenders: [...document.querySelectorAll('body *')].filter(element => {
      const rect = element.getBoundingClientRect()
      const style = getComputedStyle(element)
      return rect.width > 0 && style.visibility !== 'hidden' && style.display !== 'none' && (rect.right > innerWidth + 2 || rect.left < -2) && !element.closest('svg')
    }).slice(0, 12).map(element => ({ tag: element.tagName, class: String(element.className), left: element.getBoundingClientRect().left, right: element.getBoundingClientRect().right })),
  }))
  assert(dimensions.document <= dimensions.viewport, `${label} overflow: ${JSON.stringify(dimensions)}`)
  return dimensions
}
async function assertDrawerAtRight(dialog) {
  await page.waitForFunction(() => !document.querySelector('.drawer__content[data-entering="true"]'))
  await frames()
  const rect = await dialog.boundingBox()
  const width = page.viewportSize().width
  assert(rect && Math.abs(rect.x + rect.width - width) <= 2, `Drawer should meet the right viewport edge: ${JSON.stringify({ rect, width })}`)
  assert(rect.x >= -1 && rect.width <= width, 'Drawer must fit inside the viewport')
  return { x: rect.x, width: rect.width, viewport: width }
}

try {
  browser = await chromium.launch({
    ...(process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH ? { executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH } : {}),
    headless: true,
    args: ['--no-sandbox', '--disable-dev-shm-usage', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
  })
  report.browserVersion = browser.version()
  const context = await browser.newContext({ viewport: { width: 1440, height: 1100 }, colorScheme: 'light', reducedMotion: 'no-preference' })
  await context.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: baseUrl })
  page = await context.newPage()
  page.setDefaultTimeout(8000)
  page.on('pageerror', error => report.pageErrors.push({ suite, message: error.message }))
  page.on('console', message => { if (message.type() === 'error') report.consoleErrors.push({ suite, message: message.text() }) })
  page.on('requestfailed', request => report.failedRequests.push({ suite, url: request.url(), error: request.failure()?.errorText }))

  await check('overview-theme-and-density', async () => {
    await fresh()
    await screenshot('overview-light.png')
    const root = page.locator('.eu-preview-root')
    await page.getByRole('button', { name: '松石绿', exact: true }).click()
    assert.equal(await root.getAttribute('data-eu-accent'), 'teal')
    await page.getByRole('button', { name: '鸢尾紫', exact: true }).click()
    const input = page.getByRole('textbox', { name: /^工作空间名称/ })
    const borderWidth = await input.evaluate(element => parseFloat(getComputedStyle(element).borderTopWidth))
    assert(borderWidth >= 1, 'Inputs must retain a visible border inside a white panel')
    const regularHeight = (await input.boundingBox()).height
    await page.getByRole('button', { name: '紧凑布局', exact: true }).click()
    await frames()
    const compactHeight = (await input.boundingBox()).height
    assert.equal(await root.getAttribute('data-eu-density'), 'compact')
    assert(compactHeight < regularHeight, `Compact inputs should be smaller: ${regularHeight} -> ${compactHeight}`)
    await page.getByRole('button', { name: '紧凑布局', exact: true }).click()
    await page.getByRole('button', { name: '深色模式', exact: true }).click()
    assert.equal(await root.getAttribute('data-eu-mode'), 'dark')
    await screenshot('overview-dark.png')
    await noOverflow('desktop overview')
    return { regularHeight, compactHeight, borderWidth }
  })

  await check('component-search-and-actions', async () => {
    await fresh()
    const search = page.getByRole('searchbox', { name: '搜索组件', exact: true })
    await search.fill('Tabs')
    await page.getByRole('heading', { name: '标签页', exact: true }).waitFor()
    assert.equal(await page.locator('.eu-demo-gallery > .eu-panel').count(), 1)
    await page.getByRole('tab', { name: '开发', exact: true }).click()
    await page.getByRole('heading', { name: '直接连接业务', exact: true }).waitFor()
    await search.fill('一个不存在的组件')
    await page.getByText('没有找到这个组件', { exact: true }).waitFor()
    await page.getByRole('button', { name: '清除搜索', exact: true }).last().click()
    await page.getByRole('button', { name: '创建项目', exact: true }).click()
    await page.getByRole('button', { name: '已创建', exact: true }).waitFor()
    return { galleryPanels: await page.locator('.eu-demo-gallery > .eu-panel').count() }
  })

  await check('settings-save-failure-success-reset', async () => {
    await fresh()
    await navigate('页面组合')
    const input = page.getByRole('textbox', { name: /^工作空间名称/ })
    await input.fill('新的工作空间')
    await page.getByRole('button', { name: '模拟保存失败', exact: true }).click()
    await page.getByRole('button', { name: '保存设置', exact: true }).click()
    await page.getByRole('alert').filter({ hasText: '示例服务暂时不可用' }).waitFor()
    assert.equal(await input.inputValue(), '新的工作空间')
    await page.getByRole('button', { name: '模拟保存失败', exact: true }).click()
    await page.getByRole('button', { name: '保存设置', exact: true }).click()
    await page.getByText('偏好设置已更新', { exact: true }).waitFor()
    assert(await page.getByRole('button', { name: '保存设置', exact: true }).isDisabled())
    await input.fill('未保存的草稿')
    await page.getByRole('button', { name: '重置', exact: true }).click()
    assert.equal(await input.inputValue(), '新的工作空间')
    await noOverflow('settings')
  })

  await check('list-search-filter-async-and-drawer', async () => {
    await fresh()
    await navigate('页面组合')
    await page.getByRole('tab', { name: '资源列表', exact: true }).click()
    const search = page.getByRole('searchbox', { name: '搜索界面资源', exact: true })
    await search.fill('工作空间')
    assert.equal(await page.locator('.eu-data-row').count(), 1)
    await page.getByRole('button', { name: /筛选状态/ }).click()
    await page.getByRole('option', { name: '草稿', exact: true }).click()
    await page.getByText('没有匹配结果', { exact: true }).waitFor()
    await page.getByRole('button', { name: '清除筛选', exact: true }).click()
    assert.equal(await search.inputValue(), '')
    assert.equal(await page.locator('.eu-data-row').count(), 6)
    await page.getByRole('button', { name: '失败', exact: true }).click()
    await page.getByRole('button', { name: '重试', exact: true }).click()
    await page.getByRole('button', { name: '失败', exact: true }).click()
    // A manually selected failure state must survive the previous retry deadline.
    await page.waitForTimeout(600)
    await page.getByRole('alert').filter({ hasText: '暂时无法读取资源' }).waitFor()
    await page.getByRole('button', { name: '重试', exact: true }).click()
    await page.locator('.eu-data-row').first().waitFor()
    await page.getByRole('button', { name: '加载', exact: true }).click()
    assert.equal(await page.locator('.eu-data-row').count(), 0)
    await page.getByRole('button', { name: '就绪', exact: true }).click()
    const trigger = page.locator('.eu-data-row').filter({ hasText: '工作空间设置' })
    await trigger.click()
    const dialog = page.getByRole('dialog', { name: '工作空间设置', exact: true })
    await dialog.waitFor()
    const rect = await assertDrawerAtRight(dialog)
    assert.equal(await dialog.evaluate(element => element.closest('[data-eu-mode]')?.getAttribute('data-eu-mode')), 'light')
    await screenshot('drawer.png')
    for (let index = 0; index < 4; index += 1) {
      await page.keyboard.press('Tab')
      assert(await page.evaluate(() => Boolean(document.activeElement?.closest('[role="dialog"]'))), 'Tab focus must remain in the modal drawer')
    }
    await page.keyboard.press('Shift+Tab')
    assert(await page.evaluate(() => Boolean(document.activeElement?.closest('[role="dialog"]'))), 'Reverse Tab focus must remain in the modal drawer')
    await page.keyboard.press('Escape')
    await dialog.waitFor({ state: 'detached' })
    await page.waitForFunction(element => document.activeElement === element, await trigger.elementHandle())
    await page.getByRole('button', { name: '深色模式', exact: true }).click()
    await trigger.click()
    await dialog.waitFor()
    await assertDrawerAtRight(dialog)
    assert.equal(await dialog.evaluate(element => element.closest('[data-eu-mode]')?.getAttribute('data-eu-mode')), 'dark')
    assert.notEqual(await dialog.evaluate(element => getComputedStyle(element).backgroundColor), 'rgb(255, 255, 255)', 'Dark drawers must not retain a white surface')
    await screenshot('drawer-dark.png')
    await page.keyboard.press('Escape')
    await dialog.waitFor({ state: 'detached' })
    return rect
  })

  await check('resizable-keyboard-and-navigation', async () => {
    await fresh()
    await navigate('页面组合')
    await page.getByRole('tab', { name: '工作空间', exact: true }).click()
    const panel = page.locator('.eu-demo-workspace-tree')
    const before = (await panel.boundingBox()).width
    const separator = page.getByRole('separator', { name: '调整面板大小', exact: true })
    await separator.focus()
    await separator.press('ArrowRight')
    await separator.press('ArrowRight')
    await frames()
    const after = (await panel.boundingBox()).width
    assert(after > before, `Keyboard resizing must change the left panel: ${before} -> ${after}`)
    await page.getByRole('button', { name: '设计笔记', exact: true }).click()
    await page.getByRole('heading', { name: '保持熟悉，留出个性。', exact: true }).waitFor()
    return { before, after }
  })

  await check('motion-controls-and-reduced-preference', async () => {
    await fresh()
    await navigate('动效')
    const beam = page.locator('.eu-border-beam')
    await beam.scrollIntoViewIfNeeded()
    await page.waitForFunction(() => document.querySelector('.eu-border-beam')?.getAttribute('data-running') === 'true')
    await page.getByRole('button', { name: '减少动态效果', exact: true }).click()
    assert.equal(await page.locator('.eu-preview-root').getAttribute('data-reduce-motion'), 'true')
    await page.waitForFunction(() => document.querySelector('.eu-border-beam')?.getAttribute('data-running') === 'false')
    await page.getByRole('button', { name: '增加 128', exact: true }).click()
    await page.waitForFunction(() => document.querySelector('.eu-animated-number [aria-hidden="true"]')?.textContent === '1,408')
    await page.getByRole('button', { name: '创造', exact: true }).click()
    await page.getByRole('heading', { name: '给想法一点空间', exact: true }).waitFor()
    await page.getByText('显示边缘光效', { exact: true }).click()
    assert.equal(await page.locator('.eu-border-beam').count(), 0)
    await page.getByRole('button', { name: '减少动态效果', exact: true }).click()
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await page.waitForFunction(() => document.querySelector('.eu-preview-root')?.getAttribute('data-reduce-motion') === 'true')
    return { appPreference: 'verified', systemPreference: 'verified' }
  })

  await check('glass-runtime-toggle-and-unmount', async () => {
    await fresh()
    await navigate('玻璃材质')
    const stage = page.locator('.eu-demo-glass-stage')
    const opticsSupported = await page.evaluate(() => CSS.supports('backdrop-filter', 'url("#test")'))
    if (opticsSupported) await page.waitForFunction(() => document.querySelectorAll('.eu-demo-glass-stage svg filter').length > 0)
    const enabledFilters = await stage.locator('svg filter').count()
    const card = page.locator('.eu-demo-glass-card')
    const materialLayout = await page.evaluate(() => {
      const card = document.querySelector('.eu-demo-glass-card')
      const mini = document.querySelector('.eu-demo-glass-mini')
      const stage = document.querySelector('.eu-demo-glass-stage')
      return { cardBackground: getComputedStyle(card).backgroundColor, backdropFilter: getComputedStyle(card, '::before').backdropFilter, miniPosition: getComputedStyle(mini).position, miniWidth: mini.getBoundingClientRect().width, stageWidth: stage.getBoundingClientRect().width }
    })
    assert.equal(materialLayout.cardBackground, 'rgba(0, 0, 0, 0)', 'The glass surface must expose its material layer instead of an opaque background')
    assert.notEqual(materialLayout.backdropFilter, 'none', 'The visible glass material must retain its backdrop filter')
    assert.equal(materialLayout.miniPosition, 'absolute', 'The floating glass sample must retain its layout position')
    assert(materialLayout.miniWidth < materialLayout.stageWidth * 0.5, 'The floating glass sample must stay compact')
    await card.scrollIntoViewIfNeeded()
    const box = await card.boundingBox()
    await page.mouse.move(box.x + box.width - 28, box.y + 25)
    await page.mouse.down()
    await page.mouse.move(box.x + box.width - 3, box.y + 37, { steps: 6 })
    await page.mouse.up()
    await screenshot('glass.png')
    await page.getByText('启用材质效果', { exact: true }).click()
    assert.equal(await page.getByRole('switch', { name: '启用材质效果', exact: true }).isChecked(), false)
    await page.waitForFunction(() => document.querySelectorAll('.eu-demo-glass-stage svg filter').length === 0)
    assert.match(await card.evaluate(element => getComputedStyle(element, '::before').backdropFilter), /blur\(/, 'Disabling optics must keep the static blurred material')
    await page.getByText('启用材质效果', { exact: true }).click()
    if (opticsSupported) await page.waitForFunction(() => document.querySelectorAll('.eu-demo-glass-stage svg filter').length > 0)
    await page.getByRole('button', { name: '减少动态效果', exact: true }).click()
    await page.waitForFunction(() => document.querySelectorAll('.eu-demo-glass-stage svg filter').length === 0)
    await navigate('总览')
    assert.equal(await page.locator('.eu-glass-theme').count(), 0)
    assert.equal(await page.locator('filter[data-profile="convex-squircle"]').count(), 0)
    return { opticsSupported, enabledFilters, filtersAfterUnmount: 0, materialLayout }
  })

  await check('ai-guide-and-copy', async () => {
    await fresh()
    await navigate('AI 接入')
    await page.getByRole('heading', { name: '下一次，把规范一起交给 AI。', exact: true }).waitFor()
    assert(await page.getByText('AI_INTEGRATION.md', { exact: true }).count() > 0)
    await page.getByRole('button', { name: '复制代码', exact: true }).first().click()
    await page.getByRole('button', { name: '复制代码', exact: true }).first().filter({ hasText: '已复制' }).waitFor()
    await noOverflow('AI guide')
  })

  for (const width of [390, 320]) {
    await check(`mobile-${width}-all-sections-and-drawer`, async () => {
      await fresh(width, 844)
      await screenshot(`mobile-${width}.png`)
      const measurements = [await noOverflow(`${width} overview`)]
      const toggle = page.getByRole('button', { name: '展开导航', exact: true })
      await toggle.click()
      await page.waitForFunction(() => document.activeElement?.getAttribute('aria-current') === 'page')
      await page.keyboard.press('Escape')
      assert.equal(await toggle.getAttribute('aria-expanded'), 'false')
      for (const name of ['基础组件', '页面组合', '动效', '玻璃材质', 'AI 接入']) {
        await navigate(name)
        measurements.push(await noOverflow(`${width} ${name}`))
      }
      await navigate('页面组合')
      for (const name of ['设置中心', '资源列表', '工作空间']) {
        await page.getByRole('tab', { name, exact: true }).click()
        measurements.push(await noOverflow(`${width} 页面组合/${name}`))
      }
      await page.getByRole('tab', { name: '资源列表', exact: true }).click()
      await page.locator('.eu-data-row').first().click()
      const dialog = page.getByRole('dialog', { name: '工作空间设置', exact: true })
      await dialog.waitFor()
      const drawer = await assertDrawerAtRight(dialog)
      await noOverflow(`${width} drawer`)
      await page.getByRole('button', { name: '关闭详情', exact: true }).click()
      await dialog.waitFor({ state: 'detached' })
      return { viewports: measurements.map(value => ({ viewport: value.viewport, document: value.document })), drawer }
    })
  }

  await check('standalone-file-navigation', async () => {
    await fresh(1440, 1100, pathToFileURL(offlinePath).href)
    for (const name of ['基础组件', '页面组合', '动效', '玻璃材质', 'AI 接入', '总览']) {
      await navigate(name)
      assert.match(await page.title(), new RegExp(name))
    }
    await page.getByRole('button', { name: '深色模式', exact: true }).click()
    assert.equal(await page.locator('.eu-preview-root').getAttribute('data-eu-mode'), 'dark')
    return { protocol: 'file:', sections: 6 }
  })

  await check('no-browser-runtime-errors', async () => {
    assert.deepEqual(report.pageErrors, [], 'Page exceptions must be resolved')
    assert.deepEqual(report.consoleErrors, [], 'Console errors must be resolved')
    assert.deepEqual(report.failedRequests, [], 'Production and file previews must not have failed requests')
  })
} catch (error) {
  report.checks.push({ name: suite, passed: false, error: error.stack ?? String(error) })
  console.error(error)
} finally {
  if (browser) await browser.close()
  await new Promise(accept => server.close(accept))
  report.finishedAt = new Date().toISOString()
  report.summary = { total: report.checks.length, passed: report.checks.filter(check => check.passed).length, failed: report.checks.filter(check => !check.passed).length }
  writeFileSync(join(artifactRoot, 'browser-check.json'), JSON.stringify(report, null, 2) + '\n')
  console.log(JSON.stringify(report.summary))
  if (report.summary.failed) process.exitCode = 1
}
