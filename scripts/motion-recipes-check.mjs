import assert from 'node:assert/strict'
import { mkdirSync, writeFileSync } from 'node:fs'
import { resolve, join } from 'node:path'
import { chromium, expect } from '@playwright/test'
import { checkSkeletonSweep } from './check-skeleton-sweep.mjs'

const [phase = 'after', base = 'http://127.0.0.1:4184/', output = 'artifacts/motion-audit/recipes'] = process.argv.slice(2)
assert(['before', 'after'].includes(phase))
const final = phase === 'after'
const dir = resolve(output, phase)
mkdirSync(dir, { recursive: true })
const browser = await chromium.launch({ executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH, ignoreDefaultArgs: ['--hide-scrollbars'] })
const cases = [
  [1280, 900, 'light', 'normal'], [320, 700, 'dark', 'normal'], [640, 340, 'light', 'normal'],
  [320, 700, 'light', 'app'], [640, 340, 'dark', 'system'],
]
const results = { phase, base, browser: browser.version(), cases: [], errors: [] }

async function startTrace(page, selector, follow = false) {
  await page.evaluate(({ selector, follow }) => {
    const first = document.querySelector(selector)
    const started = performance.now()
    const rows = []
    let raf
    function sample() {
      const node = follow ? document.querySelector(selector) : first
      if (node?.isConnected) {
        const r = node.getBoundingClientRect(), css = getComputedStyle(node)
        rows.push({ t: Math.round(performance.now() - started), x: r.x, y: r.y, width: r.width,
          opacity: Number(css.opacity), transform: css.transform, same: node === first, open: node.dataset.mobileOpen,
          text: node.querySelector('.eu-detail-body')?.textContent, reduced: node.closest('[data-reduce-motion="true"]') !== null })
      }
      raf = requestAnimationFrame(sample)
    }
    sample()
    window.stopRecipeTrace = () => { cancelAnimationFrame(raf); return rows }
  }, { selector, follow })
}
const stopTrace = page => page.evaluate(() => window.stopRecipeTrace())
const frames = (page, count = 2) => page.evaluate(count => new Promise(done => {
  const next = () => { if (--count <= 0) done(); else requestAnimationFrame(next) }
  requestAnimationFrame(next)
}), count)

// The same shell can be embedded in content with a different direction.
// Complete a round trip across the breakpoint with keyboard focus in it.
async function checkMirroredNavigation(page, reduced) {
  const size = page.viewportSize()
  const shell = page.locator('.eu-app-shell')
  const menu = shell.locator('.eu-app-menu-toggle')
  const sidebar = shell.locator('.eu-app-sidebar')
  const current = sidebar.locator('[aria-current="page"]')
  await shell.evaluate(node => { node.dir = 'rtl' })
  await startTrace(page, '.eu-app-sidebar')
  await menu.press('Space')
  await expect(current).toBeFocused()
  await expect.poll(() => sidebar.evaluate(node =>
    Math.abs(node.getBoundingClientRect().right - document.documentElement.clientWidth))).toBeLessThan(1)
  // In reduced motion the open, focus and close can all occur between
  // paints. Keep the aligned sidebar open through a rendered frame.
  await frames(page)
  await page.keyboard.press('Escape')
  await expect(menu).toBeFocused()
  await expect(sidebar).toBeHidden()
  const trace = await stopTrace(page)
  const shown = trace.filter(row => row.width > 0)
  assert(shown.length && shown.every(row => row.x > 0), 'RTL navigation stays on the right')
  const moving = shown.filter(row => row.x + row.width > size.width + 1)
  assert(reduced ? !moving.length : moving.length > 1, 'RTL motion follows the same preference as LTR')
  await page.setViewportSize({ ...size, width: 1024 })
  await expect(current).toBeFocused()
  await page.setViewportSize(size)
  await expect(menu).toBeFocused()
  await expect(sidebar).toBeHidden()
  await shell.evaluate(node => node.removeAttribute('dir'))
  return trace
}

try {
  for (const [width, height, mode, preference] of cases) {
    const reduced = preference !== 'normal'
    const context = await browser.newContext({ viewport: { width, height }, colorScheme: mode,
      reducedMotion: preference === 'system' ? 'reduce' : 'no-preference', hasTouch: width === 320 })
    const page = await context.newPage()
    page.on('pageerror', error => results.errors.push(error.message))
    const info = { width, height, mode, preference }
    const visit = async id => {
      const entry = new URL('review/', base)
      entry.searchParams.set('case', id)
      entry.searchParams.set('mode', mode)
      if (preference === 'app') entry.searchParams.set('reduced', '1')
      await page.goto(entry.href)
      await expect(page.locator('[data-review-case]')).toHaveAttribute('data-review-case', id)
      await page.evaluate(() => document.fonts.ready)
    }
    try {
      await visit('list')
      const rows = page.locator('.eu-data-row')
      const listState = page.getByLabel('测试列表状态')
      const heightOf = () => page.locator('.eu-data-results').evaluate(n => n.getBoundingClientRect().height)
      if (final) {
        const first = rows.first()
        const drawer = page.getByRole('dialog', { name: '资料详情' })
        for (const value of ['ready', 'refreshing']) {
          await listState.selectOption(value)
          await first.press('Enter')
          // Intentionally do not wait for focus or for the entrance to finish.
          await expect(drawer).toBeVisible()
          await page.keyboard.press('Escape')
          await expect(drawer).toHaveCount(0)
          await expect(page.locator('.eu-detail-backdrop')).toHaveCount(0)
          await expect(first).toBeFocused()
        }
        await listState.selectOption('ready')
      }
      const listedHeight = await heightOf()
      await listState.selectOption('loading')
      const loadingHeight = await heightOf()
      const skeletons = await page.locator('.eu-data-skeleton-row').count()
      await expect(page.locator('.eu-data-results')).toHaveAttribute('aria-busy', 'true')
      assert.equal(await rows.count(), 0)
      assert.equal(await page.locator('.eu-data-skeleton :is(button, input, select, a[href], [tabindex="0"])').count(), 0)
      if (final) await checkSkeletonSweep(page.locator('.eu-data-skeleton-row').first(), reduced)
      await listState.selectOption('error')
      await page.getByRole('button', { name: '重试' }).click()
      await expect(rows).toHaveCount(2)
      info.loading = { listedHeight, loadingHeight, skeletons }
      if (final) { assert.equal(skeletons, 2); assert(Math.abs(listedHeight - loadingHeight) <= 2) }

      const search = page.getByRole('searchbox')
      await startTrace(page, '.eu-data-list li:nth-child(2)')
      await search.fill('Coastal')
      await expect(rows).toHaveCount(1)
      await page.waitForTimeout(215)
      info.filteredRow = await stopTrace(page)
      assert(info.filteredRow.every(row => row.same && row.opacity === 1))
      if (final && !reduced) assert(info.filteredRow.some(row => row.transform !== 'none'), 'retained filtered row moved')
      if (reduced) assert(info.filteredRow.every(row => row.transform === 'none'))
      await search.fill('无此资料')
      await page.getByRole('button', { name: '清除筛选' }).click()
      await expect(rows).toHaveCount(2)
      if (!reduced) {
        // Deliver the two input events on painted frames and measure the
        // retained row immediately on either side of the reversal.
        info.reverse = await page.evaluate(async () => {
          const row = document.querySelectorAll('.eu-data-list li')[1]
          const field = document.querySelector('input[type="search"]')
          const set = value => {
            Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(field, value)
            field.dispatchEvent(new Event('input', { bubbles: true }))
          }
          set('Coastal')
          await new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done)))
          const before = row.getBoundingClientRect().top
          const inFlight = row.getAnimations().some(a => a.playState === 'running')
          set('')
          await Promise.resolve()
          return { inFlight, jump: Math.abs(row.getBoundingClientRect().top - before) }
        })
        if (final) assert(info.reverse.jump < 1, 'filter reversal retained the presented position: ' + JSON.stringify(info.reverse))
      }
      await rows.first().click()
      const detail = page.getByRole('dialog', { name: '资料详情' })
      await detail.waitFor()
      await frames(page)
      await detail.getByRole('button', { name: '关闭详情' }).click({ trial: true })
      await startTrace(page, '.eu-detail-dialog')
      await page.keyboard.press('Escape')
      await expect(detail).toHaveCount(0)
      info.drawerExit = await stopTrace(page)
      if (final) assert(info.drawerExit.every(row => row.text === '小巴哈马浅滩'), 'detail text visible through its last frame')
      await expect(rows.first()).toBeFocused()
      await rows.nth(1).click()
      await expect(detail.locator('.eu-detail-description')).toContainText('CoastalSurvey')
      await detail.getByRole('button', { name: '关闭详情' }).click()
      await expect(detail).toHaveCount(0)

      if (width <= 900) {
        const menu = page.locator('.eu-app-menu-toggle'), sidebar = page.locator('.eu-app-sidebar')
        await startTrace(page, '.eu-app-sidebar')
        await menu.click()
        if (final && !reduced) await page.waitForFunction(() => {
          const x = document.querySelector('.eu-app-sidebar').getBoundingClientRect().x
          return x < -1 && x > -270
        })
        await page.keyboard.press('Escape')
        await expect(menu).toBeFocused()
        await menu.press('Space')
        await expect(sidebar.getByRole('button', { name:'影像资料' })).toBeFocused()
        await page.waitForTimeout(300)
        const aligned = await menu.evaluate(el => {
          const r = el.getBoundingClientRect()
          return { hit: el.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)),
            gap: Math.abs(document.querySelector('.eu-app-sidebar').getBoundingClientRect().top - el.closest('header').getBoundingClientRect().bottom) }
        })
        if (final) { assert(aligned.hit); assert(aligned.gap < 1); await menu.click() }
        else await page.keyboard.press('Escape')
        await expect(sidebar).toBeHidden()
        info.navigation = { ...aligned, frames: await stopTrace(page) }
        const partial = info.navigation.frames.filter(row => row.width > 0 && row.x < -1 && row.x > -270)
        if (final) assert(reduced ? !partial.length : partial.length > 1)
        if (final) info.mirroredNavigation = await checkMirroredNavigation(page, reduced)
        await menu.click()
        if (height < 400) {
          const scrolled = await sidebar.evaluate(n => { n.scrollTop = n.scrollHeight; return n.scrollTop })
          assert(scrolled > 0)
          info.sidebarScroll = scrolled
        }
        await sidebar.getByRole('button', { name: '项目设置' }).click()
        await expect(page.locator('.eu-app-main')).toBeFocused()
      } else await visit('settings')
      const field = page.getByRole('textbox', { name: '项目名称' })
      await expect(page.getByRole('button', { name: '保存设置' })).toBeDisabled()
      await field.fill('')
      await page.getByRole('button', { name: '保存设置' }).click()
      await expect(page.locator('form')).toHaveAttribute('aria-busy', 'true')
      await expect(page.getByRole('button', { name: '重置' })).toBeDisabled()
      await expect(page.getByRole('alert')).toContainText('请填写名称')
      await field.fill('万潮')
      await page.getByRole('button', { name: '保存设置' }).click()
      await expect(page.getByRole('button', { name: '保存设置' })).toBeDisabled()
      info.settings = 'pending, error, retry, saved'

      await visit('manual-layout')
      const handle = page.getByRole('separator')
      const initial = Number(await handle.getAttribute('aria-valuenow'))
      await handle.press('ArrowRight')
      await expect.poll(async () => Number(await handle.getAttribute('aria-valuenow'))).toBeGreaterThan(initial)
      await handle.press('ArrowLeft')
      const rect = await handle.boundingBox()
      await page.mouse.move(rect.x + rect.width / 2, rect.y + rect.height / 2)
      await page.mouse.down()
      await page.mouse.move(rect.x + 24, rect.y + rect.height / 2, { steps: 3 })
      await page.mouse.up()
      const dragged = Number(await handle.getAttribute('aria-valuenow'))
      assert(dragged > initial)
      info.resize = { initial, dragged }

      await visit('motion')
      const generate = page.getByRole('button', { name: '生成下一版' }), list = page.locator('.eu-stagger-list')
      await list.scrollIntoViewIfNeeded()
      await expect.poll(() => list.locator('li').last().evaluate(n => Number(getComputedStyle(n).opacity))).toBe(1)
      await startTrace(page, '.eu-stagger-list > li:first-child', true)
      await generate.click()
      await generate.press('Space')
      await expect(page.locator('.eu-content-transition')).toHaveText('当前版本 3')
      info.editedRows = await stopTrace(page)
      if (final) assert(info.editedRows.every(row => row.same && row.opacity === 1), 'retained rows stayed painted')
      await expect(page.locator('.eu-animated-number .eu-motion-sr-only')).toHaveText('3')
      await expect(page.locator('.eu-animated-number [aria-hidden]')).toHaveText('3')
      const swap = page.getByRole('button', { name: '调换前两项' })
      if (await swap.count()) {
        await startTrace(page, '.eu-stagger-list > li:first-child')
        await swap.click()
        await frames(page, 2)
        await swap.press('Space')
        await expect(list.locator('li').first()).toContainText('原图')
        await page.waitForTimeout(230)
        info.reorder = await stopTrace(page)
        assert(info.reorder.every(row => row.opacity === 1))
        const moving = info.reorder.filter(row => row.transform !== 'none')
        assert(reduced ? !moving.length : moving.length > 1)
      }
      const beam = page.locator('.eu-border-beam')
      await beam.scrollIntoViewIfNeeded()
      await expect(beam).toHaveAttribute('data-running', String(!reduced))
      if (!reduced) {
        // Exercise the document visibility subscription without controlling the user's active tab.
        await page.evaluate(() => {
          Object.defineProperty(document, 'hidden', { configurable: true, value: true })
          document.dispatchEvent(new Event('visibilitychange'))
        })
        await expect(beam).toHaveAttribute('data-running', 'false')
        await page.evaluate(() => {
          delete document.hidden
          document.dispatchEvent(new Event('visibilitychange'))
        })
        await expect(beam).toHaveAttribute('data-running', 'true')
        const toggle = page.getByRole('button', { name: '边框效果' })
        if (await toggle.count()) {
          const light = await beam.locator('.eu-border-beam-light').elementHandle()
          await toggle.click()
          await expect(beam).toHaveCount(0)
          await frames(page, 2)
          const detachedStyle = await light.evaluate(el => el.getAttribute('style'))
          await page.waitForTimeout(90)
          assert(await light.evaluate((el, style) => !el.isConnected && el.getAttribute('style') === style && !el.getAnimations().length, detachedStyle))
          await light.dispose()
          await toggle.click()
          await expect(beam).toHaveAttribute('data-running', 'true')
          info.unmountedBeamStopped = true
        }
        await page.setViewportSize({ width, height: 160 })
        await page.evaluate(() => scrollTo({ top: 0, behavior: 'instant' }))
        await expect(beam).toHaveAttribute('data-running', 'false')
        await beam.scrollIntoViewIfNeeded()
        await expect(beam).toHaveAttribute('data-running', 'true')
        if (await swap.count()) {
          await page.setViewportSize({ width, height })
          await swap.click()
          await page.waitForFunction(() => Array.from(document.querySelectorAll('.eu-stagger-list li'))
            .some(el => getComputedStyle(el).transform !== 'none'))
        }
        await page.emulateMedia({ reducedMotion: 'reduce' })
        await expect(beam).toHaveAttribute('data-running', 'false')
        await expect(page.getByText('减少动态', { exact: true })).toBeVisible()
        if (final) {
          const transforms = await list.locator('li').evaluateAll(elements => elements.map(el => getComputedStyle(el).transform))
          assert(transforms.every(value => value === 'none'), 'system reduction interrupted the painted layout projection')
          info.reducedDuringReorder = true
        }
      }
      info.beam = reduced ? 'static' : 'onscreen, offscreen, restored, system-reduced'
      results.cases.push(info)
      console.log(width, height, preference, 'passed')
    } finally { await context.close() }
  }
  if (final) {
    assert(results.cases.some(c => c.reverse?.inFlight), 'observed a live filter reversal')
    results.motionDraft = []
    for (const skin of ['default', 'glass']) {
      const page = await browser.newPage({ viewport: { width: 390, height: 760 }, reducedMotion: 'no-preference' })
      page.on('pageerror', error => results.errors.push(error.message))
      try {
        await page.goto(new URL('review/?case=motion&mode=dark&draft=' + skin, base).href)
        const field = page.getByRole('textbox', { name: '版本备注' })
        const button = name => page.getByRole('button', { name, exact: true })
        await field.fill('浅滩与潮线')
        await field.evaluate(el => el.setSelectionRange(1, 4, 'backward'))
        for (const reducedMotion of ['reduce', 'no-preference']) {
          await page.emulateMedia({ reducedMotion })
          await frames(page, 3)
          await expect(field).toBeFocused()
          await expect(field).toHaveValue('浅滩与潮线')
          assert.deepEqual(await field.evaluate(el => [el.selectionStart, el.selectionEnd, el.selectionDirection]), [1, 4, 'backward'])
        }
        await button('归档位置').press('Enter')
        const steps = []
        for (const name of ['本地相册', '云端相册', '共享相册']) {
          await button(name).evaluate(el => {
            el.addEventListener('focus', () => {
              const style = getComputedStyle(el.closest('.eu-reveal, li'))
              el.dataset.focusFrame = JSON.stringify([Number(style.opacity), new DOMMatrixReadOnly(style.transform).m42])
            }, { once: true })
          })
          await page.keyboard.press('Tab')
          await expect(button(name)).toBeFocused()
          const focused = JSON.parse(await button(name).getAttribute('data-focus-frame'))
          assert.deepEqual(focused, [1, 0], 'Focus must land at the final position even on the first frame')
          await frames(page, 3)
          const opacity = await button(name).evaluate(el => Number(getComputedStyle(el.closest('.eu-reveal, li')).opacity))
          assert.equal(opacity, 1, 'Keyboard focus cannot be hidden during a delayed entrance')
          steps.push({ name, focused, opacity })
        }
        await page.keyboard.press('Enter')
        await expect(page.getByText('保存到共享相册', { exact: true })).toBeVisible()
        await page.emulateMedia({ reducedMotion: 'reduce' })
        await button('生成下一版').click()
        await expect(field).toHaveValue('第 2 版')
        await expect(page.locator('.eu-content-transition input')).toHaveCount(1)
        const beam = page.locator('.eu-border-beam')
        const light = beam.locator('.eu-border-beam-light')
        await beam.scrollIntoViewIfNeeded()
        const position = () => light.evaluate(el => parseFloat(getComputedStyle(el).offsetDistance))
        const path = [await position()]
        for (let i = 0; i < 2; i++) {
          await page.emulateMedia({ reducedMotion: 'no-preference' })
          await expect(beam).toHaveAttribute('data-running', 'true')
          // Scrub one tenth of the real perimeter animation, then stop via
          // the system preference. A resume must continue from this point.
          await light.evaluate(el => {
            const [animation] = el.getAnimations()
            animation.pause()
            animation.currentTime = Number(animation.effect.getTiming().duration) / 10
          })
          path.push(await position())
          await page.emulateMedia({ reducedMotion: 'reduce' })
          await expect(beam).toHaveAttribute('data-running', 'false')
          path.push(await position())
          assert.equal(await light.evaluate(el => el.getAnimations().length), 0)
        }
        const expected = [25, 15, 15, 5, 5]
        assert(path.every((point, i) => Math.abs(point - expected[i]) < .01), 'Reverse beam lost its position: ' + path)
        results.motionDraft.push({ skin, steps, path })
      } finally { await page.close() }
    }
    results.largeList = []
    for (const [reduced, clipped] of [[false, false], [false, true], [true, true]]) {
      const page = await browser.newPage({ viewport: { width: 1280, height: 900 } })
      try {
        await page.goto(new URL('review/?case=list&long-list' + (reduced ? '&reduced' : ''), base).href)
        const rows = page.locator('.eu-data-row')
        await expect(rows).toHaveCount(602)
        if (clipped) {
          await page.addStyleTag({ content: '.eu-data-results { max-block-size:200px; overflow:auto; }' })
          await page.locator('.eu-data-results').evaluate(el => { el.scrollTop = 24 })
        }
        await page.evaluate(() => {
          const stats = window.rowBudget = { topReads: 0, heightReads: 0, rectReads: 0, animations: 0, offscreen: 0 }
          for (const [prop, key] of [['offsetTop', 'topReads'], ['offsetHeight', 'heightReads']]) {
            const descriptor = Object.getOwnPropertyDescriptor(HTMLElement.prototype, prop)
            Object.defineProperty(HTMLElement.prototype, prop, { ...descriptor, get() {
              if (this.matches('.eu-data-list > li')) stats[key]++
              return descriptor.get.call(this)
            } })
          }
          const box = Element.prototype.getBoundingClientRect
          Element.prototype.getBoundingClientRect = function() {
            if (this.matches('.eu-data-list > li')) stats.rectReads++
            return box.call(this)
          }
          const animate = Element.prototype.animate
          Element.prototype.animate = function(...args) {
            if (this.matches('.eu-data-list > li')) {
              stats.animations++
              const rect = box.call(this), clip = box.call(this.closest('.eu-data-results'))
              if (rect.bottom <= Math.max(clip.top, 0) || rect.top >= Math.min(clip.bottom, document.documentElement.clientHeight)) stats.offscreen++
            }
            return animate.apply(this, args)
          }
        })
        await page.getByRole('searchbox').fill('精选')
        await expect(rows).toHaveCount(300)
        const stats = await page.evaluate(() => window.rowBudget)
        assert.equal(stats.offscreen, 0)
        const geometryReads = stats.topReads + stats.heightReads + stats.rectReads
        assert(geometryReads < 120)
        if (reduced) assert.equal(stats.animations + geometryReads, 0)
        else assert(stats.animations > 0 && stats.animations < 20)
        results.largeList.push({ reduced, clipped, ...stats })
      } finally { await page.close() }
    }
  }
  assert.deepEqual(results.errors, [])
} finally {
  writeFileSync(join(dir, 'measurements.json'), JSON.stringify(results, null, 2) + '\n')
  await browser.close()
}
