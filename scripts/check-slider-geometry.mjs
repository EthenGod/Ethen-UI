import assert from 'node:assert/strict'
import { expect } from '@playwright/test'

export async function checkSliderGeometry(browser, baseUrl) {
  const result = []
  for (const forced of [false, true]) {
    const page = await browser.newPage({ viewport: { width: 360, height: 690 }, forcedColors: forced ? 'active' : 'none' })
    try {
      const url = new URL('./review/?case=controls&levels', baseUrl)
      if (forced) url.searchParams.set('reduced', '')
      const response = await page.goto(url.href)
      assert(response?.ok(), 'Run npm run review:build before checking the two slider axes')
      await expect(page.locator('[data-review-case="controls"] .slider')).toHaveCount(2)
      for (const axis of ['horizontal', 'vertical']) {
        const slider = page.locator('.slider[data-orientation="' + axis + '"]')
        const input = slider.getByRole('slider')
        const thumb = slider.locator('.slider__thumb')
        await input.press('ArrowUp')
        await expect(input).toHaveValue('26')
        await expect(thumb).toHaveAttribute('data-focus-visible', 'true')
        const track = slider.locator('.slider__track')
        if (!forced) {
          const ring = () => thumb.evaluate(el => getComputedStyle(el, '::before').opacity)
          await expect.poll(ring).toBe('1')
          await expect(thumb).toHaveCSS('box-shadow', 'none')
          await page.keyboard.press('Tab')
          await expect.poll(ring).toBe('0')
        }
        if (forced) {
          const color = await track.evaluate(el => ({
            rail: getComputedStyle(el, '::before').backgroundColor,
            fill: getComputedStyle(el.querySelector('.slider__fill')).backgroundColor,
            edge: getComputedStyle(el, '::before').outlineStyle,
          }))
          assert.notEqual(color.rail, color.fill)
          assert.equal(color.edge, 'solid')
          await expect(thumb).toHaveCSS('outline-style', 'solid')
          await expect(thumb).toHaveCSS('box-shadow', 'none')
        }
        const rail = await track.boundingBox()
        assert(rail)
        const vertical = axis === 'vertical'
        const x = rail.x + (vertical ? rail.width / 2 + 9 : rail.width * .8)
        const y = rail.y + (vertical ? rail.height * .2 : rail.height / 2 + 9)
        await page.mouse.move(x, y)
        await page.mouse.down()
        await expect(thumb).toHaveAttribute('data-dragging', 'true')
        const scale = () => thumb.evaluate(el => Number(getComputedStyle(el, '::after').scale))
        await expect.poll(scale).toBeCloseTo(forced ? 1 : 1.12)
        await page.mouse.up()
        await expect.poll(() => thumb.evaluate(el => el.getAnimations().filter(a =>
          ['left', 'right', 'top', 'bottom'].includes(a.transitionProperty)).length)).toBe(0)
        const box = await thumb.boundingBox()
        assert(box)
        const offset = vertical ? box.y + box.height / 2 - y : box.x + box.width / 2 - x
        assert(Math.abs(offset) <= 2, axis + ' thumb landed ' + offset + 'px away from the press')
        assert(Math.abs(Number(await input.inputValue()) - 80) <= 1)
        result.push({ axis, forced, offset })
      }
    } finally { await page.close() }
  }
  return result
}
