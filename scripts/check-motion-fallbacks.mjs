import assert from 'node:assert/strict'
import { expect } from '@playwright/test'

async function switchTabs(grid) {
  const strip = grid.getByRole('tablist', { name: '创作方式' })
  const recent = strip.getByRole('tab', { name: '最近' })
  const saved = strip.getByRole('tab', { name: '收藏' })
  await saved.click()
  await expect(saved).toHaveAttribute('aria-selected', 'true')
  await expect(grid.getByText('交互细节', { exact: true })).toBeVisible()
  await saved.press('Home')
  await expect(recent).toBeFocused()
  await expect(recent).toHaveAttribute('aria-selected', 'true')
}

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
      if (skin === 'default') await switchTabs(grid)
      const field = grid.locator('.eu-date-picker')
      const value = field.locator('input[hidden][name=opening]')
      const before = await value.inputValue()
      await field.locator('.eu-date-open').click()
      const calendar = page.locator('.eu-collection-popup .eu-calendar')
      await calendar.locator('.eu-month-header button').last().click()
      await calendar.locator('.eu-day:not([data-outside-month])').nth(9).click()
      await expect(calendar).toHaveCount(0)
      await expect(value).not.toHaveValue(before)
      await expect(value).toHaveValue(/-10$/)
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

/** Expose missing measurements separately from the Web Animations fallback. */
export async function checkObserverFallbacks(browser, base) {
  const results = []
  for (const skin of ['default', 'glass']) {
    const page = await browser.newPage({ viewport: { width: 582, height: 716 } })
    const errors = []
    page.on('pageerror', error => errors.push(error.message))
    try {
      await page.addInitScript(() => {
        delete window.IntersectionObserver
        delete window.ResizeObserver
      })
      await page.goto(base + '?mode=light#' + skin)
      const grid = page.locator('.eu-suite-grid[data-library="' + skin + '"]')
      await expect(grid).toBeVisible()
      if (skin === 'default') {
        await expect(grid.getByText('当前浏览器无法调整分栏')).toBeVisible()
        await switchTabs(grid)
      } else {
        const favorite = grid.getByRole('button', { name: '收藏玻璃样式' })
        await favorite.click()
        await expect(favorite).toHaveAttribute('aria-pressed', 'true')
      }
      const filter = page.getByRole('combobox', { name: '搜索组件', exact: true })
      await filter.fill('按钮')
      await expect(grid.getByRole('article')).toHaveCount(1)
      await filter.press('Escape')
      const open = page.getByRole('button', { name: '全局搜索', exact: true })
      await open.click()
      const dialog = page.getByRole('dialog', { name: '全局搜索' })
      const input = dialog.getByRole('textbox')
      await input.fill('查找我的相册和未公开的资料'.repeat(10))
      await expect(dialog).toHaveAttribute('data-multiline', '')
      await input.fill('按钮')
      await expect(dialog).not.toHaveAttribute('data-multiline')
      await expect(dialog.getByRole('option', { selected: true })).toHaveCount(1)
      await input.press('Escape')
      await expect(open).toBeFocused()
      assert.deepEqual(errors, [])
      results.push(skin)
    } finally { await page.close() }
  }
  return results
}
