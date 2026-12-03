import assert from 'node:assert/strict'
import { expect } from '@playwright/test'

export async function checkGlassSliderFill(browser, baseUrl) {
  const page = await browser.newPage({ viewport: { width: 1063, height: 1200 } })
  try {
    await page.goto(baseUrl + '?mode=light#glass')
    const input = page.locator('[data-component="glass-slider"]').getByRole('slider', { name: '音量' })
    await input.scrollIntoViewIfNeeded()
    const geometry = () => input.evaluate(node => {
      const rail = node.parentElement.querySelector('.dk-slider-rail')
      const fill = rail.querySelector('.dk-slider-fill')
      const r = rail.getBoundingClientRect(), f = fill.getBoundingClientRect()
      const thumb = rail.querySelector('.dk-slider-thumb').getBoundingClientRect()
      const end = getComputedStyle(node).direction === 'rtl' ? f.left : f.right
      const progress = (node.valueAsNumber - Number(node.min)) / (Number(node.max) - Number(node.min))
      const visibleWidth = Math.max(0, Math.min(r.right, f.right) - Math.max(r.left, f.left))
      return {
        endError: Math.abs(end - thumb.x - thumb.width / 2),
        widthError: Math.abs(visibleWidth - r.width * progress),
        // Scaling a full-width bar would also squeeze the moving end's horizontal radius.
        capRadius: parseFloat(getComputedStyle(fill).borderTopRightRadius) * f.width / fill.offsetWidth,
        railRadius: r.height / 2,
      }
    })
    const readings = []
    for (const [key, value] of [[null, '64'], ['Home', '0'], ['ArrowRight', '1'], ['End', '100']]) {
      if (key) await input.press(key)
      await expect(input).toHaveValue(value)
      await expect.poll(async () => (await geometry()).widthError).toBeLessThan(.6)
      const details = await geometry()
      assert(details.endError < .6, 'Fill and thumb separated')
      if (value === '64') assert(details.capRadius >= details.railRadius - .1, 'The moving cap lost its curvature')
      readings.push({ value, ...details })
    }
    await page.emulateMedia({ forcedColors: 'active' })
    const colors = await input.evaluate(node => {
      const rail = node.parentElement.querySelector('.dk-slider-rail')
      const clip = rail.querySelector('.dk-slider-fill-clip'), fill = clip.firstElementChild
      const clipColor = getComputedStyle(clip).backgroundColor
      return {
        track: clipColor === 'rgba(0, 0, 0, 0)' ? getComputedStyle(rail).backgroundColor : clipColor,
        fill: getComputedStyle(fill).backgroundColor,
      }
    })
    assert.notEqual(colors.track, colors.fill, 'Forced colors hid the fill against its track')
    return { readings, colors }
  } finally {
    await page.close()
  }
}
