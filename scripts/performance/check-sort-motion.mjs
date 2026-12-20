import assert from 'node:assert/strict'
import { chromium, expect } from '@playwright/test'
import { median } from './renderer-metrics.mjs'
import { sortPaint } from './sort-paint.mjs'
import { installSortProbe } from './sort-response.mjs'
import { bundleTable, mountTable, tableOptions } from './table-page.mjs'

// node scripts/performance/check-sort-motion.mjs OLD_DIST NEW_DIST [PAIRS=5] [ROWS=1000] [STYLE=glass] [--paint]
const [baseline, candidate, pairs = '5', rows = '1000', style = 'glass', option] = process.argv.slice(2)
assert(!option || option === '--paint')
const paint = option === '--paint'
assert(baseline && candidate && Number.isInteger(+pairs) && +pairs > 0 && Number.isInteger(+rows) && +rows > 2)
assert(['default', 'glass'].includes(style))
const versions = { baseline: await bundleTable(baseline), candidate: await bundleTable(candidate) }
let version
async function run(files) {
  const browser = await chromium.launch({ executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH })
  try {
    version = browser.version()
    const page = await browser.newPage(tableOptions)
    await mountTable(page, files, style, rows)
    const first = page.locator('tbody input').first()
    await first.focus()
    await page.waitForTimeout(500)
    await page.keyboard.press('Space')
    await page.waitForTimeout(420)
    for (let step = 0; step < 6; step++) await page.keyboard.press('Space')
    await page.waitForTimeout(420)
    await expect(first).toBeChecked()
    const heading = page.getByRole('button', { name: '张数' })
    await heading.focus()
    if (paint) {
      await page.waitForTimeout(250)
      const settled = await sortPaint(page)
      await expect(page.locator('tbody input').last()).toBeChecked()
      await expect(page.locator('th[aria-sort]')).toHaveAttribute('aria-sort', 'descending')
      return { settled }
    }
    await page.evaluate(installSortProbe)
    await page.waitForTimeout(250)
    // Both measured key presses request the same descending order. Start
    // a return trip before the second one, without pausing the motion.
    await page.keyboard.press('Enter')
    await page.waitForTimeout(650)
    await page.waitForFunction(() => window.sortProbe.settled())
    await expect(page.locator('tbody input').last()).toBeChecked()
    await page.keyboard.press('Enter')
    await page.waitForFunction(() => window.sortProbe.progress() !== 0)
    await page.keyboard.press('Enter')
    await page.waitForTimeout(650)
    await page.waitForFunction(() => window.sortProbe.settled())
    await expect(page.locator('tbody input').last()).toBeChecked()
    await expect(page.locator('th[aria-sort]')).toHaveAttribute('aria-sort', 'descending')
    const [settled, back, interrupted] = await page.evaluate(() => window.sortProbe.results())
    for (const sample of [settled, back, interrupted]) {
      assert(sample.moves && sample.animations && sample.readsAfter && sample.callbackMs >= sample.updateMs,
        'Missing sort markers ' + JSON.stringify(sample))
    }
    assert(settled.progress === null && back.progress === null, 'Expected the first two sorts to start at rest ' + JSON.stringify([settled, back]))
    return { settled, interrupted, inFlight: interrupted.progress > 0 && interrupted.progress < 1 }
  } finally { await browser.close() }
}
const results = []
for (let pair = 0; pair < +pairs; pair++) {
  const row = { pair }
  const sides = Object.entries(versions)
  for (const [side, files] of pair % 2 ? sides.reverse() : sides) row[side] = await run(files)
  results.push(row)
  console.error('completed', pair + 1, style, paint ? 'paint' : [row.baseline.inFlight, row.candidate.inFlight])
}
const medians = {}
for (const scenario of paint ? ['settled'] : ['settled', 'interrupted']) {
  const samples = results.filter(row => scenario === 'settled' || row.baseline.inFlight && row.candidate.inFlight)
  const summary = medians[scenario] = { pairs: samples.length }
  for (const side of Object.keys(versions)) {
    summary[side] = {}
    for (const name of Object.keys(results[0][side][scenario])) {
      if (name === 'strip') continue
      const values = samples.map(row => row[side][scenario][name]).filter(Number.isFinite)
      summary[side][name] = values.length ? median(values) : null
      if (name === 'eventMs') summary[side].events = values.length
      if (name === 'firstMotionMs') summary[side].withMotion = values.length
    }
  }
}
console.log(JSON.stringify({ browser: version, style, rows: +rows, medians, results }, null, 2))
assert(paint || medians.interrupted.pairs, 'No paired in-flight sorts. Inspect progress and retry on a responsive machine.')
