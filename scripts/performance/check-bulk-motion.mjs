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

// Pause two opposing rows at the crossing. The later DOM row is entirely
// transparent but used to catch the click intended for the visible one.
async function checkCrossing(browser, style) {
  const page = await browser.newPage(tableOptions)
  try {
    await mountTable(page, versions.candidate, style, 2)
    const point = await page.locator('table').evaluate(async table => {
      table.querySelector('th[aria-sort] button').click()
      await new Promise(resolve => queueMicrotask(resolve))
      const [visible, hidden] = table.tBodies[0].rows
      for (const move of [...visible.getAnimations(), ...hidden.getAnimations()]) {
        move.pause()
        move.currentTime = 110
      }
      // Cell renderers may explicitly opt in to pointer events. Keep the
      // focused checkbox reachable by keyboard, but let the visible row win.
      const control = hidden.querySelector('input')
      control.style.pointerEvents = 'auto'
      control.focus({ preventScroll: true })
      const box = visible.querySelector('input').getBoundingClientRect()
      return { x: box.left + box.width / 2, y: box.top + box.height / 2,
        visible: Number(getComputedStyle(visible).opacity), hidden: Number(getComputedStyle(hidden).opacity) }
    })
    assert(point.visible > .98 && point.hidden < .02, 'Did not sample the crossing')
    await expect(page.getByLabel('选择影集 0')).toBeFocused()
    await page.mouse.click(point.x, point.y)
    await expect(page.getByLabel('选择影集 1')).toBeChecked()
    await expect(page.getByLabel('选择影集 0')).not.toBeChecked()
  } finally { await page.close() }
}

async function measure(browser, files, style) {
  const page = await browser.newPage({ ...tableOptions, viewport: { width: 920, height: 720 } })
  const errors = []
  page.on('pageerror', error => errors.push(error.message))
  try {
    await mountTable(page, files, style, rows)
    const header = page.locator('thead input')
    await header.focus()
    // Let content-visibility resolve the initial checkbox window before
    // counting. Otherwise a late first paint can suppress the first sweep.
    await page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done))))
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
  for (const style of ['default', 'glass']) await checkCrossing(browser, style)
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
      assert(after.nearby > 0 && after.nearby === before.nearby,
        'Nearby check motion changed: ' + JSON.stringify({ engine, pair, style, i, before, after }))
      assert.equal(after.distant, 0, 'Distant checks should settle immediately')
    }
  }
  console.log(JSON.stringify({ engine, browser: browser.version(), rows, samples }, null, 2))
} finally { await browser.close() }
