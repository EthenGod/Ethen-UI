import assert from 'node:assert/strict'
import { expect } from '@playwright/test'
import { comparisonArgs } from './benchmark-args.mjs'
import { bundleConsumer, compareConsumers, mountConsumer, tableOptions } from './consumer-page.mjs'
import { elapsedMs, median, rendererProbe } from './renderer-metrics.mjs'

// node scripts/performance/check-date-edits.mjs OLD_DIST NEW_DIST [PAIRS=5]
// Measure the work of an unrelated controlled input next to the picker or
// inline calendar. Handler-to-layout times are not presentation times.
const { baseline, candidate, count: pairs } = comparisonArgs({ runs: 5 })
const versions = {}
for (const [key, dir] of Object.entries({ baseline, candidate })) {
  versions[key] = await bundleConsumer(dir, 'scripts/performance/date-edit-fixture.tsx')
}

async function measure(browser, files, style, kind) {
  const page = await browser.newPage(tableOptions)
  const errors = []
  page.on('pageerror', error => errors.push(error.message))
  try {
    const metrics = await rendererProbe(page)
    await mountConsumer(page, files, style, { kind })
    const field = page.getByRole('textbox', { name: '草稿' })
    const picker = kind === 'picker'
    const date = page.locator(picker ? '.eu-date-part[data-type=day]' : '.eu-day[data-selected]')
    await expect(date).toHaveText('16')
    await page.evaluate(() => document.fonts.ready)
    await field.focus()
    const warmup = 'abc', text = '0123456789'.repeat(3)
    await page.keyboard.type(warmup)
    await page.waitForTimeout(440)
    const before = await metrics()
    await page.keyboard.type(text)
    await page.waitForTimeout(260)
    const after = await metrics()
    const draft = warmup + text
    await expect(field).toBeFocused()
    await expect(field).toHaveValue(draft)
    await expect(date).toHaveText('16')
    if (picker) {
      await date.press('ArrowUp')
      await page.locator('.eu-date-open > span').click()
      await expect(page.locator('.eu-date-dialog')).toBeVisible()
    } else {
      await page.locator('.eu-day').filter({ hasText: /^17$/ }).click()
    }
    const { changes, openings, durations } = await page.evaluate(() => window.stats)
    assert.deepEqual(changes, [[draft, '2026-04-17']])
    assert.deepEqual(openings, picker ? [[draft, true]] : [])
    assert.equal(durations.length, draft.length)
    assert.deepEqual(errors, [])
    const times = durations.slice(warmup.length)
    return { ...elapsedMs(before, after), medianCommitMs: median(times), totalCommitMs: times.reduce((a, b) => a + b) }
  } finally { await page.close() }
}

async function run(browser, files, style) {
  return {
    picker: await measure(browser, files, style, 'picker'),
    calendar: await measure(browser, files, style, 'calendar'),
  }
}
const result = await compareConsumers({ versions, styles: ['default', 'glass'], pairs, isolate: true, run })
console.log(JSON.stringify({ ...result, units: 'renderer and input-to-layout ms, 30 keystrokes after 3 warmup' }, null, 2))
