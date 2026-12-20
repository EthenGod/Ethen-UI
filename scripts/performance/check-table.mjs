import assert from 'node:assert/strict'
import { parseArgs } from 'node:util'
import { chromium, expect } from '@playwright/test'
import { bundleTable, mountTable, tableOptions } from './table-page.mjs'
import { elapsedMs, median, rendererProbe } from './renderer-metrics.mjs'

// Compare compiled public entry points with identical application code, React
// and Chromium. No fixture, counters or dependencies are added to the gallery.
// node scripts/performance/check-table.mjs OLD_DIST NEW_DIST [PAIRS=5] [ROWS=1000] [--style glass] [--fresh-browser] [--bulk] [--refresh rows|columns]
const { positionals, values } = parseArgs({
  allowPositionals: true,
  options: {
    style: { type: 'string' },
    'fresh-browser': { type: 'boolean', default: false },
    bulk: { type: 'boolean', default: false },
    refresh: { type: 'string', default: 'stable' },
  },
})
const [baseline, candidate, pairs = '5', rows = '1000'] = positionals
const styles = values.style === undefined ? ['default', 'glass'] : [values.style]
assert(styles.every(style => style === 'glass' || style === 'default'), 'Choose --style glass or --style default')
assert(['stable', 'rows', 'columns'].includes(values.refresh), 'Choose --refresh stable, rows or columns')
const isolate = values['fresh-browser']
const actions = values.bulk ? ['selectAll', 'clearAll', 'reselectAll'] : ['select', 'repeat', 'sort']
assert(baseline && candidate && Number.isInteger(+pairs) && +pairs > 0 && Number.isInteger(+rows) && +rows > 2)
const versions = { baseline: await bundleTable(baseline), candidate: await bundleTable(candidate) }
const launch = () => chromium.launch({ executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH })
const shared = isolate ? null : await launch()
let version
async function run(browser, files, style) {
  const page = await browser.newPage(tableOptions)
  try {
    const metrics = await rendererProbe(page)
    await mountTable(page, files, style, rows, values.refresh)
    const checkbox = page.locator(values.bulk ? 'thead input' : 'tbody input').first()
    await checkbox.focus()
    await page.waitForTimeout(500)
    const sample = async action => {
      const start = await page.evaluate(() => window.stats)
      const before = await metrics()
      await action()
      await page.waitForTimeout(values.bulk ? 600 : 420)
      const after = await metrics()
      const end = await page.evaluate(() => window.stats)
      return {
        ...elapsedMs(before, after),
        renders: end.renders - start.renders, comparisons: end.comparisons - start.comparisons,
      }
    }
    if (values.bulk) {
      const results = {}
      const disabled = page.locator('tbody input:disabled')
      await expect(disabled).toHaveCount(1)
      for (const [index, action] of actions.entries()) {
        results[action] = await sample(() => page.keyboard.press('Space'))
        const checked = action !== 'clearAll'
        const expected = checked ? Number(rows) - 1 : 0
        await expect(checkbox).toBeFocused()
        await expect(checkbox).toBeChecked({ checked })
        await expect(page.locator('tbody tr[data-selected]')).toHaveCount(expected)
        await expect(page.locator('tbody input:checked')).toHaveCount(expected)
        await expect(disabled).not.toBeChecked()
        assert.equal(await page.evaluate(() => window.stats.changes), index + 1)
      }
      return results
    }
    const select = await sample(() => page.keyboard.press('Space'))
    await expect(checkbox).toBeChecked()
    // Measure repeat input separately. A first keyboard activation may
    // create a glass texture that later selections can reuse.
    const repeat = await sample(async () => {
      for (let step = 0; step < 6; step++) await page.keyboard.press('Space')
    })
    await expect(checkbox).toBeChecked()
    assert.equal(await page.evaluate(() => window.stats.changes), 7)
    // Resolve and focus the heading before timing, just like the checkbox.
    // Accessibility-name lookup across a large table is runner overhead.
    await page.getByRole('button', { name: '张数' }).focus()
    await page.waitForTimeout(250)
    const sort = await sample(() => page.keyboard.press('Enter'))
    await expect(page.locator('tbody input').last()).toBeChecked()
    await expect(page.locator('thead input')).toBeChecked({ indeterminate: true })
    await expect(page.getByLabel('选择影集 2', { exact: true })).toBeDisabled()
    return { select, repeat, sort }
  } finally { await page.close() }
}
try {
  const results = []
  for (let pair = 0; pair < +pairs; pair++) for (const style of styles) {
    const row = { pair, style }
    const sides = Object.entries(versions)
    // A fresh process for each side separates warm-browser effects from
    // changes in the fixture. Browser launch remains outside measured work.
    for (const [side, files] of pair % 2 ? sides.reverse() : sides) {
      const browser = shared ?? await launch()
      try {
        version = browser.version()
        row[side] = await run(browser, files, style)
      } finally {
        if (!shared) await browser.close()
      }
    }
    results.push(row)
    console.error('completed', pair + 1, style)
  }
  const medians = {}
  for (const style of styles) {
    const samples = results.filter(row => row.style === style)
    medians[style] = {}
    for (const action of actions) {
      const stats = medians[style][action] = {}
      for (const side of Object.keys(versions)) {
        stats[side] = Object.fromEntries(Object.keys(samples[0][side][action]).map(name =>
          [name, median(samples.map(row => row[side][action][name]))]))
      }
    }
  }
  console.log(JSON.stringify({ browser: version, freshBrowser: isolate, pairs: +pairs, rows: +rows, refresh: values.refresh,
    units: values.bulk ? 'renderer ms and callback counts, each action = one header toggle' :
      'renderer ms and callback counts, repeat = six toggles', medians, results }, null, 2))
} finally { await shared?.close() }
