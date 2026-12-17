import { gallerySize } from './gallery-inventory.mjs'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { chromium, expect } from '@playwright/test'

const base = process.argv[2] || 'http://127.0.0.1:4184/'
const browserName = process.argv[3] || 'chrome'
assert(['chrome','edge'].includes(browserName))
const offline = pathToFileURL(resolve('out/Ethen-UI-Preview.html')).href
const pkg = JSON.parse(readFileSync('package.json', 'utf8'))
const archiveName = `${pkg.name.replace(/^@/, '').replace('/', '-')}-${pkg.version}.tgz`
const dir = resolve(process.argv[4] || 'artifacts/design-audit/after')
mkdirSync(dir, { recursive: true })
const browser = await chromium.launch({ executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH || undefined })
const report = { browserName, browser: browser.version(), runs: [], errors: [] }

async function swipe(session, start, end) {
  const point = (x, y) => [{ x, y, id: 1, radiusX: 4, radiusY: 4, force: .6 }]
  await session.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: point(...start) })
  for (let i = 1; i <= 8; i++) {
    const x = start[0] + (end[0] - start[0]) * i / 8
    const y = start[1] + (end[1] - start[1]) * i / 8
    await session.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: point(x, y) })
  }
  await session.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
}

async function dragSlider(page, session, glass) {
  const card = page.locator('[data-component="' + (glass ? 'glass-slider' : 'slider') + '"]')
  const rail = card.locator(glass ? '.dk-slider-control' : '.slider__track').first()
  const input = card.getByRole('slider').first()
  const value = Number(await input.inputValue())
  await rail.evaluate(el => el.scrollIntoView({ block: 'center', behavior: 'instant' }))
  const rect = await rail.boundingBox()
  const thumb = await card.locator(glass ? '.dk-slider-thumb' : '.slider__thumb').first().boundingBox()
  await swipe(session, [thumb.x + thumb.width / 2, thumb.y + thumb.height / 2], [rect.x + rect.width * .24, rect.y + rect.height / 2])
  await expect.poll(async () => Number(await input.inputValue())).toBeLessThan(value)
}

async function closeAfterScroll(page, session, viewport) {
  const originalSize = page.viewportSize()
  await page.setViewportSize(viewport)
  const opener = page.getByRole('button', { name: '版面设置', exact: true })
  const sheet = page.getByRole('dialog', { name: '版面设置' })
  const close = sheet.getByRole('button', { name: '关闭版面设置' })
  await opener.evaluate(button => button.scrollIntoView({ block: 'center', behavior: 'instant' }))
  const scrollY = await page.evaluate(() => window.scrollY)
  await opener.tap()
  // Take the two touch coordinates after the real close button is hittable.
  await close.tap({ trial: true })
  const body = await sheet.locator('.drawer__body, .dk-dialog-body').boundingBox()
  const button = await close.boundingBox()
  const trace = await close.evaluateHandle(node => {
    const result = { touchHit: false, scrolled: 0, click: null }
    const body = node.closest('[role="dialog"]').querySelector('.drawer__body, .dk-dialog-body')
    node.addEventListener('pointerdown', event => {
      result.touchHit = event.isTrusted && event.pointerType === 'touch'
      result.scrolled = body.scrollTop
    }, { once: true })
    node.addEventListener('click', event => { result.click = event.isTrusted ? 'native' : 'compatibility' }, { capture: true, once: true })
    return result
  })
  try {
    const x = body.x + body.width * .6
    await swipe(session, [x, body.y + body.height * .85], [x, body.y + body.height * .2])
    // Tap during momentum. Chrome can suppress its click and React Aria then
    // activates the same button via its touch fallback.
    await page.touchscreen.tap(button.x + button.width / 2, button.y + button.height / 2)
    await expect(sheet).toHaveCount(0)
    const result = await trace.jsonValue()
    assert(result.touchHit && result.scrolled > 0 && result.click, JSON.stringify(result))
    await expect(opener, 'Focus after ' + result.click + ' drawer close').toBeFocused()
    assert(Math.abs(await page.evaluate(() => window.scrollY) - scrollY) <= 1, 'Closing the drawer moved the page')
    await page.keyboard.press('Enter')
    await expect(sheet).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(sheet).toHaveCount(0)
    await expect(opener).toBeFocused()
    return { ...viewport, ...result }
  } finally {
    await trace.dispose()
    await page.setViewportSize(originalSize)
  }
}

async function navigate(entry, url, library) {
  const glass = library === 'glass'
  const context = await browser.newContext({ viewport: { width: 390, height: 720 }, colorScheme: 'dark', hasTouch: true, isMobile: true, acceptDownloads: true, offline: entry === 'offline' })
  try {
    const p = await context.newPage()
    p.setDefaultTimeout(6000)
    const session = await context.newCDPSession(p)
    const external = []
    p.on('pageerror', error => report.errors.push(error.message))
    p.on('request', req => { if (/^https?:/.test(req.url()) && new URL(req.url()).hostname !== '127.0.0.1') external.push(req.url()) })
    const system = new URL(url)
    system.searchParams.set('mode', 'system')
    await p.goto(system.href)
    if (glass) await p.getByRole('navigation',{name:'组件库风格'}).getByText('液态玻璃',{exact:true}).tap()
    const shell = p.locator('.eu-suite-root')
    await expect(shell).toHaveAttribute('data-library', library)
    const shortDrawer = await closeAfterScroll(p, session,
      entry === 'http' ? { width: 640, height: 320 } : { width: 320, height: 340 })
    const restored = await p.evaluate(() => ({
      viewport: document.documentElement.clientWidth,
      content: document.documentElement.scrollWidth,
      scale: visualViewport.scale,
    }))
    assert(restored.content <= restored.viewport + 1 && Math.abs(restored.scale - 1) < .01,
      'Rotating back to portrait enlarged the document: ' + JSON.stringify(restored))
    await expect(p.getByRole('button', { name:'跟随系统主题' })).toHaveCount(0)
    await expect(shell).toHaveAttribute('data-eu-mode', 'dark')
    await p.getByText('减少动态效果', { exact:true }).tap()
    await expect(shell).toHaveAttribute('data-reduce-motion','true')
    if (glass) await p.getByRole('button', { name:'海蓝背景' }).tap()
    const reading = p.getByRole('textbox',{name:'文档标题'})
    await reading.fill('触控校样')
    await p.getByRole('button',{name:'阅读预览',exact:true}).tap()
    await expect(p.getByRole('dialog').getByText('触控校样')).toBeVisible()
    await p.keyboard.press('Escape')
    await expect(p.getByRole('button',{name:'阅读预览',exact:true})).toBeFocused()
    await p.getByRole('link',{name:'交互样板'}).tap()
    const sample = p.locator('.eu-proof-root')
    await expect(sample).toHaveAttribute('data-eu-mode','dark')
    await expect(sample).toHaveAttribute('data-reduce-motion','true')
    await p.getByRole('textbox',{name:'封面标题'}).fill('太平洋沿岸')
    const show = p.getByRole('button',{name:'预览封面'})
    await show.tap()
    await expect(p.getByRole('dialog').getByText('太平洋沿岸')).toBeVisible()
    await p.getByRole('button',{name:'关闭封面预览'}).tap()
    await expect(show).toBeFocused()
    await p.getByRole('link',{name:'组件目录',exact:true}).tap()
    await expect(shell).toHaveAttribute('data-library',library)
    await expect(shell).toHaveAttribute('data-reduce-motion','true')
    await expect(shell).toHaveAttribute('data-eu-mode','dark')
    await expect(p.getByRole('button',{name:'跟随系统主题'})).toHaveCount(0)
    if (glass) await expect(shell).toHaveAttribute('data-scene','blue')
    await p.emulateMedia({ colorScheme:'light' })
    await expect(shell).toHaveAttribute('data-eu-mode','light')
    const guide = p.getByRole('button',{name:'接入项目',exact:true})
    await guide.tap()
    const dialog = p.getByRole('dialog')
    const link = dialog.getByRole('link',{name:/下载组件库/})
    await expect(link).toHaveAttribute('href', './downloads/' + archiveName)
    await expect(link.locator('small')).toHaveText('v' + pkg.version + ' · 含源码与规范')
    await expect(dialog.locator('.eu-suite-install code')).toHaveText('npm install ./vendor/' + archiveName)
    const [download] = await Promise.all([p.waitForEvent('download'), link.tap()])
    assert.equal(download.suggestedFilename(), archiveName)
    const sha = path => createHash('sha256').update(readFileSync(path)).digest('hex')
    const downloadSha256 = sha(await download.path())
    assert.equal(downloadSha256,sha(join('out/downloads',archiveName)))
    const documentDownloads = []
    for (const [name, filename] of [['使用文档', 'README.md'], ['AI 接入规范', 'AI_INTEGRATION.md']]) {
      const documentation = dialog.getByRole('link', { name, exact:true })
      const [file] = await Promise.all([p.waitForEvent('download'), documentation.tap()])
      assert.equal(file.suggestedFilename(), filename)
      assert.equal(sha(await file.path()), sha(join('out/downloads',filename)))
      documentDownloads.push(filename)
    }
    await p.keyboard.press('Escape'); await expect(guide).toBeFocused()
    const search = p.getByLabel('搜索组件', { exact: true })
    await search.fill('不存在的展品')
    await expect(p.locator('[data-component]')).toHaveCount(0)
    await p.getByRole('button',{name:'清空搜索',exact:true}).tap()
    await expect(search).toBeFocused()
    await expect(p.locator('[data-component]')).toHaveCount(gallerySize(glass ? 'glass' : 'default'))
    await dragSlider(p,session,glass)
    if (glass) {
      const control = p.locator('[data-component="glass-switch"]').getByRole('switch',{name:'自动同步',exact:true})
      const before = await control.isChecked()
      await p.locator('[data-component="glass-switch"] label[for]').filter({hasText:'自动同步'}).tap()
      assert.notEqual(await control.isChecked(),before)
    } else {
      const handle = p.locator('[data-component="resizable"]').getByRole('separator')
      await handle.evaluate(n => n.scrollIntoView({block:'center',behavior:'instant'}))
      const rect = await handle.boundingBox()
      const start = [rect.x + rect.width / 2,rect.y + rect.height / 2]
      await swipe(session,start,[start[0]+32,start[1]])
      await expect.poll(async () => (await handle.boundingBox()).x).toBeGreaterThan(rect.x + 12)
    }
    await p.evaluate(() => window.scrollTo({top:0,behavior:'instant'}))
    await swipe(session,[165,635],[165,260])
    await expect.poll(() => p.evaluate(() => scrollY)).toBeGreaterThan(15)
    assert.deepEqual(external,[])
    report.runs.push({ entry, library, passed:true, shortDrawer, touchSlider:true, download:archiveName, downloadSha256, documentDownloads, externalRequests:external.length })
  } finally { await context.close() }
}

try {
  for (const [entry,url] of [['http',base],['offline',offline]]) for (const library of ['default','glass']) {
    await navigate(entry,url,library)
    console.log(entry,library,'passed')
  }
  assert.deepEqual(report.errors,[])
} finally {
  await browser.close()
  writeFileSync(join(dir,'journey-' + browserName + '.json'),JSON.stringify(report,null,2) + '\n')
}
