import assert from 'node:assert/strict'
import { expect } from '@playwright/test'

/** Exercise actual inputs with the optional animation APIs absent. */
export async function checkMotionFallbacks(browser, base) {
  const results = []
  for (const skin of ['default', 'glass']) {
    const page = await browser.newPage({ viewport: { width: 1180, height: 795 }, reducedMotion: 'no-preference' })
    const errors = []
    page.on('pageerror', error => errors.push(error.message))
    try {
      await page.addInitScript(() => {
        delete Element.prototype.animate
        delete Element.prototype.getAnimations
        delete Document.prototype.getAnimations
        delete window.CSSTransition
      })
      await page.goto(base + '?mode=light#' + skin)
      const grid = page.locator('.eu-suite-grid[data-library="' + skin + '"]')
      const filter = page.getByRole('combobox', { name: '搜索组件', exact: true })
      const cards = grid.getByRole('article')
      await expect(grid).toBeVisible()
      const count = await cards.count()
      assert(count > 1)
      await filter.fill('按钮')
      await expect(cards).toHaveCount(1)
      await filter.fill('')
      await filter.press('Escape')
      await expect(cards).toHaveCount(count)
      const open = page.getByRole('button', { name: '全局搜索', exact: true })
      await open.click()
      const dialog = page.getByRole('dialog', { name: '全局搜索' })
      const input = dialog.getByRole('textbox')
      await expect(input).toBeFocused()
      await input.fill('不存在的命令')
      await expect(dialog.getByRole('option')).toHaveCount(0)
      await input.fill('按钮')
      await expect(dialog.getByRole('option', { selected: true })).toHaveCount(1)
      await input.press('Escape')
      await expect(open).toBeFocused()
      const palette = page.locator('[data-eu-theme-toggle]').first()
      await palette.click()
      await expect(palette).toHaveAttribute('aria-label', '切换浅色模式')
      await expect(cards).toHaveCount(count)
      assert(await page.evaluate(() => !Element.prototype.animate && !Element.prototype.getAnimations && !document.getAnimations))
      assert.deepEqual(errors, [])
      results.push({ skin, count })
    } finally { await page.close() }
  }
  return results
}
