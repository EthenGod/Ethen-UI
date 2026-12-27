import assert from 'node:assert/strict'
import { expect } from '@playwright/test'
import { checkChoiceReflow, checkSearchChoice } from './check-search-choice.mjs'

async function place(field, y) {
  await field.evaluate((el, y) => window.scrollBy({ top: el.getBoundingClientRect().top - y, behavior: 'instant' }), y)
}

async function dismissGlassMenu(field) {
  const enhanced = await field.evaluate(input => {
    const layer = input.closest('.eu-suite-search-wrap').querySelector('.eu-suite-search-layer')
    const material = layer.querySelector('.eu-suite-material-layer')
    if (!getComputedStyle(material, '::before').backdropFilter.includes('url(')) return false
    layer.addEventListener('transitionstart', function start(event) {
      if (event.target !== layer || event.propertyName !== '--eu-gallery-popup-strength') return
      layer.removeEventListener('transitionstart', start)
      const fade = layer.getAnimations().find(a => a.transitionProperty === event.propertyName)
      fade.pause()
      fade.currentTime = fade.effect.getComputedTiming().duration * .6
      input.exitAnimation = fade
    })
    return true
  })
  await field.press('Escape')
  if (!enhanced) return
  await expect.poll(() => field.evaluate(input => Boolean(input.exitAnimation))).toBe(true)
  const sample = await field.evaluate(input => {
    const fade = input.exitAnimation, layer = fade.effect.target
    const material = layer.querySelector('.eu-suite-material-layer')
    const lens = getComputedStyle(material, '::before')
    const strength = Number(getComputedStyle(layer).getPropertyValue('--eu-gallery-popup-strength'))
    const output = Number(lens.backdropFilter.match(/opacity\(([^)]+)\)/)?.[1])
    const context = document.createElement('canvas').getContext('2d')
    context.fillStyle = getComputedStyle(material).borderTopColor
    context.fillRect(0, 0, 1, 1)
    const result = { strength, output, host: Number(getComputedStyle(material).opacity), lens: Number(lens.opacity),
      edge: context.getImageData(0, 0, 1, 1).data[3] / 255,
      shadowTween: material.getAnimations().some(a => a.transitionProperty === 'box-shadow') }
    fade.play()
    delete input.exitAnimation
    return result
  })
  assert(sample.strength > 0 && sample.strength < 1, JSON.stringify(sample))
  assert.equal(sample.host, 1)
  assert.equal(sample.lens, 1)
  assert(Math.abs(sample.edge - .32 * sample.output) < .004, JSON.stringify(sample))
  assert.equal(sample.shadowTween, false)
  assert(Math.abs(sample.strength - sample.output) < .01, 'Fade the filter output without isolating the receiver')
  return sample
}

async function checkSecondaryRail(page, viewport, box) {
  const frame = viewport.locator('..')
  const rail = frame.locator(':scope > [data-orientation="vertical"]')
  const geometry = () => rail.evaluate(el => {
    const view = el.parentElement.querySelector('.eu-scroll-viewport')
    const opacity = Number(getComputedStyle(el).opacity)
    const name = view.querySelector('code')
    const inset = view.getBoundingClientRect().right - name.getBoundingClientRect().right
    return { offset: view.scrollTop, progress: opacity, width: el.clientWidth, inset,
      gutter: el.parentElement.getBoundingClientRect().right - view.firstElementChild.getBoundingClientRect().right,
      shift: parseFloat(getComputedStyle(el.firstElementChild, '::before').translate) }
  })
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
  for (const distance of [100, 120, 127]) {
    await page.mouse.wheel(0, distance)
    await expect.poll(() => viewport.evaluate(el => el.scrollTop)).toBe(distance)
    await expect(rail).not.toHaveAttribute('data-scroll-travel', '')
    const sample = await geometry()
    assert.equal(sample.gutter, 0)
    assert.equal(sample.inset, 10)
    assert.equal(sample.progress, 0)
    // Let the return finish before each independent wheel gesture.
    await viewport.evaluate(el => new Promise(resolve => {
      el.addEventListener('scroll', () => window.setTimeout(resolve, 525), { once: true })
      el.scrollTo({ top: 0, behavior: 'instant' })
    }))
  }
  // Sample the native CSS transition at reproducible intermediate frames.
  await frame.evaluate(root => {
    root.addEventListener('transitionstart', function start(event) {
      if (event.target !== root || event.propertyName !== '--eu-scroll-reveal-y') return
      root.removeEventListener('transitionstart', start)
      const show = root.getAnimations().find(a => a.transitionProperty === event.propertyName)
      if (show) { show.pause(); root.railMotion = show }
    })
  })
  await page.mouse.wheel(0, 128)
  await expect.poll(() => viewport.evaluate(el => el.scrollTop)).toBe(128)
  await expect(rail).toHaveAttribute('data-scroll-travel', '')
  await expect.poll(() => frame.evaluate(el => Boolean(el.railMotion))).toBe(true)
  const frames = []
  try {
    for (const time of [35, 120, 220]) {
      await frame.evaluate((el, t) => { el.railMotion.currentTime = t }, time)
      const sample = await geometry()
      assert(sample.progress > 0 && sample.progress < 1)
      assert(Math.abs(sample.inset - 10) < .1, 'API name moves with the viewport')
      assert(Math.abs(sample.gutter - sample.progress * sample.width) < .1)
      assert(Math.abs(sample.shift + sample.gutter - sample.width) < .1)
      frames.push(sample)
    }
  } finally { await frame.evaluate(el => { el.railMotion.finish(); delete el.railMotion }) }
  await expect.poll(async () => (await geometry()).progress).toBe(0)
  const handle = await rail.locator('.eu-scroll-thumb').boundingBox()
  const x = handle.x + handle.width / 2, y = handle.y + handle.height / 2
  await page.mouse.move(x, y)
  await page.mouse.down()
  try {
    await page.mouse.move(x, y + 24, { steps: 4 })
    await expect.poll(() => viewport.evaluate(el => el.scrollTop)).toBeGreaterThan(128)
  } finally { await page.mouse.up() }
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
  // A short overflowing list remains a native scrollport. Exercise the same
  // shipped menu with a six-pixel scroll range, then restore its natural rows.
  await viewport.evaluate(el => {
    el.firstElementChild.style.height = (el.clientHeight + 6) + 'px'
    el.firstElementChild.style.overflow = 'clip'
    el.scrollTop = 0
  })
  try {
    await expect.poll(() => viewport.evaluate(el => el.scrollHeight - el.clientHeight)).toBe(6)
    await expect.poll(async () => (await geometry()).progress).toBe(0)
    await page.mouse.wheel(0, 80)
    await expect.poll(() => viewport.evaluate(el => el.scrollTop)).toBe(6)
    await page.mouse.wheel(0, 80)
    assert.equal((await geometry()).progress, 0, 'Tiny overflow and overscroll at the boundary stay quiet')
  } finally {
    await viewport.evaluate(el => {
      el.firstElementChild.style.removeProperty('height')
      el.firstElementChild.style.removeProperty('overflow')
      el.scrollTop = 0
    })
  }
  return frames
}

async function reverseDeparture(grid, field) {
  // Start with visible cards at rest. The previous clear may itself be
  // finishing a return from zero strength.
  await expect.poll(() => grid.evaluate(root => [...root.children].every(node =>
    !node.hasAttribute('data-filter-exit') && !node.hasAttribute('data-filter-reveal') && !node.getAnimations().length))).toBe(true)
  await grid.evaluate(root => {
    const strength = node => {
      const value = Number(getComputedStyle(node).getPropertyValue('--eu-gallery-card-strength'))
      const material = node.querySelector(':scope > .eu-suite-material-layer')
      const faces = material
        ? [getComputedStyle(material, '::before'), ...['.eu-suite-card-head', '.eu-suite-stage', '.eu-suite-card-foot']
            .map(selector => getComputedStyle(node.querySelector(selector)))]
        : [getComputedStyle(node)]
      return faces.every(face => Math.abs(Number(face.opacity) - value) < .01) ? value : NaN
    }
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
      const page = await browser.newPage({ viewport: narrow ? { width: 320, height: 700 } : { width: 1226, height: 1180 },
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
        const veil = () => page.evaluate(() => { const node = document.querySelector('.eu-focus-veil'); return node ? Number(getComputedStyle(node).opacity) : 0 })
        await field.focus()
        await expect.poll(veil).toBe(1)
        // Place the field close to the lower edge with the result list below it.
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
          assert.equal(geometry.side, 'bottom')
          assert(geometry.target >= 44)
          const layer = page.locator('.eu-suite-search-layer')
          for (const y of [205, 570]) {
            await place(field, y)
            await expect(layer).toHaveAttribute('data-side', 'bottom')
            await expect.poll(() => layer.evaluate(el => el.getBoundingClientRect().bottom)).toBeLessThanOrEqual(701)
            const hit = await options.first().evaluate(el => {
              const box = el.getBoundingClientRect()
              return el.contains(document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2))
            })
            assert(hit, 'A root scroll must keep the first suggestion clear of the sticky header')
          }
        }
        const initialScroll = await page.evaluate(() => scrollY)
        const viewport = page.locator('.eu-suite-suggestion-scroll .eu-scroll-viewport')
        const edges = await viewport.evaluate(el => {
          const css = getComputedStyle(el)
          return { radius: parseFloat(css.borderRadius), mask: css.maskImage }
        })
        assert(edges.radius > 0 && edges.mask.includes('linear-gradient'), JSON.stringify(edges))
        const box = await viewport.boundingBox()
        const x = box.x + box.width / 2, y = box.y + box.height * .75
        if (!narrow) {
          const sixth = await options.nth(5).boundingBox()
          const visible = box.y + box.height - sixth.y
          assert(visible >= sixth.height * .65 && visible < sixth.height, 'Show part of the next suggestion, including its label')
        }
        const railFrames = narrow ? [] : await checkSecondaryRail(page, viewport, box)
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
        await checkSearchChoice(options, narrow)
        await checkChoiceReflow(options, narrow)
        assert(await list.evaluate(el => el.closest('.eu-scroll-viewport').scrollTop > 0))
        assert(Math.abs(await page.evaluate(() => scrollY) - initialScroll) < 1)
        await field.press('Enter')
        await expect.poll(veil).toBe(0)
        await expect(field).toHaveValue(catalog.at(-1).title)
        await expect(grid.locator('[data-component="' + catalog.at(-1).id + '"]')).toHaveCount(1)
        await expect(cards).toHaveCount(1)
        await expect(field).toBeFocused()
        await expect(list).toHaveCount(0)

        await field.fill('输入')
        await expect(options.first()).toBeVisible()
        const filtered = await cards.count()
        let exitMaterial
        if (library === 'glass' && !narrow) {
          await expect.poll(() => list.evaluate(el =>
            Number(getComputedStyle(el.closest('.eu-suite-search-layer')).getPropertyValue('--eu-gallery-popup-strength')))).toBe(1)
          exitMaterial = await dismissGlassMenu(field)
        } else await field.press('Escape')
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
        await expect.poll(veil).toBe(1)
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
        await expect.poll(veil).toBe(1)
        await field.press('Escape')
        await expect.poll(veil).toBe(0)
        await expect(field).toBeFocused()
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
        for (const query of ['表格 排序', '批量选择', 'TABLE　sort']) {
          await field.fill(query)
          await expect(cards).toHaveCount(1)
          await expect(cards).toHaveAttribute('data-component', library === 'glass' ? 'glass-table' : 'table')
          await expect(options.locator('code')).toHaveText([library === 'glass' ? 'GlassDataTable' : 'DataTable'])
        }
        await field.fill('表格 日期')
        await expect(cards).toHaveCount(0)
        await expect(list).toHaveCount(0)
        evidence.push({ library, narrow, catalog: catalog.length, attributes, imeTrace, reversal, closedReads, railFrames, exitMaterial, ...geometry })
      } finally { await page.close() }
    }
  }
  return evidence
}
