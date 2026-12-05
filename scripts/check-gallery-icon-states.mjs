import assert from 'node:assert/strict'
import { expect } from '@playwright/test'

export async function checkGalleryIconStates(browser, base) {
  const report = []
  for (const library of ['default', 'glass']) for (const reduced of [false, true]) {
    const page = await browser.newPage({ reducedMotion: reduced ? 'reduce' : 'no-preference',
      viewport: { width: reduced ? 390 : 1226, height: 1000 }, hasTouch: reduced })
    try {
      const url = new URL(base)
      url.hash = library
      url.searchParams.set('mode', reduced ? 'light' : 'dark')
      await page.goto(url.href)
      const button = page.getByRole('button', { name: library === 'glass' ? '收藏玻璃样式' : '收藏', exact: true })
      const heart = button.locator('svg')
      await expect(heart).toHaveAttribute('aria-hidden', 'true')
      await expect(button).toHaveAttribute('aria-pressed', 'false')
      const before = await heart.evaluate(icon => {
        const { width, height } = getComputedStyle(icon)
        return { width, height, fill: getComputedStyle(icon).fill }
      })
      await button.focus()
      await button.press('Space')
      await expect(button).toHaveAttribute('aria-pressed', 'true')
      await expect.poll(() => heart.evaluate(icon => getComputedStyle(icon).fill)).not.toBe(before.fill)
      const after = await heart.evaluate(icon => {
        const { width, height } = getComputedStyle(icon)
        return { width, height, transform: getComputedStyle(icon).transform }
      })
      assert.deepEqual([after.width, after.height], [before.width, before.height], 'The glyph occupies the same CSS layout box')
      assert.equal(after.transform, 'none')

      let expanded
      if (library === 'default') {
        const toggle = page.getByRole('button', { name: '点开浮层', exact: true })
        const icon = toggle.locator('svg')
        await expect(icon).toHaveCSS('rotate', '0deg')
        await toggle.focus()
        await toggle.press('Enter')
        await expect(toggle).toHaveAttribute('aria-expanded', 'true')
        await expect(icon).toHaveCSS('rotate', '180deg')
        await page.keyboard.press('Escape')
        await expect(icon).toHaveCSS('rotate', '0deg')
        expanded = true
      }
      report.push({library,reduced,before,after,expanded})
    } finally { await page.close() }
  }
  return report
}
