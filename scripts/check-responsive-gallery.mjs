import assert from 'node:assert/strict'
import { expect } from '@playwright/test'

const frame = page => page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))))
const moves = page => page.evaluate(() => document.getAnimations().filter(a => a.id === 'eu-responsive-reflow').length)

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
      await page.emulateMedia({ reducedMotion:'reduce' })
      await page.setViewportSize({ width:1226, height:700 })
      await frame(page)
      assert.equal(await moves(page), 0)
      if (skin === 'default') {
        // Playwright's hasTouch also changes the primary pointer. Exercise
        // just the gallery's any-pointer rule on this disposable fine page.
        const heights = await page.locator('.eu-show-selection-demo').evaluate(group => {
          function enableTouch(rules) {
            for (const rule of rules) {
              if (rule instanceof CSSMediaRule && /any-pointer:\s*coarse/.test(rule.conditionText)
                  && rule.cssText.includes('.eu-show-checks')) rule.media.mediaText = 'all'
              if (rule.cssRules) enableTouch(rule.cssRules)
            }
          }
          for (const sheet of document.styleSheets) enableTouch(sheet.cssRules)
          return [...group.querySelectorAll('.eu-toggle-field, .checkbox')].map(row => row.offsetHeight)
        })
        assert(heights.length === 5 && heights.every(h => h >= 44), 'Mixed pointer targets: ' + heights)
      }
      results.push({ skin, widths, dragCanceledWithoutClearingSelection:canceled })
    } finally { await page.close() }
  }
  return results
}
