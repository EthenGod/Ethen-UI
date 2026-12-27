import assert from 'node:assert/strict'
import { expect } from '@playwright/test'
import { tableArgs } from './benchmark-args.mjs'
import { bundleTable, compareConsumers, mountTable, tableOptions } from './consumer-page.mjs'
import { elapsedMs, median, rendererProbe } from './renderer-metrics.mjs'

// Compare compiled public entry points with identical application code, React
// and Chromium. No fixture, counters or dependencies are added to the gallery.
// node scripts/performance/check-table.mjs OLD_DIST NEW_DIST [PAIRS=5] [ROWS=1000] [--style glass] [--fresh-browser] [--bulk|--edit [--outer-theme] [--off-page]] [--refresh rows|columns]
const { baseline, candidate, pairs, rows, style, values } = tableArgs('renderer')
const styles = style === undefined ? ['default', 'glass'] : [style]
const isolate = values['fresh-browser']
const offPage = values['off-page'] ? 10_000 : 0
const versions = { baseline: await bundleTable(baseline), candidate: await bundleTable(candidate) }

// Measure from the controlled callback to the parent layout effect after
// React commits the table, independent of runner waits and frame cadence.
function commitTimes(samples) {
  return { medianCommitMs: median(samples), totalCommitMs: samples.reduce((a, b) => a + b, 0) }
}
async function run(browser, files, style) {
  const page = await browser.newPage(tableOptions)
  try {
    const metrics = await rendererProbe(page)
    await mountTable(page, files, style, rows, {
      refresh: values.refresh, edit: values.edit, offPage, outerTheme: values['outer-theme'],
    })
    const checkbox = page.locator(values.bulk ? 'thead input' : 'tbody input').first()
    const field = page.getByRole('textbox', { name: '草稿' })
    if (values.edit) await field.focus()
    else await checkbox.focus()
    await page.waitForTimeout(500)
    const sample = async action => {
      const start = await page.evaluate(() => window.stats)
      const before = await metrics()
      await action()
      await page.waitForTimeout(values.bulk ? 600 : 420)
      const after = await metrics()
      const end = await page.evaluate(() => window.stats)
      const selection = end.selectionDurations.slice(start.selectionDurations.length)
      assert.equal(selection.length, end.changes - start.changes, 'each selection must commit')
      return {
        ...elapsedMs(before, after),
        ...(selection.length ? commitTimes(selection) : {}),
        renders: end.renders - start.renders, comparisons: end.comparisons - start.comparisons,
      }
    }
    if (values.edit) {
      const text = '0123456789'.repeat(3)
      await expect(checkbox).toBeChecked()
      const edit = await sample(() => page.keyboard.type(text))
      await expect(field).toBeFocused()
      await expect(field).toHaveValue(text)
      await expect(checkbox).toBeChecked()
      await checkbox.press('Space')
      await expect(checkbox).not.toBeChecked()
      const stats = await page.evaluate(() => window.stats)
      assert.equal(stats.changes, 1)
      assert.equal(stats.keptOffPage, offPage)
      assert.equal(stats.draft, text, 'a memoized row must call the latest handler')
      assert.equal(stats.durations.length, text.length)
      assert.deepEqual(await page.pageErrors(), [])
      return { edit: { ...edit, ...commitTimes(stats.durations) } }
    }
    if (values.bulk) {
      const actions = ['selectAll', 'clearAll', 'reselectAll']
      const results = {}
      const disabled = page.locator('tbody input:disabled')
      await expect(disabled).toHaveCount(1)
      for (const [index, action] of actions.entries()) {
        results[action] = await sample(() => page.keyboard.press('Space'))
        const checked = action !== 'clearAll'
        const expected = checked ? rows - 1 : 0
        await expect(checkbox).toBeFocused()
        await expect(checkbox).toBeChecked({ checked })
        await expect(page.locator('tbody tr[data-selected]')).toHaveCount(expected)
        await expect(page.locator('tbody input:checked')).toHaveCount(expected)
        await expect(disabled).not.toBeChecked()
        assert.equal(await page.evaluate(() => window.stats.changes), index + 1)
      }
      assert.deepEqual(await page.pageErrors(), [])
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
    assert.deepEqual(await page.pageErrors(), [])
    return { select, repeat, sort }
  } finally { await page.close() }
}
const result = await compareConsumers({ versions, styles, pairs, isolate, run })
console.log(JSON.stringify({ ...result, rows, offPage, refresh: values.refresh, outerTheme: values['outer-theme'],
  units: 'renderer ms, controlled callback to parent layout effect ms, and callback counts',
  workload: values.edit ? '30 keystrokes in a sibling controlled field' :
    values.bulk ? 'each action = one header toggle' : 'repeat = six toggles' }, null, 2))
