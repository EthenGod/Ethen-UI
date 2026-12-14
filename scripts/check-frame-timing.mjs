import assert from 'node:assert/strict'
import { expect } from '@playwright/test'

// An input handler can run late in a rendering opportunity. Give only the
// callbacks it queues a frame stamp before the handler. Keep native input,
// layout, the performance clock and all subsequent frames on their own clocks.
export async function checkFrameTiming(browser, base) {
  const page = await browser.newPage({ viewport: { width: 1019, height: 1000 } })
  try {
    await page.addInitScript(() => {
      const next = window.requestAnimationFrame.bind(window)
      let input
      for (const type of ['scroll', 'pointerdown', 'pointerup']) {
        window.addEventListener(type, event => { input = event }, { capture: true, passive: true })
      }
      window.requestAnimationFrame = callback => {
        if (!input?.eventPhase) return next(callback)
        const stamp = performance.now() - 42
        return next(() => callback(stamp))
      }
    })
    await page.goto(base + '?mode=dark#glass')
    const favorite = page.getByRole('button', { name: '收藏 Ethen UI', exact: true })
    await favorite.evaluate(el => el.scrollIntoView({ block: 'center', behavior: 'instant' }))
    await favorite.hover()
    const rail = page.getByRole('scrollbar', { name: '页面滚动' })
    await expect(rail).toHaveCSS('opacity', '1')
    await expect(favorite).not.toHaveCSS('--dk-glass-optics', '')
    const baseScale = await favorite.evaluate(el => {
      const id = el.style.getPropertyValue('--dk-glass-optics').match(/#([^")]+)/)?.[1]
      const lens = id && document.getElementById(id)?.querySelector('feDisplacementMap')
      const read = () => [parseFloat(el.style.scale) || 1, lens ? Number(lens.getAttribute('scale')) : null]
      window.pressFrames = [read()]
      const observer = new MutationObserver(() => window.pressFrames.push(read()))
      observer.observe(el, { attributes: true, attributeFilter: ['style'] })
      if (lens) observer.observe(lens, { attributes: true, attributeFilter: ['scale'] })
      return read()[1]
    })
    await page.mouse.down()
    try {
      await expect.poll(() => favorite.evaluate(el => parseFloat(el.style.scale) || 1)).toBeGreaterThan(1.017)
    } finally { await page.mouse.up() }
    await expect(favorite).not.toHaveAttribute('data-dk-glass-motion', '')
    const press = await page.evaluate(() => window.pressFrames)
    assert(press.every(([s]) => s >= .999 && s <= 1.019), 'Press and rebound must stay within their spring envelope: ' + JSON.stringify(press))
    if (baseScale) {
      assert(press.some(([, scale]) => scale > baseScale))
      assert(press.every(([, scale]) => scale >= baseScale && scale <= baseScale * 1.04), 'Pressure must stay between rest and full contact')
    }

    // A small wheel step is shorter than the 10px capped tail. A negative
    // duration would move the thumb *away* from the new scroll position.
    const [start, y] = await rail.evaluate(node => {
      const thumb = node.firstElementChild
      const read = () => thumb.getBoundingClientRect().top
      window.thumbFrames = [read()]
      new MutationObserver(() => window.thumbFrames.push(read())).observe(thumb, { attributes: true, attributeFilter: ['style'] })
      return [read(), scrollY]
    })
    await page.mouse.wheel(0, 12)
    await expect.poll(() => page.evaluate(() => scrollY)).toBeGreaterThan(y)
    await expect.poll(() => page.evaluate(() => window.thumbFrames.at(-1))).toBeGreaterThan(start + .5)
    const positions = await page.evaluate(() => window.thumbFrames)
    assert(positions.every(value => value >= start - .01), 'Reverse motion on a forward wheel step: ' + positions)
    return { pressSamples: press.length, lens: Boolean(baseScale), thumbSamples: positions.length }
  } finally { await page.close() }
}
