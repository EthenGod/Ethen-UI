import assert from 'node:assert/strict'
import { chromium, firefox, webkit, expect } from '@playwright/test'
import { comparisonArgs } from './benchmark-args.mjs'
import { bundleTable, mountTable, tableOptions } from './consumer-page.mjs'

// Keep transition listeners out of check-table's CPU measurements.
// node scripts/performance/check-bulk-motion.mjs OLD_DIST NEW_DIST [PAIRS] [--engine webkit]
const { baseline, candidate, count, values: { engine } } = comparisonArgs({
  runs: 1, options: { engine: { type: 'string', default: 'chromium' } },
})
const engines = { chromium, firefox, webkit }
assert(Object.hasOwn(engines, engine), 'Use chromium, firefox or webkit')
const versions = { baseline: await bundleTable(baseline), candidate: await bundleTable(candidate) }
const rows = 200
async function measure(browser, files, style) {
  const page = await browser.newPage({ ...tableOptions, viewport: { width: 920, height: 720 } })
  const errors = []
  page.on('pageerror', error => errors.push(error.message))
  try {
    await mountTable(page, files, style, rows)
    const header = page.locator('thead input')
    await header.focus()
    await page.evaluate(() => {
      const body = document.querySelector('tbody')
      // Asking a skipped checkbox for its animations can itself make the
      // browser render it. Count events without reading hidden descendants.
      const far = new Set(Array.from(body.rows).filter(row => row.getBoundingClientRect().top > 3 * innerHeight))
      window.transitions = { farRows: far.size, nearby: 0, distant: 0 }
      body.addEventListener('transitionrun', event => {
        if (!event.target.closest('.eu-row-check')) return
        window.transitions[far.has(event.target.closest('tr')) ? 'distant' : 'nearby']++
      })
    })
    const result = []
    for (const checked of [true, false, true]) {
      await page.keyboard.press('Space')
      await expect(page.locator('tbody input:checked')).toHaveCount(checked ? rows - 1 : 0)
      await expect(header).toBeFocused()
      await expect(page.locator('[data-bulk-offscreen]')).toHaveCount(0)
      await page.waitForTimeout(350)
      result.push(await page.evaluate(() => {
        const sample = { ...window.transitions }
        window.transitions.nearby = window.transitions.distant = 0
        return sample
      }))
    }
    const last = page.locator('tbody input').last()
    await last.focus()
    await expect(last).toBeInViewport()
    await expect(last).toBeChecked()
    const dash = () => last.evaluate(input =>
      parseFloat(getComputedStyle(input.parentElement.querySelector('path')).strokeDashoffset))
    await expect.poll(dash).toBe(0)
    await page.keyboard.press('Space')
    await expect(last).not.toBeChecked()
    await expect(header).toBeChecked({ indeterminate: true })
    await expect.poll(dash).toBeGreaterThan(1)
    assert.deepEqual(errors, [])
    return result
  } finally { await page.close() }
}
const browser = await engines[engine].launch(engine === 'chromium'
  ? { executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH } : {})
try {
  const samples = []
  for (let pair = 0; pair < count; pair++) for (const style of ['default', 'glass']) {
    const sample = { pair, style }
    const sides = Object.entries(versions)
    for (const [side, files] of pair % 2 ? sides.reverse() : sides) {
      sample[side] = await measure(browser, files, style)
    }
    samples.push(sample)
    for (const [i, after] of sample.candidate.entries()) {
      const before = sample.baseline[i]
      assert(after.farRows > 0 && after.farRows === before.farRows, 'Distant row coverage changed')
      assert(after.nearby > 0 && after.nearby === before.nearby, 'Nearby check motion changed')
      assert.equal(after.distant, 0, 'Distant checks should settle immediately')
    }
  }
  console.log(JSON.stringify({ engine, browser: browser.version(), rows, samples }, null, 2))
} finally { await browser.close() }
