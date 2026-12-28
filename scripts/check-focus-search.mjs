import { gallerySize } from './gallery-inventory.mjs'
import assert from 'node:assert/strict'
import { expect } from '@playwright/test'
import { checkChoiceReflow, checkSearchChoice } from './check-search-choice.mjs'

// Pause the animation created by a real query edit. Check the rendered surface
// and its optical receiver, not only the keyframes of a transparent wrapper.
async function pauseNextHeight(panel) {
  await panel.evaluate(node => {
    new MutationObserver((_, observer) => {
      const tween = node.getAnimations().find(animation => animation.effect.getKeyframes()[0].height)
      if (!tween) return
      observer.disconnect()
      tween.pause()
      tween.currentTime = 72
    }).observe(node, { subtree: true, childList: true, characterData: true })
  })
}
async function heightFrame(panel) {
  await expect.poll(() => panel.evaluate(node => node.getAnimations().some(animation => animation.playState === 'paused'))).toBe(true)
  return panel.evaluate(node => {
    const animation = node.getAnimations().find(tween => tween.playState === 'paused')
    const keys = animation.effect.getKeyframes()
    const surface = node.querySelector('.eu-spot-panel'), lens = surface.querySelector('[data-eu-glass-layer]')
    return { from: parseFloat(keys[0].height), to: parseFloat(keys.at(-1).height), height: node.getBoundingClientRect().height,
      surface: surface.getBoundingClientRect().height, lens: lens?.getBoundingClientRect().height }
  })
}

// Top-layer pickers do not expose a scrollbar element or their own scrollTop.
// Watch an actual option move relative to the trigger under a stationary mouse.
async function pickerThreshold(browser, url) {
  // A fresh top layer per distance keeps one wheel sequence from latching onto the other.
  for (const distance of [127, 128]) {
    const page = await browser.newPage({ viewport: { width: 1226, height: 1180 }, reducedMotion: 'no-preference' })
    try {
      await page.goto(url)
      const picker = page.getByRole('combobox', { name: '正文字号' })
      if (!await picker.evaluate(el => getComputedStyle(el).appearance === 'base-select')) return
      await picker.evaluate(el => {
        for (let i = 0; i < 44; i++) el.add(new Option('字号 ' + i, String(i)))
        el.scrollIntoView({ block: 'center', behavior: 'instant' })
      })
      await picker.click()
      await expect.poll(() => picker.evaluate(el => getComputedStyle(el, '::picker(select)').transform)).toBe('none')
      const point = await picker.evaluate(el => {
        const visible = [...el.options].flatMap(option => {
          const { x, y, width, height } = option.getBoundingClientRect()
          const center = { x: x + width / 2, y: y + height / 2 }
          return height && option.contains(document.elementFromPoint(center.x, center.y)) ? [center] : []
        })
        return visible[Math.floor(visible.length / 2)]
      })
      assert(point, 'The top-layer picker exposes a visible wheel target')
      const active = () => picker.evaluate(el => el.parentElement.hasAttribute('data-scroll-active'))
      const offset = () => picker.evaluate(el => el.options[0].getBoundingClientRect().y - el.getBoundingClientRect().y)
      // Watch before input. On a slow runner the 500ms highlight can finish
      // before the driver receives the first reply from the top layer.
      await expect.poll(active).toBe(false)
      const changes = await picker.evaluateHandle(el => {
        const anchor = el.parentElement, shown = []
        const observer = new MutationObserver(() => {
          if (anchor.hasAttribute('data-scroll-active')) {
            shown.push(el.options[0].getBoundingClientRect().y - el.getBoundingClientRect().y)
          }
        })
        observer.observe(anchor, { attributes: true, attributeFilter: ['data-scroll-active'] })
        return { shown, observer }
      })
      const activations = () => changes.evaluate(({ shown }) => [...shown])
      await page.mouse.move(point.x, point.y)
      await expect.poll(activations).not.toEqual([])
      await expect.poll(active).toBe(false)
      await changes.evaluate(({ shown }) => { shown.length = 0 })
      const start = await offset()
      await page.mouse.wheel(0, distance)
      await expect.poll(offset).toBe(start - distance)
      if (distance === 127) {
        await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))))
        assert.deepEqual(await activations(), [])
        assert.equal(await active(), false)
      } else {
        await expect.poll(activations).toContain(start - distance)
        await expect.poll(active).toBe(false)
      }
      await changes.evaluate(({ observer }) => observer.disconnect())
      await changes.dispose()
      await page.keyboard.press('Escape')
      await expect(picker).toBeFocused()
      await expect.poll(() => picker.evaluate(el => getComputedStyle(el, '::picker(select)').display)).toBe('none')
    } finally { await page.close() }
  }
  return { quiet: 127, shown: 128 }
}

async function sampleOpening(veil, mode, expectsPopup) {
  await expect(veil).toHaveCSS('opacity', '1')
  await expect(veil.locator('mask g > rect')).toHaveCount(1)
  const sample = () => veil.evaluate(el => {
    const bounds = el.getBoundingClientRect(), mask = el.querySelector('mask')
    const opening = mask.querySelector('g > rect')
    // The mask geometry is relative to the veil, whose origin can differ from the visual viewport.
    const rect = new DOMRect(bounds.x + opening.x.baseVal.value, bounds.y + opening.y.baseVal.value,
      opening.width.baseVal.value, opening.height.baseVal.value)
    const view = window.visualViewport
    const clip = new DOMRect(view?.offsetLeft ?? 0, view?.offsetTop ?? 0, view?.width ?? innerWidth, view?.height ?? innerHeight)
    const get = selector => document.querySelector(selector)?.getBoundingClientRect()
    const field = get('.eu-suite-search-wrap'), popup = get('.eu-suite-search-layer:not([data-closed])')
    const grid = get('.eu-suite-grid'), reading = get('.eu-reading-spread')
    const covers = target => rect.left <= Math.max(target.left, clip.left) && rect.right >= Math.min(target.right, clip.right) &&
      rect.top <= Math.max(target.top, clip.top) && rect.bottom >= Math.min(target.bottom, clip.bottom)
    return { pointer: getComputedStyle(el).pointerEvents, mode: el.dataset.mode, mask: getComputedStyle(mask).maskType,
      blur: el.querySelector('feGaussianBlur').getAttribute('stdDeviation'), radius: opening.getAttribute('rx'),
      rect: rect.toJSON(), clip: clip.toJSON(), grid: grid.toJSON(), readingBottom: reading.bottom,
      popup: popup?.toJSON(), side: document.querySelector('.eu-suite-search-layer:not([data-closed])')?.dataset.side,
      clearsField: covers(field), clearsPopup: popup ? covers(popup) : null, clearsGrid: covers(grid),
      excludesReading: rect.top >= reading.bottom - 2,
      bounded: rect.top >= clip.top - 101 && rect.bottom <= clip.bottom + 101 &&
        rect.left >= clip.left - 101 && rect.right <= clip.right + 101 }
  })
  // ResizeObserver batches updates when the suggestions and filtered grid move.
  await expect.poll(sample).toMatchObject({ clearsField: true, clearsPopup: expectsPopup ? true : null,
    clearsGrid: true, excludesReading: true, bounded: true })
  const geometry = await sample()
  assert.equal(geometry.pointer, 'none')
  assert.equal(geometry.mask, 'luminance')
  assert.equal(geometry.blur, '28')
  assert.equal(geometry.radius, '36')
  assert.equal(geometry.mode, mode)
  return geometry
}

async function checkLegacySearch(browser, base) {
  const page = await browser.newPage({ viewport: { width: 1226, height: 1180 }, reducedMotion: 'reduce' })
  try {
    const url = new URL(base)
    url.hash = 'glass'
    url.searchParams.set('mode', 'dark')
    url.searchParams.set('sample', 'search')
    await page.goto(url.href)
    const gallery = page.locator('.eu-suite-root[data-library="glass"]')
    const spotlight = page.getByRole('dialog', { name: '全局搜索' })
    const trigger = page.getByRole('button', { name: '全局搜索', exact: true })
    const album = page.locator('.eu-proof-root[data-library="glass"]')
    await expect(gallery.locator('.eu-reading-spread')).toBeVisible()
    await expect(gallery.locator('.eu-suite-grid > [data-component]')).toHaveCount(gallerySize('glass'))
    await expect(spotlight.getByRole('textbox', { name: '全局搜索', exact: true })).toBeFocused()
    await expect(spotlight.getByRole('option')).toHaveCount(gallerySize('glass'))
    await expect(album).toHaveCount(0)
    await spotlight.getByRole('textbox', { name: '全局搜索', exact: true }).press('Escape')
    await expect(trigger).toBeFocused()

    const galleryUrl = page.url()
    assert.equal(new URL(galleryUrl).hash, '#glass')
    assert.equal(new URL(galleryUrl).searchParams.get('mode'), 'dark')
    await page.getByRole('link', { name: '交互样板' }).click()
    await expect(album).toBeVisible()
    await expect(page.locator('.eu-suite-root')).toHaveCount(0)
    await expect(spotlight).toHaveCount(0)
    const albumUrl = page.url()
    assert.equal(new URL(albumUrl).searchParams.get('sample'), '')
    await page.goBack()
    await expect(gallery.locator('.eu-suite-grid > [data-component]')).toHaveCount(gallerySize('glass'))
    await expect(album).toHaveCount(0)
    assert.equal(page.url(), galleryUrl)
    await page.goForward()
    await expect(album).toBeVisible()
    await expect(spotlight).toHaveCount(0)
    assert.equal(page.url(), albumUrl)
    return { galleryPath: new URL(galleryUrl).search + '#glass', albumPath: new URL(albumUrl).search + '#glass' }
  } finally { await page.close() }
}

export async function checkFocusSearch(browser, base) {
  const legacy = await checkLegacySearch(browser, base)
  const evidence = []
  for (const skin of ['default', 'glass']) for (const narrow of [false, true]) {
    const width = narrow ? 320 : 1226, height = narrow ? 520 : 1180
    const page = await browser.newPage({ viewport: { width, height }, hasTouch: narrow, reducedMotion: narrow ? 'reduce' : 'no-preference' })
    try {
      const url = new URL(base)
      url.hash = skin
      const mode = narrow ? 'light' : 'dark'
      url.searchParams.set('mode', mode)
      await page.goto(url.href)
      const field = page.getByRole('combobox', { name: '搜索组件', exact: true })
      const grid = page.locator('.eu-suite-grid')
      const cards = grid.locator(':scope > [data-component]')
      const list = page.getByRole('listbox', { name: '组件搜索建议' })
      const veil = page.locator('.eu-focus-veil')
      const total = gallerySize(skin)
      await field.evaluate(el => el.scrollIntoView({ block: 'center', behavior: 'instant' }))
      await field.focus()
      await expect(cards).toHaveCount(total)
      const unfiltered = await sampleOpening(veil, mode, false)
      const beforeScroll = await page.evaluate(() => window.scrollY)
      await page.evaluate(() => window.scrollBy({ top: 64, behavior: 'instant' }))
      await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(beforeScroll + 64)
      await expect.poll(() => veil.locator('mask g > rect').evaluate(node => node.y.baseVal.value)).toBeCloseTo(unfiltered.rect.top - 64, 0)
      const scrolled = await sampleOpening(veil, mode, false)
      await page.evaluate(top => window.scrollTo({ top, behavior: 'instant' }), beforeScroll)
      await field.fill('态')
      await expect(list).toBeVisible()
      const found = await cards.count()
      assert(found > 1 && found < total, JSON.stringify({ skin, found, total }))
      const multiple = await sampleOpening(veil, mode, true)
      await field.fill('x404y')
      await expect(grid.getByRole('heading', { name: '没有找到组件' })).toBeVisible()
      await expect(cards).toHaveCount(0)
      const noResults = await sampleOpening(veil, mode, false)
      // All three inputs should remain discoverable. Qualify the next
      // query to exercise the single-result mask.
      await field.fill('输入')
      await expect(list).toBeVisible()
      await expect(cards).toHaveCount(3)
      const prefix = skin === 'glass' ? 'glass-' : ''
      await expect(cards.nth(0)).toHaveAttribute('data-component', prefix + 'fields')
      await expect(cards.nth(1)).toHaveAttribute('data-component', prefix + 'notes')
      await expect(cards.nth(2)).toHaveAttribute('data-component', prefix + 'dates')
      const fieldQuery = '输入 Field'
      await field.fill(fieldQuery)
      await expect(cards).toHaveCount(1)
      const single = await sampleOpening(veil, mode, true)
      await field.press('Escape')
      await expect(veil).toHaveCount(0)
      await expect(field).toHaveValue(fieldQuery)

      const picker = skin === 'glass' && !narrow ? await pickerThreshold(browser, url.href) : undefined
      const trigger = page.getByRole('button', { name: '全局搜索', exact: true })
      const historyLength = await page.evaluate(() => history.length)
      await trigger.focus()
      await page.keyboard.press(narrow ? '/' : 'Control+k')
      const dialog = page.getByRole('dialog', { name: '全局搜索' })
      const input = dialog.getByRole('textbox', { name: '全局搜索', exact: true }), options = dialog.getByRole('option')
      const panel = dialog.locator('.eu-spot-results')
      await expect(input).toBeFocused()
      await expect(options).toHaveCount(total)
      assert.equal(await input.evaluate(node => node.tagName), 'TEXTAREA')
      const resultsList = dialog.getByRole('listbox', { name: '搜索结果' })
      await expect(resultsList).toBeVisible()
      await expect(input).toHaveAttribute('aria-controls', await resultsList.getAttribute('id'))
      await expect(input).toHaveAttribute('aria-autocomplete', 'list')
      await expect(input).not.toHaveAttribute('aria-expanded')
      await expect(dialog).toHaveAttribute('data-presence', 'open')
      const geometry = await dialog.evaluate(node => {
        const [bar, panel] = ['.eu-spot-bar', '.eu-spot-panel'].map(s => node.querySelector(s).getBoundingClientRect())
        const view = window.visualViewport
        return { native: node.matches('dialog:modal'), background: getComputedStyle(node).backgroundColor, left: bar.left, right: bar.right,
          top: bar.top, bottom: panel.bottom, gap: panel.top - bar.bottom, height: view.height, width: view.width,
          material: node.querySelectorAll('[data-eu-glass-layer]').length }
      })
      assert(geometry.native && geometry.gap >= 9 && geometry.left >= 11 && geometry.right <= width - 11, JSON.stringify(geometry))
      assert(geometry.bottom <= height && Math.abs(geometry.top - (narrow ? 16 : height * .12)) < 1, JSON.stringify(geometry))
      assert.equal(geometry.background, 'rgba(0, 0, 0, 0)')
      assert.equal(geometry.material, skin === 'glass' ? 2 : 0)
      if (skin === 'default') await expect(page.locator('.dk-light-overlay')).toHaveCount(0)

      await input.press('ArrowUp')
      await expect(options.last()).toHaveAttribute('aria-selected', 'true')
      await expect(input).toHaveAttribute('aria-activedescendant', await options.last().getAttribute('id'))
      await checkSearchChoice(options, narrow)
      await checkChoiceReflow(options)
      if (!narrow) {
        // Keep the last keyboard result in view as the preceding titles wrap.
        const active = await input.getAttribute('aria-activedescendant')
        for (const size of [{ width: 320, height: 520 }, { width, height }]) {
          await page.setViewportSize(size)
          await expect.poll(() => options.last().evaluate((el, small) => {
            const panel = el.closest('dialog').getBoundingClientRect()
            const view = el.closest('.eu-scroll-viewport').getBoundingClientRect()
            const row = el.getBoundingClientRect()
            return (panel.width <= 320) === small && row.y >= view.y - 1 && row.bottom <= view.bottom + 1
          }, size.width === 320)).toBe(true)
          await expect(input).toBeFocused()
          await expect(input).toHaveAttribute('aria-activedescendant', active)
          await checkSearchChoice(options, narrow)
        }
      }
      await input.press('ArrowDown')
      await expect(options.first()).toHaveAttribute('aria-selected', 'true')
      await expect(input).toHaveAttribute('aria-activedescendant', await options.first().getAttribute('id'))
      let reversal
      let ime
      if (!narrow) {
        await pauseNextHeight(panel)
        await input.fill('输入')
        const shrinking = await heightFrame(panel)
        await pauseNextHeight(panel)
        await input.fill('')
        const growing = await heightFrame(panel)
        for (const frame of [shrinking, growing]) {
          assert(Math.abs(frame.height - frame.surface) < 1 && (frame.lens === undefined || Math.abs(frame.height - frame.lens) < 1), JSON.stringify(frame))
        }
        assert(shrinking.to < shrinking.height && shrinking.height < shrinking.from)
        assert(growing.to > growing.height && growing.height > growing.from)
        assert(Math.abs(growing.from - shrinking.height) < 1, JSON.stringify({ shrinking, growing }))
        await panel.evaluate(node => node.getAnimations().forEach(animation => animation.finish()))
        reversal = { shrinking, growing }
      }
      if (!narrow && browser.browserType().name() === 'chromium') {
        const cdp = await page.context().newCDPSession(page)
        await input.evaluate(el => el.addEventListener('keydown', event => {
          if (event.key === 'Enter') el.dataset.composingEnter = String(event.isComposing)
        }, { once: true }))
        await cdp.send('Input.imeSetComposition', { text: '输', selectionStart: 1, selectionEnd: 1 })
        await input.press('Enter')
        await expect(input).toHaveAttribute('data-composing-enter', 'true')
        await expect(dialog).toBeVisible()
        await expect(options).toHaveCount(total)
        await cdp.send('Input.imeSetComposition', { text: '', selectionStart: 0, selectionEnd: 0 })
        await cdp.detach()
        ime = 'Chromium composition and composing Enter'
      }
      await input.fill('x404y')
      await expect(dialog.getByText('没有找到相关内容', { exact: true }).first()).toBeVisible()
      await expect(input).not.toHaveAttribute('aria-activedescendant', /.+/)
      if (narrow) assert.equal(await panel.evaluate(node => node.getAnimations().length), 0)
      await dialog.getByRole('button', { name: '清空搜索' }).click()
      await expect(input).toBeFocused()
      await input.fill(fieldQuery)
      await expect(options).toHaveCount(1)
      const item = await options.first().locator('strong').innerText()
      if (narrow) await options.first().tap()
      else await input.press('Enter')
      await expect(dialog).toHaveCount(0)
      const inspector = page.locator('.eu-suite-inspector').filter({ has: page.getByRole('heading', { name: item, exact: true }) })
      await expect(inspector).toBeVisible()
      const editor = inspector.locator('input:not([type=hidden]):not([readonly]):not([disabled])').first()
      await editor.fill('Search result')
      await expect(editor).toHaveValue('Search result')
      await inspector.getByRole('button', { name: '关闭组件详情' }).click()
      await expect(inspector).not.toBeVisible()
      await expect(trigger).toBeFocused()

      // A slash typed in the inline search belongs to the editor.
      await field.focus()
      await field.press('End')
      await field.press('/')
      await expect(field).toHaveValue(fieldQuery + '/')
      await expect(dialog).toHaveCount(0)
      await trigger.click()
      if (narrow) {
        // The dialog keeps its viewport between openings. A new search at
        // the top should not reveal a rail for the previous search's offset.
        await input.press('ArrowUp')
        await expect.poll(() => resultsList.evaluate(node => node.parentElement.scrollTop)).toBeGreaterThanOrEqual(128)
      }
      await input.press('Escape')
      await expect(trigger).toBeFocused()
      await trigger.click()
      if (narrow) {
        const fresh = await resultsList.evaluate(async node => {
          // Let the native scroll notification from returning to zero arrive.
          await new Promise(requestAnimationFrame)
          await new Promise(requestAnimationFrame)
          const view = node.parentElement
          const rail = view.parentElement.querySelector('.eu-scrollbar[data-orientation="vertical"]')
          return [view.scrollTop, rail.hasAttribute('data-scroll-travel'), getComputedStyle(rail).opacity]
        })
        assert.deepEqual(fresh, [0, false, '0'])
      }
      if (narrow) await page.touchscreen.tap(2, 2)
      else await page.mouse.click(2, 2)
      await expect(dialog).toHaveCount(0)
      await expect(trigger).toBeFocused()
      if (narrow) {
        await page.emulateMedia({ forcedColors: 'active' })
        if (await page.evaluate(() => matchMedia('(forced-colors: active)').matches)) {
          await trigger.click()
          await expect(dialog.locator('.eu-spot-bar')).toHaveCSS('border-top-style', 'solid')
          if (skin === 'glass') await expect(dialog.locator('.eu-search-material').first()).toHaveCSS('display', 'none')
          await input.press('Escape')
        }
      }
      assert.equal(page.url(), url.href)
      assert.equal(await page.evaluate(() => history.length), historyLength)
      evidence.push({ skin, width, inline: { unfiltered, scrolled, multiple, noResults, single }, geometry, reversal, picker, ime })
    } finally { await page.close() }
  }
  return { gallery: evidence, legacy }
}
