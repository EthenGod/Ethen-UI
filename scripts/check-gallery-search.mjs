import assert from 'node:assert/strict'
import { expect } from '@playwright/test'

async function place(field, y) {
  await field.evaluate((el, y) => window.scrollBy({ top: el.getBoundingClientRect().top - y, behavior: 'instant' }), y)
}

async function reverseDeparture(grid, field) {
  // Start with visible cards at rest. The previous clear may itself be
  // finishing a return from zero strength.
  await expect.poll(() => grid.evaluate(root => [...root.children].every(node =>
    !node.hasAttribute('data-filter-exit') && !node.hasAttribute('data-filter-reveal') && !node.getAnimations().length))).toBe(true)
  await grid.evaluate(root => {
    const strength = node => Number(getComputedStyle(node).getPropertyValue('--eu-gallery-card-strength'))
    const fading = node => node.getAnimations().find(a => a.effect.getKeyframes()[0]['--eu-gallery-card-strength'] != null)
    new MutationObserver((_, observer) => {
      for (const node of root.querySelectorAll('[data-filter-exit]')) {
        const fade = fading(node)
        if (!fade) continue
        observer.disconnect()
        fade.pause()
        const departure = [0, 65, 88].map(time => { fade.currentTime = time; return strength(node) })
        root.returnProbe = { departure }
        new MutationObserver((_, reverseObserver) => {
          if (!node.hasAttribute('data-component')) return
          reverseObserver.disconnect()
          const returned = fading(node)
          returned?.pause()
          const recovery = returned && [0, 65, 130].map(time => { returned.currentTime = time; return strength(node) })
          returned?.finish()
          root.returnProbe = { departure, recovery, interactive: node.matches('[role="article"]:not([inert])') }
        }).observe(root, { subtree: true, attributes: true, childList: true })
        return
      }
    }).observe(root, { subtree: true, attributes: true, childList: true })
  })
  await field.fill('输入')
  await expect.poll(() => grid.evaluate(el => Boolean(el.returnProbe))).toBe(true)
  await field.fill('')
  const frame = await grid.evaluate(el => el.returnProbe)
  const [start, middle, before] = frame.departure
  assert.equal(start, 1, JSON.stringify(frame))
  assert(middle < 1 && before > 0 && before < middle, JSON.stringify(frame))
  assert(frame.interactive && frame.recovery?.length === 3, JSON.stringify(frame))
  const [resumed, brighter, end] = frame.recovery
  assert(Math.abs(resumed - before) < .01 && brighter > resumed && brighter < end && end === 1, JSON.stringify(frame))
  return frame
}

export async function checkGallerySearch(browser, base) {
  const evidence = []
  for (const library of ['default', 'glass']) {
    for (const narrow of [false, true]) {
      const page = await browser.newPage({ viewport: narrow ? { width: 320, height: 700 } : { width: 1226, height: 1200 },
        hasTouch: narrow, reducedMotion: narrow ? 'reduce' : 'no-preference' })
      try {
        const url = new URL(base)
        url.hash = library
        url.searchParams.set('mode', narrow ? 'dark' : 'light')
        await page.goto(url.href)
        const grid = page.locator('.eu-suite-grid[data-library="' + library + '"]')
        await expect(grid).toBeVisible()
        const cards = grid.getByRole('article'), field = page.getByRole('combobox', { name: '搜索组件', exact: true })
        const list = page.getByRole('listbox', { name: '组件搜索建议' })
        const options = list.getByRole('option')
        const catalog = await cards.evaluateAll(nodes => nodes.map(n => ({
          id: n.dataset.component, name: n.querySelector('footer code').textContent, title: n.querySelector('header h2').textContent,
        })))
        const attributes = await field.evaluate(el => ['autocomplete', 'autocapitalize', 'autocorrect', 'spellcheck', 'aria-autocomplete'].map(k => el.getAttribute(k)))
        assert.deepEqual(attributes, ['off', 'none', 'off', 'false', 'list'])
        await field.focus()
        // A short viewport also exercises flipping above the field without editing page CSS.
        await place(field, narrow ? 570 : 210)
        await field.press('ArrowDown')
        await expect(options).toHaveCount(catalog.length)
        assert.deepEqual(await options.locator('code').allTextContents(), catalog.map(item => item.name))
        const geometry = await list.evaluate(el => {
          const overlay = el.closest('.eu-suite-search-layer'), field = el.closest('.eu-suite-search-wrap')
          const rect = overlay.getBoundingClientRect()
          return { side: overlay.dataset.side, left: rect.left, right: rect.right, fieldRight: field.getBoundingClientRect().right,
            viewport: document.documentElement.clientWidth, overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
            target: el.firstElementChild.getBoundingClientRect().height, listHeight: el.closest('.eu-scroll-viewport').clientHeight }
        })
        assert(geometry.left >= 0 && geometry.right <= geometry.viewport && geometry.overflow <= 1, JSON.stringify(geometry))
        assert(Math.abs(geometry.right - geometry.fieldRight) < 2, JSON.stringify(geometry))
        if (narrow) {
          assert.equal(geometry.side, 'top')
          assert(geometry.target >= 44)
          const layer = page.locator('.eu-suite-search-layer')
          for (const [y, side] of [[205, 'bottom'], [570, 'top']]) {
            await place(field, y)
            await expect(layer).toHaveAttribute('data-side', side)
            const hit = await options.first().evaluate(el => {
              const box = el.getBoundingClientRect()
              return el.contains(document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2))
            })
            assert(hit, 'A root scroll must keep the first suggestion clear of the sticky header')
          }
        }
        const initialScroll = await page.evaluate(() => scrollY)
        const viewport = page.locator('.eu-suite-suggestion-scroll .eu-scroll-viewport')
        const box = await viewport.boundingBox()
        const x = box.x + box.width / 2, y = box.y + box.height * .75
        const cdp = await page.context().newCDPSession(page)
        if (narrow) {
          await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] })
          for (const dy of [15, 35, 55, 75]) {
            await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x, y: y - dy }] })
          }
          await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
        } else {
          await page.mouse.move(x, y)
          await page.mouse.wheel(0, 90)
        }
        await expect.poll(() => viewport.evaluate(el => el.scrollTop)).toBeGreaterThan(30)
        assert(Math.abs(await page.evaluate(() => scrollY) - initialScroll) < 1)
        await expect(field).toBeFocused()
        await expect(field).toHaveValue('')
        await expect(field).toHaveAttribute('aria-expanded', 'true')
        for (let i = 0; i < catalog.length; i++) await field.press('ArrowDown')
        await expect(options.last()).toHaveAttribute('aria-selected', 'true')
        const active = await field.getAttribute('aria-activedescendant')
        assert.equal(active, await options.last().getAttribute('id'))
        assert(await list.evaluate(el => el.closest('.eu-scroll-viewport').scrollTop > 0))
        assert(Math.abs(await page.evaluate(() => scrollY) - initialScroll) < 1)
        await field.press('Enter')
        await expect(field).toHaveValue(catalog.at(-1).title)
        await expect(grid.locator('[data-component="' + catalog.at(-1).id + '"]')).toHaveCount(1)
        await expect(cards).toHaveCount(1)
        await expect(field).toBeFocused()
        await expect(list).toHaveCount(0)

        await field.fill('输入')
        await expect(options.first()).toBeVisible()
        const filtered = await cards.count()
        await field.press('Escape')
        await expect(list).toHaveCount(0)
        await expect(field).toHaveValue('输入')
        await field.press('ArrowDown')
        await field.press('Escape')
        await field.press('Escape')
        await expect(list).toHaveCount(0)
        await expect(field).toHaveValue('输入')
        await expect(cards).toHaveCount(filtered)
        await expect(field).toBeFocused()
        await expect(page.locator('.eu-suite-search-layer')).toHaveCount(0)
        const closedReads = await field.evaluate(async el => {
          const anchor = el.closest('.eu-suite-search-wrap'), original = anchor.getBoundingClientRect
          let reads = 0
          anchor.getBoundingClientRect = function () { reads++; return original.call(this) }
          try {
            window.scrollBy({ top: -50, behavior: 'instant' })
            await new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done)))
            return reads
          } finally { delete anchor.getBoundingClientRect }
        })
        assert.equal(closedReads, 0, 'Scrolling a closed search must not measure its anchor')
        await page.getByRole('button', { name: '清空组件搜索' }).click()
        await expect(cards).toHaveCount(catalog.length)

        // Deliver the Chromium IME lifecycle and a trusted Enter while the
        // composition is active. Leaving the field commits the final text.
        await field.evaluate(el => {
          el.imeTrace = []
          for (const type of ['compositionstart', 'compositionupdate', 'compositionend', 'keydown']) {
            el.addEventListener(type, event => {
              if (type !== 'keydown' || event.key === 'Enter') el.imeTrace.push({
                type, data: event.data, key: event.key, composing: event.isComposing, trusted: event.isTrusted,
              })
            })
          }
        })
        await cdp.send('Input.imeSetComposition', { text: '输', selectionStart: 1, selectionEnd: 1 })
        await expect(field).toHaveValue('输')
        await field.press('Enter')
        await expect(field).toHaveValue('输')
        await expect(cards).toHaveCount(catalog.length)
        await expect(list).toHaveCount(0)
        await cdp.send('Input.imeSetComposition', { text: '输入', selectionStart: 2, selectionEnd: 2 })
        await expect(cards).toHaveCount(catalog.length)
        await page.getByRole('heading', { name: '组件预览', exact: true }).click()
        const imeTrace = await field.evaluate(el => el.imeTrace)
        assert.deepEqual(imeTrace.map(e => e.type), ['compositionstart', 'compositionupdate', 'keydown', 'compositionupdate', 'compositionend'])
        assert(imeTrace[2].key === 'Enter' && imeTrace[2].composing && imeTrace[2].trusted)
        assert.equal(imeTrace.at(-1).data, '输入')
        await expect(field).toHaveValue('输入')
        await expect(cards).toHaveCount(filtered)
        await expect(list).toHaveCount(0)
        await field.focus()
        await expect(options.first()).toBeVisible()
        await field.fill('没有这样的组件 𠮷')
        await expect(cards).toHaveCount(0)
        await expect(list).toHaveCount(0)
        await page.getByRole('button', { name: '清空搜索', exact: true }).click()
        await expect(field).toHaveValue('')
        await expect(field).toBeFocused()

        await place(field, 215)
        if (narrow) await field.tap()
        else await field.click()
        const second = options.nth(1)
        if (narrow) await second.tap()
        else await second.click()
        await expect(field).toHaveValue(catalog[1].title)
        await expect(cards).toHaveCount(1)
        await expect(field).toBeFocused()
        await field.fill('输入')
        await expect(list).toBeVisible()
        await page.getByRole('heading', { name: '组件预览', exact: true }).click()
        await expect(list).toHaveCount(0)
        await expect(field).toHaveValue('输入')
        await field.focus()
        await expect(list).toBeVisible()
        await field.press('Tab')
        await expect(list).toHaveCount(0)
        const clear = page.getByRole('button', { name: '清空组件搜索' })
        if (library === 'glass') {
          await expect(clear).toBeFocused()
          await clear.press('Enter')
        } else {
          // React Aria skips its clear button in tab order, moving directly to a result.
          await expect(cards.first().locator('header button')).toBeFocused()
          await clear.click()
        }
        await expect(field).toBeFocused()
        await expect(cards).toHaveCount(catalog.length)
        const reversal = narrow ? null : await reverseDeparture(grid, field)
        evidence.push({ library, narrow, catalog: catalog.length, attributes, imeTrace, reversal, closedReads, ...geometry })
      } finally { await page.close() }
    }
  }
  return evidence
}
