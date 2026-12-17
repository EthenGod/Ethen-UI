import assert from 'node:assert/strict'
import { expect } from '@playwright/test'

export async function checkCollections(browser, base, skin, touch = false) {
  const page = await browser.newPage({ viewport: touch ? { width: 320, height: 640 } : { width: 1189, height: 950 },
    hasTouch: touch, reducedMotion: touch ? 'reduce' : 'no-preference' })
  const errors = []
  page.on('pageerror', error => errors.push(error.message))
  const card = name => page.locator('[data-component="' + (skin === 'glass' ? 'glass-' : '') + name + '"]')
  const click = el => touch ? el.tap() : el.click()
  const popup = page.locator('.eu-collection-popup')
  async function contained() {
    await expect(popup).toBeVisible()
    const box = await popup.boundingBox()
    const viewport = page.viewportSize()
    assert(box && box.x >= -1 && box.x + box.width <= viewport.width + 1 && box.y >= -1 &&
      box.y + box.height <= viewport.height + 1, JSON.stringify(box))
    if (touch) assert.equal(await popup.evaluate(el => el.getAnimations().length), 0)
  }
  try {
    await page.goto(base + '?mode=' + (touch ? 'light' : 'dark') + '#' + skin)
    const more = card('menu').getByRole('button', { name: '更多照片操作' })
    await more.waitFor()
    await page.evaluate(() => document.fonts.ready)
    const area = card('menu').getByRole('group', { name: '照片操作' })
    if (touch) await click(more)
    else {
      await area.scrollIntoViewIfNeeded()
      await area.focus()
      await page.keyboard.press('Tab')
      await expect(more).toBeFocused()
      await page.keyboard.press('ArrowDown')
    }
    const favorite = page.getByRole('menuitem', { name: '收藏照片' })
    await contained()
    if (!touch) await expect(favorite).toBeFocused()
    await popup.evaluate(el => {
      const observer = new MutationObserver(() => {
        if (!el.hasAttribute('data-exiting')) return
        document.documentElement.dataset.exitingAction = el.querySelector('[role=menuitem]')?.textContent
      })
      observer.observe(el, { attributes: true, childList: true, subtree: true, characterData: true })
    })
    await click(favorite)
    await expect(popup).toHaveCount(0)
    if (!touch) assert.equal(await page.locator('html').getAttribute('data-exiting-action'), '收藏照片')
    await expect(card('menu').getByLabel('已收藏')).toHaveCount(1)
    if (!touch) {
      await expect(more).toBeFocused()
      await area.click({ button: 'right', position: { x: 8, y: 18 } })
      await contained()
      await expect(page.getByRole('menuitem', { name: '取消收藏' })).toBeFocused()
      await page.keyboard.press('End')
      await expect(page.getByRole('menuitem', { name: '置顶照片' })).toBeFocused()
      await page.keyboard.press('Escape')
      await expect(popup).toHaveCount(0)
      await expect(area).toBeFocused()
      await area.press('Shift+F10')
      await contained()
      await page.keyboard.press('Enter')
      await expect(popup).toHaveCount(0)
      await expect(card('menu').getByLabel('已收藏')).toHaveCount(0)
    }
    const table = card('table').getByRole('table', { name: '影集列表' })
    const count = table.getByRole('button', { name: '张数' })
    const first = table.locator('tbody tr').first()
    const all = table.getByLabel('选择全部可用行')
    await expect(all).toHaveJSProperty('indeterminate', true)
    // Sample committed row movement before a slow renderer can finish the transition.
    await table.evaluate(node => {
      const observer = new MutationObserver(() => {
        observer.disconnect()
        node.movingRows = Array.from(node.tBodies[0].rows).filter(row => row.getAnimations()
          .some(animation => animation.effect.getKeyframes().some(frame => frame.transform?.includes('translateY')))).length
      })
      observer.observe(node, { subtree: true, attributes: true, attributeFilter: ['aria-sort'] })
    })
    await click(count)
    await expect(first).toHaveText('海岸7')
    const movingRows = await table.evaluate(node => node.movingRows)
    if (touch) assert.equal(movingRows, 0)
    else assert(movingRows > 0)
    await expect(table.locator('[aria-sort]')).toHaveAttribute('aria-sort', 'ascending')
    await click(count)
    await expect(first).toHaveText('街景32')
    await expect(table.getByLabel('选择海岸')).toBeChecked()
    await click(all)
    await expect(table.locator('tbody input:checked')).toHaveCount(4)
    await click(all)
    await expect(table.locator('tbody input:checked')).toHaveCount(0)
    await click(first.locator('td').nth(1))
    await expect(table.getByLabel('选择街景')).toBeChecked()
    await click(table.getByLabel('选择街景'))
    await expect(table.locator('tbody input:checked')).toHaveCount(0)
    const dates = card('dates')
    const launch = dates.locator('.eu-date-open')
    await click(launch)
    await contained()
    const selected = popup.locator('.eu-day[data-selected]')
    await expect(selected).toHaveText('18')
    if (touch) await click(popup.locator('.eu-day').filter({ hasText: /^19$/ }))
    else {
      await expect(selected).toBeFocused()
      await page.keyboard.press('ArrowRight')
      await page.keyboard.press('Enter')
    }
    await expect(popup).toHaveCount(0)
    await expect(dates.locator('input[hidden][name=opening]')).toHaveValue('2026-12-19')
    await click(launch)
    await expect(popup).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(popup).toHaveCount(0)
    await expect(launch).toBeFocused()
    await click(dates.locator('footer button'))
    const modal = page.getByRole('dialog', { name: '日历与日期选择', exact: true })
    const month = modal.locator('.eu-calendar')
    await expect(month.locator('[data-selected]')).toHaveText('18')
    await click(month.locator('.eu-month-header button').last())
    await expect(month.locator('.eu-month-header')).toContainText('2027年1月')
    await click(month.locator('.eu-day').filter({ hasText: /^12$/ }))
    await expect(modal.locator('input[hidden][name=opening]')).toHaveValue('2027-01-12')
    await click(modal.locator('.eu-date-open'))
    await contained()
    await page.keyboard.press('Escape')
    await expect(popup).toHaveCount(0)
    await expect(modal).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(modal).toHaveCount(0)
    if (!touch) {
      await page.setViewportSize({ width: 390, height: 420 })
      await launch.evaluate(node => node.scrollIntoView({ block: 'center' }))
      await click(launch)
      await contained()
      const height = () => popup.evaluate(el => el.clientHeight)
      const before = await height()
      // Move from five weeks in December to six in May (zh-CN).
      for (let i = 0; i < 5; i++) await click(popup.locator('.eu-month-header button').last())
      await expect(popup.locator('.eu-month-header')).toContainText('2027年5月')
      assert(Math.abs(before - await height()) <= 1)
      assert(await popup.evaluate(el => el.scrollHeight <= el.clientHeight + 1))
      await click(popup.locator('.eu-day:not([data-outside-month])').filter({ hasText: /^31$/ }))
      await expect(dates.locator('input[hidden][name=opening]')).toHaveValue('2027-05-31')
    }
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1))
    assert.deepEqual(errors, [])
    return { skin, touch, actions: true, table: true, movingRows, dates: true }
  } finally { await page.close() }
}
