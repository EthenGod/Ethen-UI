import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { basename, join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { chromium, expect } from '@playwright/test'

const base = process.argv[2] || 'http://127.0.0.1:4184/'
const browserName = process.argv[3] || 'chrome'
assert(['chrome','edge'].includes(browserName))
const offline = pathToFileURL(resolve('out/Ethen-UI-Preview.html')).href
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
    await p.goto(url)
    if (glass) await p.getByRole('navigation',{name:'组件库风格'}).getByText('液态玻璃',{exact:true}).tap()
    const shell = p.locator('.eu-suite-root')
    await expect(shell).toHaveAttribute('data-library', library)
    await p.getByRole('button', { name:'跟随系统主题' }).tap()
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
    await expect(p.getByRole('button',{name:'跟随系统主题'})).toHaveAttribute('aria-pressed','true')
    if (glass) await expect(shell).toHaveAttribute('data-scene','blue')
    await p.emulateMedia({ colorScheme:'light' })
    await expect(shell).toHaveAttribute('data-eu-mode','light')
    const guide = p.getByRole('button',{name:'接入项目',exact:true})
    await guide.tap()
    const link = p.getByRole('dialog').getByRole('link',{name:/下载组件库/})
    const [download] = await Promise.all([p.waitForEvent('download'), link.tap()])
    const sha = path => createHash('sha256').update(readFileSync(path)).digest('hex')
    assert.equal(sha(await download.path()),sha(join('out/downloads',basename(download.suggestedFilename()))))
    await p.keyboard.press('Escape'); await expect(guide).toBeFocused()
    const search = p.getByRole('searchbox',{name:'搜索组件'})
    await search.fill('不存在的展品')
    await expect(p.locator('[data-component]')).toHaveCount(0)
    await p.getByRole('button',{name:'清空搜索',exact:true}).tap()
    await expect(search).toBeFocused()
    await expect(p.locator('[data-component]')).toHaveCount(glass ? 10 : 12)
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
    report.runs.push({ entry, library, passed:true, touchSlider:true, download:download.suggestedFilename(), externalRequests:external.length })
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
