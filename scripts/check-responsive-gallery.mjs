import assert from 'node:assert/strict'
import { expect } from '@playwright/test'

const frame = page => page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))))
const moves = page => page.evaluate(() => document.getAnimations().filter(a => a.id === 'eu-responsive-reflow').length)

// Repeat reversals with the reader part-way through the catalog. A test
// at scrollY=0 cannot tell which card the browser anchored after a reflow.
async function checkReadingPosition(page, grid) {
  const card = grid.getByRole('article').nth(6)
  const usage = card.getByRole('button', { name: /最小用法/ })
  const resize = async width => {
    await page.setViewportSize({ width, height: 1050 })
    await frame(page)
  }
  const top = () => card.evaluate(el => el.getBoundingClientRect().top)
  const columns = () => grid.evaluate(node => getComputedStyle(node).gridTemplateColumns.split(' ').length)
  const results = []
  for (const [point, wide] of [[600, 2], [1100, 3]]) {
    await resize(point + 16)
    await expect.poll(columns).toBe(wide)
    await usage.focus()
    await card.evaluate(el => scrollBy({ top: el.getBoundingClientRect().top - 164, behavior: 'instant' }))
    await resize(point + 8)
    const before = await top()
    await card.evaluate(el => {
      const paints = []
      const observer = new ResizeObserver(() => paints.push(el.getBoundingClientRect().top))
      observer.observe(el)
      window.endReflowProbe = () => { observer.disconnect(); return paints }
    })
    const drift = []
    for (const delta of [1, -1, 2, -2, -10, -3, 1, -1, 3]) {
      await resize(point + delta)
      await expect(usage).toBeFocused()
      assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1))
      drift.push(Math.abs(await top() - before))
      if (delta === -10) assert.equal(await columns(), wide - 1)
    }
    // A stop inside the reversal band must not strand the old column count.
    await expect.poll(columns).toBe(wide)
    await expect.poll(() => moves(page)).toBe(0)
    drift.push(Math.abs(await top() - before))
    const paints = await page.evaluate(() => window.endReflowProbe())
    assert(paints.length > 1)
    drift.push(...paints.map(y => Math.abs(y - before)))
    assert(Math.max(...drift) < 32, 'Lost reading position at ' + point + 'px: ' + drift.join(', '))
    results.push({ point, maxDrift: Math.max(...drift) })
  }
  return results
}

// Exercise wrapping away from the grid breakpoints as well as real column
// changes. A translate of a few pixels at the destination is not a transfer.
async function checkReflowPaths(page, skin) {
  const resize = async width => {
    await page.setViewportSize({ width, height: 1050 })
    await frame(page)
  }
  const waitForRest = () => page.waitForFunction(() =>
    !document.getAnimations().some(a => a.id.startsWith('eu-responsive-')) && !document.querySelector('.eu-reflow-in, .eu-reflow-out, .eu-reflow-move'))
  await resize(970)
  await page.evaluate(() => document.fonts.ready)
  await waitForRest()
  await page.evaluate(() => {
    const seen = new WeakSet()
    const records = []
    let frame
    function record() {
      for (const animation of document.getAnimations()) {
        if (!animation.id.startsWith('eu-responsive-') || seen.has(animation)) continue
        seen.add(animation)
        const el = animation.effect.target
        const first = animation.effect.getKeyframes()[0]
        records.push({ id: animation.id, translate: first.translate, end: animation.effect.getKeyframes().at(-1).translate, width: first.width,
          fades: animation.effect.getKeyframes().some(key => key.opacity !== undefined && key.opacity !== '1'),
          text: el.dataset.copy, whole: el.matches('.eu-reflow-text'),
          card: el.matches('.eu-suite-grid > [data-component]:nth-child(2)'),
          button: el.matches('.eu-show-button-line > button, .eu-reading-actions > button') })
      }
      frame = requestAnimationFrame(record)
    }
    record()
    window.takeTransfers = (done = false) => {
      if (done) cancelAnimationFrame(frame)
      return records.splice(0)
    }
  })
  const take = () => page.evaluate(() => window.takeTransfers())
  const paragraph = page.locator('.eu-reading-spread .eu-reading-text p')
  const source = await paragraph.textContent()
  // Compare real line assignments independently of the motion implementation.
  const rows = () => paragraph.evaluate(el => {
    const text = el.querySelector('.eu-reflow-text').firstChild
    const range = document.createRange()
    const lines = new Set()
    const origin = el.getBoundingClientRect().left
    let offset = 0
    return Array.from(text.data, char => {
      range.setStart(text, offset)
      offset += char.length
      range.setEnd(text, offset)
      const box = range.getBoundingClientRect()
      lines.add(box.top)
      return { row: lines.size, left: box.left - origin }
    })
  })
  let beforeRows = await rows()
  for (const [width, sign] of [[935, -1], [970, 1]]) {
    await resize(width)
    await waitForRest()
    const paths = await take()
    const afterRows = await rows()
    const characters = Array.from(source)
    const changed = characters.filter((_, i) => beforeRows[i].row !== afterRows[i].row).join('')
    const moved = afterRows.flatMap((box, i) => {
      const dx = beforeRows[i].left - box.left
      return beforeRows[i].row === box.row && Math.abs(dx) >= .5 ? [{ char: characters[i], dx }] : []
    })
    const slides = paths.filter(item => item.id === 'eu-responsive-text-move')
    assert(moved.length > 0 && moved.length + changed.length < source.length)
    assert.equal(slides.map(item => item.text).join(''), moved.map(item => item.char).join(''))
    assert(slides.every(item => !item.whole && !item.fades && parseFloat(item.end) === 0))
    assert(Math.abs(parseFloat(slides[0].translate) - moved[0].dx) < .5, skin + ' preserve same-line position')
    assert(changed && changed.length < source.length)
    const incoming = paths.filter(item => item.id === 'eu-responsive-text-in')
    const outgoing = paths.filter(item => item.id === 'eu-responsive-text-out')
    assert.equal(incoming.map(item => item.text).join(''), changed, skin + ' only animate rewrapped text at ' + width)
    assert(incoming.every(item => !item.whole && sign * parseFloat(item.translate) < 0))
    // The following word takes the old slot on expansion. Never draw over it.
    if (sign < 0) assert(outgoing.length > 0)
    assert(outgoing.every(item => !item.whole && changed.includes(item.text) && sign * parseFloat(item.end) > 0))
    assert.equal(await page.evaluate(() => CSS.highlights.has('eu-reflow-moving')), false)
    beforeRows = afterRows
    assert.equal(await paragraph.textContent(), source)
  }
  // A word that has just arrived on the next line can collide with a
  // still-moving suffix on the next tick. Capture the runs before paint.
  await paragraph.evaluate(el => {
    const collisions = []
    const observer = new MutationObserver(() => {
      const runs = Array.from(el.querySelectorAll('.eu-reflow-move'), n => n.getBoundingClientRect())
      for (const a of runs) for (const b of runs) {
        if (a === b || Math.abs(a.top - b.top) > 1) continue
        if (Math.min(a.right, b.right) - Math.max(a.left, b.left) > 1) collisions.push(innerWidth)
      }
    })
    observer.observe(el, { childList: true })
    window.endTextProbe = () => { observer.disconnect(); return collisions }
  })
  for (const width of [946, 922, 898, 874, 850, 826, 802, 778, 826, 874, 922, 970]) {
    await page.setViewportSize({ width, height: 1050 })
    await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => resolve(true))))
  }
  await waitForRest()
  assert.deepEqual(await page.evaluate(() => window.endTextProbe()), [], skin + ' overlapping text during resize')
  assert.equal(await paragraph.textContent(), source)
  assert.equal(await page.evaluate(() => CSS.highlights.has('eu-reflow-moving')), false)
  await resize(710)
  await waitForRest()
  await take()
  await resize(688)
  await waitForRest()
  const reading = await take()
  assert(reading.some(item => item.button), skin + ' reading actions must follow their own row')
  const card = page.locator('.eu-suite-grid > [data-component]').nth(1)
  await resize(1112)
  await card.evaluate(el => scrollBy({ top: el.getBoundingClientRect().top - 164, behavior: 'instant' }))
  await frame(page)
  await waitForRest()
  await take()
  const before = await card.boundingBox()
  await resize(1088)
  await waitForRest()
  const after = await card.boundingBox()
  const lane = (await take()).find(item => item.card)
  assert(lane && Math.abs(before.x - after.x - parseFloat(lane.translate)) < 2, skin + ' preserve old column position')
  assert(Math.abs(before.width - parseFloat(lane.width)) < 2, skin + ' preserve old width')
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await resize(1112)
  await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }))
  await resize(970)
  await resize(935)
  assert.deepEqual(await page.evaluate(() => window.takeTransfers(true)), [])
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  return { from: before.x, to: after.x, translate: lane.translate }
}

export async function checkResponsiveGallery(browser, base) {
  const results = []
  for (const skin of ['default', 'glass']) {
    const page = await browser.newPage({ viewport:{ width:1226, height:1200 } })
    try {
      await page.goto(base + '?mode=light#' + skin)
      const grid = page.locator('.eu-suite-grid')
      const card = grid.getByRole('article').first()
      const usage = card.getByRole('button', { name:/最小用法/ })
      await grid.waitFor()
      const cornerActions = await grid.evaluate(host => {
        const errors = []
        const cards = host.querySelectorAll('[data-component]')
        for (const card of cards) {
          const actions = card.querySelectorAll(':scope > :is(header,footer) > button')
          if (actions.length !== 2) errors.push(card.dataset.component)
          for (const button of actions) {
            const target = getComputedStyle(button, '::after')
            if (!button.getAttribute('aria-label') || !button.querySelector('svg') || button.innerText.trim() ||
              !(parseFloat(target.width) >= 44 && parseFloat(target.height) >= 44)) errors.push(card.dataset.component)
          }
        }
        return { count: cards.length * 2, errors }
      })
      assert.deepEqual(cornerActions.errors, [], skin + ' corner actions require a name, icon and 44px hit area')
      const transfer = await checkReflowPaths(page, skin)
      await card.evaluate(node => node.scrollIntoView({ block:'center' }))
      await usage.focus()
      await frame(page)
      const widths = []
      for (const width of [1226, 1190, 1120, 1096, 940, 1100, 1101, 1047, 1153, 604, 592, 320, 605, 1150]) {
        await page.setViewportSize({ width, height:width < 600 ? 800 : 1200 })
        await frame(page)
        await expect(usage).toBeFocused()
        // A reversal inside the narrow buffer commits after 96ms at rest.
        // Read the first frame with the requested count, including its motion.
        await page.waitForFunction(expected => {
          const grid = document.querySelector('.eu-suite-grid')
          return getComputedStyle(grid).gridTemplateColumns.split(' ').length === expected
        }, width <= 600 ? 1 : width <= 1100 ? 2 : 3, { timeout: 1500 })
        const { columns, overflow, headerGap, inset } = await grid.evaluate(node => ({
          columns: getComputedStyle(node).gridTemplateColumns.split(' ').length,
          headerGap: getComputedStyle(document.querySelector('.eu-suite-header-inner')).columnGap,
          inset: parseFloat(getComputedStyle(node.closest('.eu-suite-main')).paddingInlineStart),
          overflow: document.documentElement.scrollWidth - innerWidth,
        }))
        assert.equal(columns, width <= 600 ? 1 : width <= 1100 ? 2 : 3)
        if (width > 720) {
          assert.equal(headerGap, width <= 1100 ? '20px' : '24px')
          // Use the plateaus. A native scrollbar can change the value of 1vw.
          if (width === 940) assert.equal(inset, 28)
          if (width === 1226) assert.equal(inset, 40)
        }
        assert(overflow <= 1, skin + ' overflow at ' + width + 'px: ' + overflow)
        widths.push({ width, columns, animations:await moves(page) })
        if (skin === 'glass' && width === 605) {
          // Invalidate a held layout just like returning to a visible tab.
          await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')))
          await frame(page)
          await expect(page.locator('.eu-suite-intro')).toHaveCSS('flex-direction', 'row')
        }
      }
      assert(widths.some(step => step.animations > 0), 'A visible breakpoint crossing should animate')
      await expect.poll(() => moves(page)).toBe(0)
      const resizeErrors = []
      const recordError = error => resizeErrors.push(error.message)
      page.on('pageerror', recordError)
      for (const [width, height] of [[1150, 570], [1300, 570], [320, 570], [1226, 1200]]) {
        await page.setViewportSize({ width, height })
        await frame(page)
        assert.equal(await moves(page), 0, 'Height-only, fluid and unsampled jumps should use CSS directly')
        await expect(usage).toBeFocused()
      }
      page.off('pageerror', recordError)
      assert.deepEqual(resizeErrors, [], skin + ' resizing with a focused card action')
      await usage.press('Enter')
      const dialog = page.getByRole('dialog')
      await expect(dialog.locator('pre.eu-suite-code')).toBeVisible()
      await page.setViewportSize({ width:320, height:560 })
      await expect(dialog.getByRole('button', { name:'复制代码' })).toBeVisible()
      await page.keyboard.press('Escape')
      await expect(usage).toBeFocused()
      await page.getByRole('button', {name:'接入项目',exact:true}).click()
      const download = page.getByRole('link', { name:/下载组件库/ })
      await expect(download).toHaveAttribute('download','')
      if (skin === 'default') await expect(download).toHaveClass(/button--primary/)
      const canceled = await dialog.locator('pre.eu-suite-code code').evaluate(node => {
        const r = document.createRange()
        r.selectNodeContents(node)
        const s = getSelection()
        s.removeAllRanges(); s.addRange(r)
        const event = new DragEvent('dragstart', { bubbles:true, cancelable:true })
        node.dispatchEvent(event)
        const kept = s.toString().length > 0
        s.removeAllRanges()
        return event.defaultPrevented && kept
      })
      assert(canceled)
      await page.keyboard.press('Escape')
      await expect(dialog).not.toBeVisible()
      const readingPosition = await checkReadingPosition(page, grid)
      await page.emulateMedia({ reducedMotion:'reduce' })
      await page.setViewportSize({ width:1226, height:700 })
      await frame(page)
      assert.equal(await moves(page), 0)
      results.push({ skin, cornerActions, transfer, widths, readingPosition, dragCanceledWithoutClearingSelection:canceled })
    } finally { await page.close() }
  }
  return results
}

// The first two-column rows have less space per example than a phone.
export async function checkCompactGallery(browser, base) {
  const page = await browser.newPage({ viewport: { width: 601, height: 1105 } })
  const root = page.locator('.eu-suite-root')
  const pager = page.locator('.eu-suite-grid .eu-pages')
  const resize = width => page.setViewportSize({ width, height: 1105 })
  try {
    await page.goto(base + '?mode=dark#default')
    const line = page.locator('.eu-show-popover-demo .eu-show-button-line')
    await expect(line.locator('button')).toHaveCount(2)
    assert(await line.evaluate(el => {
      const [left, right] = el.querySelectorAll('button')
      return left.offsetTop === right.offsetTop && left.offsetLeft < right.offsetLeft
    }))
    await resize(604)
    await expect(pager).toHaveCSS('height', '44px')
    await resize(610)
    const choice = page.locator('.eu-suite-libraries button').last()
    await choice.hover()
    await choice.evaluate(async el => {
      await Promise.allSettled(el.getAnimations().map(a => a.finished))
      const html = document.documentElement
      el.addEventListener('transitionend', event => {
        if (event.propertyName === 'background-color') html.dataset.hoverExit = String(event.elapsedTime)
      })
      document.addEventListener('animationstart', event => {
        if (event.pseudoElement === '::view-transition-new(root)') html.dataset.blend = 'true'
      })
    })
    await choice.click()
    await expect(root).toHaveAttribute('data-library', 'glass')
    await expect(page.locator('html')).toHaveAttribute('data-hover-exit', '0.065')
    if (await page.evaluate(() => !!document.startViewTransition)) {
      await expect(page.locator('html')).toHaveAttribute('data-blend', 'true')
    }
    await expect(pager).toHaveCSS('height', '44px')
    const skeleton = page.locator('.eu-show-skeleton')
    assert(await skeleton.evaluate(el => el.parentElement.clientWidth - el.offsetWidth >= 32))
    const range = page.locator('.eu-lg-range .dk-slider-control')
    assert(await range.evaluate(el => el.offsetWidth >= 164))
    // A lens below an opacity animation abruptly reacquires its backdrop
    // at rest. Inspect the actual enter and return keyframes before they end.
    const card = page.locator('[data-component="glass-navigation"]')
    await card.evaluate(el => el.addEventListener('animationstart', event => {
      if (event.animationName === 'eu-show-browse') {
        el.dataset.browseSurface = event.target.className
        if (event.target.getAnimations().some(a => a.effect.getKeyframes().some(k => 'opacity' in k))) {
          el.dataset.isolated = 'true'
        }
      }
    }))
    for (const [name, layer] of [['影集', 'eu-show-shelves'], ['山野', 'eu-show-album']]) {
      await card.getByRole('button', { name, exact: true }).click()
      await expect(card).toHaveAttribute('data-browse-surface', layer)
      await expect(card).not.toHaveAttribute('data-isolated')
    }
    await expect(pager).toHaveCSS('height', '44px')
  } finally { await page.close() }
}
