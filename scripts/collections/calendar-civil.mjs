import assert from 'node:assert/strict'
import { expect } from '@playwright/test'
import { setCalendarDate } from './calendar-clock.mjs'

// Samoa went directly from Dec 29 to Dec 31 in 2011. Calendar values
// are civil dates, including days with no corresponding local instant.
export async function checkCivilDates(browser, base, skin) {
  const page = await browser.newPage({ timezoneId: 'Pacific/Apia', reducedMotion: 'reduce' })
  const errors = []
  page.on('pageerror', error => errors.push(error.message))
  try {
    // Locally Dec 31, while UTC still shows Dec 30.
    await page.addInitScript(setCalendarDate, '2011-12-30T16:01:00Z')
    await page.goto(base + '#' + skin)
    const dates = page.locator('[data-component="' + (skin === 'glass' ? 'glass-dates' : 'dates') + '"]')
    const input = dates.locator('input[hidden][name=opening]')
    const launch = dates.locator('.eu-date-open svg')
    const days = page.locator('.eu-day:not([data-outside-month])')
    const today = page.locator('.eu-day[data-today]')
    const selected = page.locator('.eu-day[data-selected]')
    await expect(input).toHaveValue('2011-12-31')
    await launch.click()
    await expect(selected).toHaveText('31')
    await expect(today).toHaveText('31')
    await selected.press('ArrowLeft')
    const day = days.nth(29)
    await expect(day).toBeFocused()
    await expect(day).toHaveText('30')
    await expect(day).toHaveAccessibleName(/2011年12月30日/)
    await page.keyboard.press('Enter')
    await expect(input).toHaveValue('2011-12-30')
    await expect(page.locator('[aria-live]').filter({ hasText: /2011年12月30日/ }).first()).toBeAttached()
    await launch.click()
    await expect(today).toHaveText('31')
    await expect(selected).toHaveText('30')
    await selected.click()
    await expect(days).toHaveCount(0)
    await launch.click()
    await days.nth(28).click()
    await expect(input).toHaveValue('2011-12-29')
    assert.deepEqual(errors, [])
    return { skin, date: '2011-12-30' }
  } finally { await page.close() }
}
