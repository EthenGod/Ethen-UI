import assert from 'node:assert/strict'
import { existsSync, mkdirSync, realpathSync, writeFileSync } from 'node:fs'
import { join, resolve, sep } from 'node:path'
import { chromium, expect } from '@playwright/test'
import { settledFrame } from './design-screenshot.mjs'

const [base = 'http://127.0.0.1:4184/', output = 'artifacts/scrollbars', baseline] = process.argv.slice(2)
const installedChrome = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe'
const executablePath = process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH || (existsSync(installedChrome) ? installedChrome : undefined)
const browser = await chromium.launch({ executablePath, ignoreDefaultArgs: ['--hide-scrollbars'] })
mkdirSync(output, { recursive: true })
const results = { passed: false, browser: browser.version(), documents: [], drawers: [], menus: [], fallbacks: [], errors: [] }
const options = { viewport: { width: 320, height: 700 }, deviceScaleFactor: 1 }
let page
async function freshPage(viewport = options.viewport) {
  if (page) await page.close()
  page = await browser.newPage({ ...options, viewport })
  page.on('pageerror', error => results.errors.push(error.message))
}
const screen = (name, p = page) => p.screenshot({ path: join(output, name + '.png'), caret: 'hide' })

async function enter(url, library, route, mode, p = page) {
  // A built directory is an offline alternative to a running gallery for repeatable pixel checks.
  if (existsSync(url)) {
    const directory = realpathSync(url)
    const origin = 'https://gallery.test/'
    await p.route(origin + '**', async request => {
      const name = decodeURIComponent(new URL(request.request().url()).pathname).slice(1) || 'index.html'
      const file = resolve(directory, name)
      if (!file.startsWith(directory + sep) || !existsSync(file)) return request.fulfill({ status: 404, body: '' })
      return request.fulfill({ path: file })
    })
    url = origin
  }
  await p.goto(url + (route === 'sample' ? '?sample&mode=' : '?mode=') + mode + '#' + library)
  await expect(p.locator('.eu-suite-root,.eu-proof-root')).toHaveAttribute('data-library', library)
  await p.locator(route === 'sample' ? '.eu-proof-page' : '[data-component]').first().waitFor()
  await settledFrame(p)
}

// Hiding only the rail keeps the document width, scene and scroll position identical.
const bareGlassGutter = () => page.screenshot({
  caret: 'hide', style: '.eu-document-scrollbar { visibility: hidden !important; }',
})

// The opaque native/default track has a flat edge. On glass the wallpaper varies
// even across a single row, so compare the painted gutter to its own backdrop.
async function documentRail(png, backdrop) {
  return page.evaluate(async ({ data, backdrop }) => {
    const rail = document.querySelector('.eu-document-scrollbar')
    const enhanced = document.documentElement.hasAttribute('data-eu-document-rail')
    const overflow = document.scrollingElement.scrollHeight > innerHeight
    const width = enhanced ? (overflow ? Math.round(rail.getBoundingClientRect().width) : 0) : innerWidth - document.body.clientWidth
    if (!width) return { width: 0, overflow, runs: [] }
    async function readGutter(base64) {
      const bitmap = await createImageBitmap(await (await fetch('data:image/png;base64,' + base64)).blob())
      const canvas = document.createElement('canvas')
      canvas.width = width
      canvas.height = bitmap.height
      const ctx = canvas.getContext('2d')
      ctx.drawImage(bitmap, width - bitmap.width, 0)
      bitmap.close()
      return ctx.getImageData(0, 0, width, canvas.height).data
    }
    const pixels = await readGutter(data)
    const bare = backdrop ? await readGutter(backdrop) : undefined
    const box = rail?.getBoundingClientRect()
    const top = box ? Math.max(0, Math.ceil(box.top)) : 0
    const bottom = box ? Math.min(innerHeight, Math.floor(box.bottom)) : innerHeight
    const visible = !rail || Number(getComputedStyle(rail).opacity) > 0
    const thumbBox = rail?.querySelector('.eu-scroll-thumb')?.getBoundingClientRect()
    let uncoveredPixels = 0
    let changedPixels = 0
    const runs = []
    let start
    for (let y = top; y <= bottom; y++) {
      const offset = y * width * 4
      const middle = offset + Math.floor(width / 2) * 4
      const edge = offset + (width - 1) * 4
      if (bare && y < bottom && (!thumbBox || y < Math.floor(thumbBox.top) || y >= Math.ceil(thumbBox.bottom))) {
        for (let x = 0; x < width; x++) {
          const pixel = offset + x * 4
          uncoveredPixels++
          if ([0, 1, 2].some(i => pixels[pixel+i] !== bare[pixel+i])) changedPixels++
        }
      }
      const background = bare ?? pixels
      const reference = bare ? middle : edge
      const ink = visible && y < bottom && [0, 1, 2].some(i => Math.abs(pixels[middle+i]-background[reference+i]) > 8)
      if (ink && start === undefined) start = y
      if (!ink && start !== undefined) { runs.push([start, y-1]); start = undefined }
    }
    const middle = runs.length ? Math.floor((runs[0][0] + runs[0][1]) / 2) : 0
    const inkStart = (middle * width + Math.floor(width / 2)) * 4
    const thumb = Array.from(pixels.slice(inkStart, inkStart + 3))
    const paintedWidth = Array.from({ length: width }, (_, x) => {
      const offset = (middle * width + x) * 4
      return bare ? [0, 1, 2].some(i => Math.abs(pixels[offset + i] - bare[offset + i]) > 8) :
        [0, 1, 2].some(i => Math.abs(pixels[offset+i] - pixels[(middle*width+width-1)*4+i]) > 8)
    }).filter(Boolean).length
    const trackStart = bare ? inkStart : (middle * width + width - 1) * 4
    const track = Array.from((bare ?? pixels).slice(trackStart, trackStart + 3))
    const neighbors = Array.from({length:width}, (_, x) => {
      const at=(middle*width+x)*4
      return [Array.from(pixels.slice(at,at+3)),Array.from((bare??pixels).slice(bare?at:trackStart,(bare?at:trackStart)+3))]
    })
    return { width, top, bottom, visible, neighbors, overflow: document.scrollingElement.scrollHeight > innerHeight, runs, thumb, track, paintedWidth, uncoveredPixels, changedPixels }
  }, { data: png.toString('base64'), backdrop: backdrop?.toString('base64') })
}

function contrast(a, b) {
  const luminance = rgb => rgb.reduce((sum, byte, index) => {
    const value = byte / 255
    return sum + [.2126,.7152,.0722][index] * (value <= .04045 ? value / 12.92 : ((value + .055) / 1.055) ** 2.4)
  }, 0)
  const values = [luminance(a), luminance(b)].sort((a, b) => a - b)
  return (values[1]+.05)/(values[0]+.05)
}

// A two-pixel continuous inside edge can supply contrast while the center
// remains translucent. Isolated antialiasing pixels do not count.
function edgeContrast(data) {
  const scores=data.neighbors.map(([ink, backdrop])=>contrast(ink,backdrop))
  return Math.max(...scores.slice(1).map((v,i)=>Math.min(v,scores[i])))
}

async function outer(url, phase, library, route, mode, scene, viewport = options.viewport) {
  await freshPage(viewport)
  await enter(url, library, route, mode)
  if (scene) {
    const choice = page.getByRole('button', { name: scene + '背景' })
    await choice.click()
    await expect(choice).toHaveAttribute('aria-pressed','true')
    await settledFrame(page)
    await page.evaluate(() => scrollTo({ top: 0, behavior: 'instant' }))
  }
  await page.mouse.move(30, 40)
  const name = viewport.width === 1027 ? [phase, library, 'desktop'].join('-')
    : [phase, library, mode, route, scene].filter(Boolean).join('-')
  if (phase === 'after' && await page.evaluate(() => document.scrollingElement.scrollHeight > innerHeight)) {
    await expect(page.locator('.eu-document-scrollbar')).toHaveCSS('opacity','1')
    await expect.poll(() => page.locator('.eu-document-scrollbar .eu-scroll-thumb').evaluate(e => Number(getComputedStyle(e,'::after').opacity))).toBe(0)
  }
  const bare = phase === 'after' && library === 'glass' ? await bareGlassGutter() : undefined
  const data = await documentRail(await screen(name), bare)
  const header = await page.locator('.eu-suite-header,.eu-proof-header').evaluate(el => el.getBoundingClientRect().bottom)
  const record = { phase, library, route, mode, scene, viewport, header, ...data }
  results.documents.push(record)
  if (phase === 'before') return
  const rail = library === 'glass' ? 10 : 12
  const inset = library === 'glass' ? 6 : 8
  assert.equal(data.width, data.overflow ? rail : 0, name + ' themed gutter only where needed')
  if (bare && data.overflow) {
    assert(data.uncoveredPixels > 0, name + ' sampled the track away from the thumb')
    assert.equal(data.changedPixels, 0, name + ' wallpaper is unchanged across the entire uncovered track')
  }
  if (!data.overflow) { assert.equal(data.runs.length, 0, name + ' empty document'); return }
  assert.equal(data.runs.length, 1, name + ' one persistent thumb without end buttons')
  record.contrast = edgeContrast(data)
  assert(record.contrast >= 3, name + ' stationary thumb contrast: ' + record.contrast.toFixed(2))
  assert.equal(data.paintedWidth, 6, name + ' original centered 6px thumb')
  const [start, end] = data.runs[0]
  assert(start >= Math.max(0, header) + inset - 1 && end < viewport.height - inset && end > start + 10,
    name + ' painted thumb starts below the visible title')
  const x = viewport.width - rail / 2, y = Math.round((start + end) / 2)
  await page.mouse.move(x, y)
  await expect.poll(() => page.locator('.eu-document-scrollbar .eu-scroll-thumb').evaluate(e => Number(getComputedStyle(e,'::after').opacity))).toBe(1)
  const hover = await documentRail(await page.screenshot({ caret: 'hide' }), bare)
  record.hoverInk = hover.thumb
  record.activeContrast = edgeContrast(hover)
  assert(record.activeContrast >= 3, name + ' active thumb contrast: ' + record.activeContrast.toFixed(2))
  assert.notDeepEqual(hover.thumb, data.thumb, name + ' pointer highlights the thumb')
  if (scene) return
  await page.mouse.move(x, y)
  await page.mouse.down()
  await page.mouse.move(x, y + 80, { steps: 8 }); await page.mouse.up()
  await expect.poll(() => page.evaluate(() => scrollY)).toBeGreaterThan(40)
  await page.keyboard.press('Control+Home')
  await expect.poll(() => page.evaluate(() => scrollY)).toBe(0)
}

const dimensions = viewport => viewport.evaluate(el => ({
  x: el.scrollLeft, y: el.scrollTop, w: el.clientWidth, h: el.clientHeight,
  width: el.scrollWidth, height: el.scrollHeight, tab: el.tabIndex, native: getComputedStyle(el).scrollbarWidth,
}))
const opacity = rail => rail.evaluate(el => Number(getComputedStyle(el).opacity))
const axis = (frame, orientation) => frame.locator(':scope > .eu-scrollbar[data-orientation="' + orientation + '"]')

async function revealHorizontal(rail) {
  const box = await rail.boundingBox()
  // Movement holds the rail active. Keep the pointer at its original hit area.
  let pointerStep = 0
  await expect.poll(async () => {
    await page.mouse.move(box.x + 3 + pointerStep++ % 2, box.y + box.height / 2)
    return opacity(rail)
  }, { intervals: [30, 50, 80] }).toBe(1)
  const active = await rail.boundingBox()
  assert(Math.abs(active.y - box.y) < .1, 'horizontal rail stays under the pointer')
  return box
}

async function nested(library, mode) {
  await freshPage()
  if (baseline) {
    // Isolate the historical drawer from the candidate's navigation and focus history.
    const old = await browser.newPage(options)
    try {
      await enter(baseline, library, 'sample', mode, old)
      await old.getByRole('button', { name: '查看实现' }).click()
      const dialog = old.getByRole('dialog')
      await expect(dialog).toBeVisible()
      await expect.poll(() => dialog.evaluate(el => {
        const r = el.getBoundingClientRect()
        return r.left >= -1 && r.right <= innerWidth + 1 && r.top < innerHeight && r.bottom > 0 &&
          !document.getAnimations().some(a => a.playState === 'running' && a.effect?.getComputedTiming().endTime <= 1200)
      })).toBe(true)
      await screen('before-' + library + '-' + mode + '-drawer-open', old)
    } finally { await old.close() }
  }
  await enter(base, library, 'sample', mode)
  const trigger = page.getByRole('button', { name: '查看实现' })
  await trigger.click()
  await expect(page.getByRole('dialog')).toBeVisible()
  await settledFrame(page)
  const bodyFrame = page.locator('.eu-scroll-body'), codeFrame = page.locator('.eu-scroll-code')
  const body = bodyFrame.locator(':scope > .eu-scroll-viewport'), pre = codeFrame.locator('pre')
  const vertical = axis(bodyFrame, 'vertical'), hRail = axis(codeFrame, 'horizontal')
  const bodySize = await dimensions(body), codeSize = await dimensions(pre)
  assert(bodySize.height > bodySize.h && codeSize.width > codeSize.w && codeSize.height > codeSize.h)
  assert.equal(bodySize.width, bodySize.w, 'source overflow belongs to code')
  assert.equal(bodySize.native, 'none', 'no duplicate system body rail')
  assert.equal(codeSize.native, 'none', 'no duplicate system code rail')
  assert.equal(codeSize.tab, 0, 'overflowing code joins tab order')
  await expect.poll(() => opacity(vertical)).toBe(0)
  const inset = library === 'glass' ? 6 : 8
  await screen('after-' + library + '-' + mode + '-drawer-open')
  const geometry = await vertical.evaluate(el => {
    const r = el.getBoundingClientRect(), frame = el.parentElement.getBoundingClientRect()
    return { width: r.width, start: r.top - frame.top, end: frame.bottom - r.bottom }
  })
  assert.equal(geometry.width, library === 'glass' ? 10 : 12)
  assert(Math.abs(geometry.start-inset) < 1 && Math.abs(geometry.end-inset) < 1, 'rail clears rounded ends')
  const win = await page.evaluate(() => scrollY)
  const parentPixel = await body.boundingBox()
  const column = await body.evaluateHandle(element => {
    const child = element.querySelector(':scope > .eu-scroll-content')
    const widths = [child.clientWidth]
    const observer = new ResizeObserver(() => widths.push(child.clientWidth))
    observer.observe(child)
    return () => {
      observer.disconnect()
      return widths.concat(child.clientWidth)
    }
  })
  await page.mouse.move(parentPixel.x + 14, parentPixel.y + 25)
  await page.mouse.wheel(0, 90)
  await expect.poll(() => body.evaluate(el => el.scrollTop)).toBeGreaterThan(0)
  // Keyboard focus holds the rail visible while the native viewport receives paging keys.
  await page.keyboard.press('Tab')
  await body.focus()
  await expect.poll(() => opacity(vertical)).toBe(1)
  const widths = await column.evaluate(end => end())
  await column.dispose()
  assert.equal(new Set(widths).size, 1, 'Drawer rail changed the width of its main content')
  assert(await vertical.evaluate(rail => {
    const box = rail.getBoundingClientRect()
    return rail.contains(document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2))
  }), 'Drawer rail is reachable alongside the content')
  const focus = await body.evaluate(el => {
    const cs = getComputedStyle(el)
    const swatch = document.createElement('span')
    swatch.style.color = 'var(--eu-scroll-focus)'
    el.append(swatch)
    const theme = getComputedStyle(swatch).color
    swatch.remove()
    return { color: cs.outlineColor, width: cs.outlineWidth, radius: cs.borderStartStartRadius, theme }
  })
  assert(focus.width === '2px' && parseFloat(focus.radius) > 0 && focus.color === focus.theme, 'focused scroll region follows its theme')
  await page.keyboard.press('End')
  await expect.poll(async () => { const d = await dimensions(body); return Math.abs(d.height - d.h - d.y) }).toBeLessThanOrEqual(1)
  const parentScrolled = await body.evaluate(el => el.scrollTop)
  const railBox = await revealHorizontal(hRail)
  const thumb = hRail.locator('.eu-scroll-thumb')
  const grip = await thumb.boundingBox()
  await page.mouse.move(grip.x+grip.width/2, grip.y+grip.height/2); await page.mouse.down()
  await page.mouse.move(grip.x+grip.width/2+40, grip.y+grip.height/2, { steps: 8 })
  await expect.poll(() => pre.evaluate(el => el.scrollLeft)).toBeGreaterThan(10)
  const drag = await dimensions(pre)
  assert.equal(await page.getByRole('dialog').count(), 1, 'scroll drag stays inside drawer')
  await screen('after-' + library + '-' + mode + '-drawer-drag')
  await page.mouse.up()
  const previous = await pre.evaluate(el => el.scrollLeft)
  await page.mouse.click(railBox.x + railBox.width-3, railBox.y + railBox.height/2)
  await expect.poll(() => pre.evaluate(el => el.scrollLeft)).toBeGreaterThan(previous)
  await pre.focus()
  await page.keyboard.press('PageDown')
  await expect.poll(() => pre.evaluate(el => el.scrollTop)).toBeGreaterThan(15)
  assert(Math.abs(await body.evaluate(el => el.scrollTop) - parentScrolled) < 18, 'child scroll stays nested')
  assert.equal(await page.evaluate(() => scrollY), win)
  await pre.evaluate(el => el.scrollTo(0, 0))
  await page.mouse.click(parentPixel.x + 10, parentPixel.y + 25)
  await page.mouse.move(5, 5)
  await expect.poll(() => opacity(hRail)).toBe(0)
  await screen('after-' + library + '-' + mode + '-drawer-idle')
  // Exercise the same code component at its intrinsic, single-line height.
  await pre.locator('code').evaluate(el => { el.textContent = 'const total = ' + 'item.value + '.repeat(32) + '0' })
  await pre.scrollIntoViewIfNeeded()
  await expect.poll(async () => {
    const d = await dimensions(pre)
    return d.height === d.h && d.width > d.w
  }).toBe(true)
  await revealHorizontal(hRail)
  await page.keyboard.press('Escape')
  await expect(trigger).toBeFocused()
  await expect(page.getByRole('dialog')).toHaveCount(0)
  assert.equal(await page.evaluate(() => scrollY), win)
  // Repeat from the original opener, preserving the native window scroll owner.
  await trigger.click(); await expect(page.getByRole('dialog')).toBeVisible()
  await page.keyboard.press('Escape'); await expect(trigger).toBeFocused()
  results.drawers.push({ library, mode, bodySize, codeSize, geometry, focus, horizontalDrag: drag.x })
}

async function menus(library) {
  await freshPage({ width: 360, height: library === 'default' ? 220 : 170 })
  await enter(base, library, library === 'default' ? 'gallery' : 'sample', 'light')
  if (library === 'default') {
    const trigger = page.getByRole('button', { name: /强调色/ }).first()
    await trigger.click()
    const pop = page.locator('.eu-select-field__popover'), frame = pop.locator('.eu-scroll-frame')
    const view = frame.locator('.eu-scroll-viewport'), rail = axis(frame, 'vertical')
    await expect(rail).toHaveAttribute('data-has-overflow-y', '')
    const before = await dimensions(view)
    assert.equal(before.tab, -1, 'only list options participate in menu focus')
    await expect.poll(() => opacity(rail)).toBe(0)
    await screen('after-default-menu-idle')
    await view.hover()
    await page.mouse.wheel(0, 120)
    await expect.poll(() => view.evaluate(el => el.scrollTop)).toBe(before.height - before.h)
    await expect(rail).not.toHaveAttribute('data-scroll-travel', '')
    assert.equal(await opacity(rail), 0, 'The short list scrolls without revealing its rail')
    const track = await rail.boundingBox()
    await page.mouse.move(track.x + track.width / 2, track.y + track.height / 2)
    await expect.poll(() => opacity(rail)).toBeGreaterThan(.2)
    await screen('after-default-menu-active')
    await page.keyboard.press('End'); await page.keyboard.press('Enter')
    await expect(trigger).toBeFocused()
    await expect(trigger).toContainText('蔷薇粉')
    results.menus.push({ library, ...before, selection: '蔷薇粉' })
    return
  }
  const select = page.getByLabel('封面画幅', { exact: true })
  await select.click()
  const supports = await select.evaluate(el => el.matches(':open') && CSS.supports('selector(::picker(select))'))
  if (!supports) throw Error('This Chromium check requires a customizable native select')
  const value = () => select.evaluate(el => getComputedStyle(el, '::picker(select)').scrollbarColor)
  const idle = 'rgba(0, 0, 0, 0) rgba(0, 0, 0, 0)'
  await expect.poll(value).toBe(idle)
  const before = await select.evaluate(el => ({
    limit: getComputedStyle(el, '::picker(select)').maxBlockSize,
    first: el.options[0].getBoundingClientRect().toJSON(),
    last: el.options[el.options.length-1].getBoundingClientRect().toJSON(),
  }))
  await screen('after-glass-menu-idle')
  await page.mouse.move(before.first.x + 16, before.first.y + 8)
  await expect.poll(value).not.toBe(idle)
  await expect.poll(value).toBe(idle)
  await page.mouse.wheel(0, 120)
  await expect.poll(() => select.evaluate(el => el.options[0].getBoundingClientRect().top)).toBeLessThan(before.first.top)
  await expect(select.locator('..')).not.toHaveAttribute('data-scroll-active', '')
  assert.equal(await value(), idle, 'The short native list scrolls without revealing its rail')
  await page.keyboard.press('End')
  await expect.poll(value).not.toBe(idle)
  await screen('after-glass-menu-active')
  await page.keyboard.press('Enter')
  await expect(select).toHaveValue('1:1'); await expect(select).toBeFocused()
  results.menus.push({ library, heightLimit: before.limit, contentHeight: before.last.bottom - before.first.top, selection: '1:1' })
}

async function reversalAndFocus(library) {
  await freshPage({ width: 1140, height: 760 })
  await enter(base, library, 'gallery', 'dark')
  const card = page.locator('[data-component]').first()
  const trigger = card.getByRole('button', { name: /最小用法/ })
  await trigger.click()
  await expect(page.locator('.eu-suite-code')).toBeVisible()
  // The real component inspector has no free tab stop for a non-overflowing wrapper.
  for (const view of await page.locator('.eu-scroll-viewport').all()) {
    const size = await dimensions(view)
    if (size.height === size.h && size.width === size.w) assert.equal(size.tab, -1, 'content that fits skips Tab')
  }
  await screen('after-' + library + '-desktop-inspector')
  await page.keyboard.press('Escape')
  await expect(trigger).toBeFocused()
  await page.setViewportSize(options.viewport)
  await enter(base, library, 'sample', 'dark')
  await page.getByRole('button', { name: '查看实现' }).click()
  await settledFrame(page)
  const frame = page.locator('.eu-scroll-code'), view = frame.locator('pre'), rail = axis(frame, 'horizontal')
  await view.scrollIntoViewIfNeeded(); await view.hover(); await page.mouse.wheel(110, 0)
  await expect.poll(() => view.evaluate(e => e.scrollLeft)).toBeGreaterThan(0)
  const pos = await rail.boundingBox()
  await page.mouse.move(pos.x + 6, pos.y + pos.height / 2)
  await expect.poll(() => opacity(rail)).toBe(1)
  const sample = await rail.evaluate(async rail => {
    const code = rail.parentElement.querySelector('code'), thumb = rail.firstElementChild
    const rect = () => {
      const s = getComputedStyle(rail)
      return { has: rail.hasAttribute('data-has-overflow-x'), width: thumb.getBoundingClientRect().width,
        offset: getComputedStyle(thumb).transform, opacity: Number(s.opacity), resuming: rail.hasAttribute('data-resuming') }
    }
    const next = () => new Promise(r => requestAnimationFrame(r))
    const before = rect()
    code.style.display = 'none'
    for (let i=0; i<12 && rail.hasAttribute('data-has-overflow-x'); i++) await next()
    const exit = rect()
    code.style.removeProperty('display')
    for (let i=0; i<12 && !rail.hasAttribute('data-has-overflow-x'); i++) await next()
    const resumed = rect()
    return { before, exit, resumed }
  })
  assert(sample.before.has && !sample.exit.has && sample.resumed.has)
  assert(Math.abs(sample.before.width-sample.exit.width) < 1 && sample.exit.offset === sample.before.offset,
    'when overflow vanishes, keep the last visible thumb until the fade has finished')
  // Changing the animated gutter must not continually re-toggle native overflow.
  const steady = await frame.evaluate(async e => {
    let toggles = 0
    const observer = new MutationObserver(records => { toggles += records.length })
    observer.observe(e, { attributes: true, attributeFilter: ['data-has-overflow-x','data-has-overflow-y'] })
    await new Promise(r => setTimeout(r, 800))
    observer.disconnect()
    return toggles
  })
  assert.equal(steady, 0, 'no idle overflow feedback loop')
  results.fallbacks.push({ library, reversal: sample, idleOverflowTransitions: steady })
  await page.keyboard.press('Escape'); await expect(page.getByRole('button', { name: '查看实现' })).toBeFocused()
}

async function accessibility(library) {
  const p = await browser.newPage({ ...options, forcedColors: 'active', reducedMotion: 'reduce' })
  await enter(base, library, 'sample', 'dark', p)
  const rootStyle = await p.locator('html').evaluate(e => getComputedStyle(e).scrollbarColor)
  assert.equal(rootStyle, 'auto', 'system document rail in forced colors')
  assert.equal(await p.locator('.eu-document-scrollbar').isVisible(), false, 'forced colors use only the system rail')
  await p.getByRole('button', { name: '查看实现' }).click(); await settledFrame(p)
  const view = p.locator('pre'), rail = axis(p.locator('.eu-scroll-code'),'horizontal')
  await p.keyboard.press('Tab'); await view.focus()
  await expect.poll(() => opacity(rail)).toBe(1)
  const style = await rail.evaluate(e => {
    const swatch = document.createElement('span')
    e.append(swatch)
    swatch.style.color = 'CanvasText'
    const systemInk = getComputedStyle(swatch).color
    swatch.style.color = 'Highlight'
    const highlight = getComputedStyle(swatch).color
    swatch.remove()
    const view = e.parentElement.querySelector('.eu-scroll-viewport')
    return {
      duration: getComputedStyle(e).transitionDuration, fill: getComputedStyle(e.firstElementChild,'::before').backgroundColor,
      focus: getComputedStyle(view).outlineColor, systemInk, highlight,
    }
  })
  assert(style.duration.split(',').every(v => parseFloat(v) <= .001) && style.fill === style.systemInk && style.focus === style.highlight)
  await screen('after-' + library + '-forced-reduced', p)
  await p.keyboard.press('Escape'); await expect(p.getByRole('button', { name: '查看实现' })).toBeFocused()
  await p.close()
  const t = await browser.newPage({ ...options, hasTouch: true, isMobile: true })
  await enter(base, library, 'sample', 'dark', t)
  const rootThumb = t.locator('.eu-document-scrollbar > .eu-scroll-thumb')
  const cdp = await t.context().newCDPSession(t)
  // Touch has no hover presence. Scroll the document once to reveal its rail,
  // then grab it before the native scroll gesture's visibility expires.
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: 25, y: 630 }] })
  for (const y of [602, 567, 531, 506]) await cdp.send('Input.dispatchTouchEvent',
    { type: 'touchMove', touchPoints: [{ x: 25, y }] })
  await expect(t.locator('.eu-document-scrollbar')).toHaveAttribute('data-has-overflow-y', '')
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
  const grip = await rootThumb.boundingBox()
  const beforeGrab = await t.evaluate(() => scrollY)
  const start = { x: Math.round(grip.x + grip.width/2), y: Math.round(grip.y + grip.height/2) }
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [start] })
  for (let dy=10; dy<=60; dy+=10) await cdp.send('Input.dispatchTouchEvent',
    { type: 'touchMove', touchPoints: [{ x: start.x-20, y: start.y+dy }] })
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
  await expect.poll(() => t.evaluate(() => scrollY)).toBeGreaterThan(beforeGrab + 20)
  const rootTouchDrag = await t.evaluate(() => scrollY)
  await t.evaluate(() => window.scrollTo({top:0, behavior:'instant'}))
  const trigger = t.getByRole('button', { name: '查看实现' })
  await trigger.tap()
  const body = t.locator('.eu-scroll-body > .eu-scroll-viewport')
  await settledFrame(t)
  const box = await body.boundingBox()
  const point = { x: Math.round(box.x + 20), y: Math.round(box.y + 140) }
  const win = await t.evaluate(() => scrollY)
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [point] })
  for(let dy=8;dy<95;dy+=8) await cdp.send('Input.dispatchTouchEvent',
    { type: 'touchMove', touchPoints: [{ x: point.x, y: point.y - dy }] })
  await cdp.send('Input.dispatchTouchEvent', { type:'touchEnd', touchPoints:[] })
  await expect.poll(() => body.evaluate(el => el.scrollTop)).toBeGreaterThan(20)
  assert.equal(await t.evaluate(() => scrollY), win)
  const dy = await body.evaluate(el => el.scrollTop)
  await screen('after-' + library + '-touch-scroll', t)
  await t.getByRole('dialog').getByRole('button', { name:/关闭/ }).first().tap()
  await expect(trigger).toBeFocused()
  results.fallbacks.push({ library, forced: style, rootTouchDrag, touchScroll: dy })
  await t.close()
}


async function longNativeMenu() {
  // Exercise the same native GlassSelect with a long option set, at a normal window height.
  await freshPage({ width: 560, height: 620 })
  await enter(base, 'glass', 'sample', 'light')
  const select = page.getByLabel('封面画幅', { exact: true })
  await select.evaluate(el => {
    for (let i=2; i<=16; i++) el.add(new Option('自定义画幅 · ' + i + ':1', 'fixture-' + i))
    el.scrollIntoView({ block: 'center', behavior: 'instant' })
  })
  await select.click()
  const row = await select.evaluate(el => el.options[0].getBoundingClientRect().toJSON())
  const color = () => select.evaluate(el => getComputedStyle(el,'::picker(select)').scrollbarColor)
  const idle = 'rgba(0, 0, 0, 0) rgba(0, 0, 0, 0)'
  await page.mouse.move(row.x + 20, row.y + 12)
  await expect.poll(color).toBe(idle)
  const before = await screen('after-glass-long-options-idle')
  // The pointer stays on the same option; only its activity changes. Compare the native rail pixels.
  await page.mouse.move(row.x + 21, row.y + 12)
  await expect.poll(color).not.toBe(idle)
  await page.waitForTimeout(180)
  const after = await screen('after-glass-long-options-active')
  const changed = await page.evaluate(async ({ images, row }) => {
    const left = Math.floor(row.right), top = Math.max(0, Math.floor(row.y))
    const width = Math.min(18, innerWidth - left), height = Math.min(175, innerHeight - top)
    const [idle, active] = await Promise.all(images.map(async data => {
      const bitmap = await createImageBitmap(await (await fetch('data:image/png;base64,' + data)).blob())
      const c = document.createElement('canvas')
      c.width = width; c.height = height
      const ctx = c.getContext('2d')
      ctx.drawImage(bitmap, -left, -top); bitmap.close()
      return ctx.getImageData(0,0,width,height).data
    }))
    let count = 0
    for (let i=0;i<idle.length;i+=4) if ([0,1,2].some(channel => Math.abs(idle[i+channel]-active[i+channel]) > 20)) count++
    return count
  }, { images: [before, after].map(buffer => buffer.toString('base64')), row })
  assert(changed > 15, 'visible native thumb ink in the otherwise identical option panel')
  await page.keyboard.press('Escape'); await expect(select).toBeFocused()
  results.menus.push({ library: 'glass', options: 18, nativeRailPixelsChanged: changed })
}

async function documentMotion(library, route) {
  await freshPage({ width: 420, height: 340 })
  await enter(base, library, route, 'dark')
  await page.mouse.move(100, 160)
  const rail = page.getByRole('scrollbar', { name: '页面滚动' })
  const snapshot = () => page.evaluate(() => {
    const r = document.querySelector('.eu-document-scrollbar'), t = r.firstElementChild
    const bar = r.getBoundingClientRect(), thumb = t.getBoundingClientRect()
    const head = document.querySelector('.eu-suite-header,.eu-proof-header').getBoundingClientRect()
    return { header: head.bottom, top: bar.top, bottom: bar.bottom, thumbTop: thumb.top, thumbBottom: thumb.bottom,
      y: scrollY, extent: document.documentElement.scrollHeight - document.documentElement.clientHeight,
      ink: Number(getComputedStyle(t, '::after').opacity), opacity: Number(getComputedStyle(r).opacity) }
  })
  const before = await snapshot()
  const inset = library === 'glass' ? 6 : 8
  assert(Math.abs(before.top - Math.ceil(Math.max(0, before.header)) - inset) < 1)
  const above = await page.evaluate(() => Boolean(document.elementFromPoint(innerWidth-4, 4)?.closest('.eu-document-scrollbar')))
  assert.equal(above, false, 'no invisible track over the title')
  await page.mouse.wheel(0, 95)
  await expect.poll(() => page.evaluate(() => scrollY)).toBeGreaterThan(20)
  await expect.poll(async () => (await snapshot()).ink).toBe(1)
  const moving = await snapshot()
  await expect.poll(async () => (await snapshot()).ink).toBe(before.ink)
  assert.equal((await snapshot()).opacity, 1, 'root remains visible at rest')
  await rail.focus()
  await page.keyboard.press('Shift+Tab')
  await expect(rail).not.toBeFocused()
  await page.keyboard.press('Tab')
  await expect(rail).toBeFocused()
  await page.keyboard.press('Home')
  await expect.poll(() => page.evaluate(() => scrollY)).toBe(0)
  await page.keyboard.press('PageDown')
  await expect.poll(() => page.evaluate(() => scrollY)).toBeGreaterThan(20)
  const pageDown = (await snapshot()).y
  await page.keyboard.press('End')
  await expect.poll(async () => { const s=await snapshot(); return Math.abs(s.extent-s.y) }).toBeLessThanOrEqual(1)
  await expect.poll(async () => {
    const end = await snapshot()
    return Math.max(Math.abs(end.thumbBottom-end.bottom), Math.abs(end.top-Math.ceil(Math.max(0, end.header))-inset))
  }).toBeLessThan(1)
  const end = await snapshot()
  await page.keyboard.press('Home')
  await expect.poll(() => page.evaluate(() => scrollY)).toBe(0)
  await expect(rail).toBeFocused()
  results.documents.push({ library, route, short: true, before, moving, pageDown, end })
}

async function documentInk(library, mode) {
  await freshPage({ width: 1027, height: 1180 })
  await enter(base, library, 'gallery', mode)
  await page.mouse.move(100, 160)
  const thumb = page.locator('.eu-document-scrollbar > .eu-scroll-thumb')
  const bare = library === 'glass' ? await bareGlassGutter() : undefined
  const rest = await documentRail(await page.screenshot({ caret:'hide' }), bare)
  const activeOpacity = () => thumb.evaluate(el => Number(getComputedStyle(el,'::after').opacity))
  const expected = await thumb.evaluate(el => getComputedStyle(el,'::after').backgroundColor)
  assert.equal(await activeOpacity(), 0)
  const startY = await page.evaluate(() => scrollY)
  await page.mouse.wheel(0, 42)
  await expect.poll(() => page.evaluate(() => scrollY)).toBeGreaterThan(startY)
  await expect.poll(activeOpacity, { intervals: [20] }).toBe(1)
  // Compare the active rail against the uncovered wallpaper at its current
  // offset. Scrolling between the two captures changes the sticky header and
  // thumb geometry, even when the wall itself is fixed.
  const activePng = await screen('after-' + library + '-' + mode + '-scrolling')
  const activeBare = library === 'glass' ? await bareGlassGutter() : undefined
  const active = await documentRail(activePng, activeBare)
  if (library === 'default') {
    assert.deepEqual(active.thumb, expected.match(/\d+/g).map(Number), 'moving thumb physically paints the activity color')
  } else {
    assert(active.thumb.some((value, channel) => Math.abs(value - rest.thumb[channel]) > 6), 'glass activity changes visible thumb ink')
    assert.equal(active.changedPixels, 0, 'the glass track outside the thumb remains transparent')
  }
  assert.notDeepEqual(rest.thumb, active.thumb)
  await expect.poll(activeOpacity, { intervals:[40] }).toBe(0)
  const idle = await documentRail(await page.screenshot({ caret:'hide' }), bare)
  if (library === 'default') assert.deepEqual(idle.thumb, rest.thumb, 'native scrolling settles back to the original ink')
  results.documents.push({ library, mode, activity: { rest: rest.thumb, moving: active.thumb, idle: idle.thumb } })
}

async function documentVisibility(library) {
  // Resize the actual sample until its content fits and back again. Reversing the fade
  // preserves the visible alpha; document scrolling itself is still entirely native.
  await freshPage({ width: 420, height: 420 })
  await enter(base, library, 'sample', 'dark')
  const rail = page.locator('.eu-document-scrollbar')
  const size = await page.locator('.eu-proof-page').evaluate(el => Math.ceil(el.getBoundingClientRect().height))
  const tall = { width: 420, height: size + 260 }
  await page.setViewportSize(tall)
  await expect(rail).not.toHaveAttribute('data-has-overflow-y','')
  await expect.poll(() => opacity(rail)).toBe(0)
  await page.setViewportSize({ width: 420, height: 420 })
  await expect(rail).toHaveAttribute('data-has-overflow-y','')
  await expect.poll(() => opacity(rail)).toBe(1)
  const running = await rail.evaluate(e => {
    const samples = []
    const tick = () => {
      samples.push(Number(getComputedStyle(e).opacity))
      if (performance.now() < window.__scrollFadeStop) requestAnimationFrame(tick)
    }
    window.__scrollFadeStop = performance.now() + 1100
    window.__scrollFadeSamples = samples
    tick()
    return getComputedStyle(e).transitionDuration
  })
  await page.setViewportSize(tall)
  await expect.poll(() => opacity(rail), { intervals: [10,20] }).toBeLessThan(.85)
  await page.setViewportSize({ width: 420, height: 420 })
  await expect.poll(() => opacity(rail)).toBe(1)
  const frames = await page.evaluate(() => window.__scrollFadeSamples)
  assert(frames.some(v=>v>0 && v<1), 'painted intermediate opacity on interruption')
  await page.emulateMedia({ reducedMotion: 'reduce' })
  const reduced = await rail.evaluate(e => getComputedStyle(e).transitionDuration)
  assert(reduced.split(',').every(v => parseFloat(v) <= .001), 'reduced motion skips the root fades')
  await page.setViewportSize(tall)
  await expect.poll(() => opacity(rail)).toBe(0)
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await page.getByText('减少动态效果', { exact: true }).click()
  await expect(page.locator('.eu-proof-root')).toHaveAttribute('data-reduce-motion', 'true')
  const appReduced = await rail.evaluate(e => getComputedStyle(e).transitionDuration)
  assert(appReduced.split(',').every(v => parseFloat(v) <= .001), 'application preference skips root fades')
  results.fallbacks.push({ library, rootOverflow: { running, reduced, appReduced, frames } })
}

async function additional() {
  await longNativeMenu()
  for (const library of ['default','glass']) {
    for (const mode of ['dark','light']) await documentInk(library, mode)
    await documentMotion(library, 'gallery')
    await documentMotion(library, 'sample')
    await documentVisibility(library)
    await menus(library)
    await reversalAndFocus(library)
    await accessibility(library)
  }
}

try {
  for (const library of ['default','glass']) {
    const desktop = { width: 1027, height: 1180 }
    if (baseline) await outer(baseline, 'before', library, 'gallery', 'dark', undefined, desktop)
    await outer(base, 'after', library, 'gallery', 'dark', undefined, desktop)
    for (const mode of ['dark','light']) {
      for (const route of ['gallery','sample']) {
        if (baseline) await outer(baseline, 'before', library, route, mode)
        await outer(base, 'after', library, route, mode)
      }
      if (library === 'glass') for (const scene of ['海蓝','银灰']) await outer(base, 'after', library, 'gallery', mode, scene)
      await nested(library, mode)
    }
  }
  await additional()
  assert.deepEqual(results.errors, [])
  results.passed = true
} finally {
  writeFileSync(join(output, 'scrollbars.json'), JSON.stringify(results, null, 2) + '\n')
  await browser.close()
}
console.log('Document rails, nested drawers, code, menus and fallback inputs verified.')
