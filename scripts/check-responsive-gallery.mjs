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

export async function checkResponsiveGallery(browser, base) {
  const results = []
  for (const skin of ['default', 'glass']) {
    const page = await browser.newPage({ viewport:{ width:1226, height:1200 } })
    try {
      await page.goto(base + '?mode=light#' + skin)
      const grid = page.locator('.eu-suite-grid')
      const card = grid.getByRole('article').first()
      const usage = card.getByRole('button', { name:/最小用法/ })
      await card.evaluate(node => node.scrollIntoView({ block:'center' }))
      await usage.focus()
      await frame(page)
      const widths = []
      for (const width of [1226, 1190, 1120, 1096, 940, 604, 592, 320, 605, 1150]) {
        await page.setViewportSize({ width, height:width < 600 ? 800 : 1200 })
        await frame(page)
        await expect(usage).toBeFocused()
        // A reversal inside the narrow buffer commits after 96ms at rest.
        // Read the first frame with the requested count, including its motion.
        await page.waitForFunction(expected => {
          const grid = document.querySelector('.eu-suite-grid')
          return getComputedStyle(grid).gridTemplateColumns.split(' ').length === expected
        }, width <= 600 ? 1 : width <= 1100 ? 2 : 3, { timeout: 1500 })
        const { columns, overflow } = await grid.evaluate(node => ({
          columns: getComputedStyle(node).gridTemplateColumns.split(' ').length,
          overflow: document.documentElement.scrollWidth - innerWidth,
        }))
        assert.equal(columns, width <= 600 ? 1 : width <= 1100 ? 2 : 3)
        assert(overflow <= 1, skin + ' overflow at ' + width + 'px: ' + overflow)
        widths.push({ width, columns, animations:await moves(page) })
      }
      assert(widths.some(step => step.animations > 0), 'A visible breakpoint crossing should animate')
      await expect.poll(() => moves(page)).toBe(0)
      for (const [width, height] of [[1150, 570], [1300, 570], [320, 570], [1226, 1200]]) {
        await page.setViewportSize({ width, height })
        await frame(page)
        assert.equal(await moves(page), 0, 'Height-only, fluid and unsampled jumps should use CSS directly')
        await expect(usage).toBeFocused()
      }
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
      results.push({ skin, widths, readingPosition, dragCanceledWithoutClearingSelection:canceled })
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
