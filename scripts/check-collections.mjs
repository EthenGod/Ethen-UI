import assert from 'node:assert/strict'
import { expect } from '@playwright/test'
import { setCalendarDate } from './collections/calendar-clock.mjs'
import { checkActionMenu } from './collections/menu.mjs'
import { checkDataTable } from './collections/table.mjs'
import { checkDates } from './collections/dates.mjs'

export async function checkCollections(browser, base, skin, touch = false) {
  const page = await browser.newPage({ viewport: touch ? { width: 320, height: 640 } : { width: 1189, height: 950 },
    timezoneId: 'Asia/Shanghai', hasTouch: touch, reducedMotion: touch ? 'reduce' : 'no-preference' })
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
    // Local midnight has passed in Shanghai, not UTC.
    await page.addInitScript(setCalendarDate, '2026-12-17T17:00:00Z')
    await page.goto(base + '?mode=' + (touch ? 'light' : 'dark') + '#' + skin)
    const more = card('menu').getByRole('button', { name: '更多照片操作' })
    await more.waitFor()
    await page.evaluate(() => document.fonts.ready)
    if (skin === 'default') {
      // Measure visible faces, not the extended hit areas or status halo.
      const corners = await page.locator('.eu-show-profile-card').evaluate(card => {
        const box = card.getBoundingClientRect()
        return [
          ['.eu-show-profile-avatar', 'top', 'left'],
          ['.eu-show-profile-online', 'top', 'right'],
          ['.eu-show-profile-tag', 'bottom', 'left'],
          ['.card__footer button', 'bottom', 'right'],
        ].map(([selector, y, x]) => {
          const face = card.querySelector(selector).getBoundingClientRect()
          return [selector, Math.abs(box[y] - face[y]), Math.abs(box[x] - face[x])]
        })
      })
      for (const [, a, b] of corners) {
        assert(Math.abs(a - b) < .5 && Math.abs(b - corners[0][2]) < .5, JSON.stringify(corners))
      }
    }
    const context = { page, skin, touch, card, click, popup, contained }
    await checkActionMenu({ ...context, more })
    const movingRows = await checkDataTable(context)
    await checkDates(context)
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1))
    assert.deepEqual(errors, [])
    return { skin, touch, actions: true, table: true, movingRows, dates: true }
  } finally { await page.close() }
}
