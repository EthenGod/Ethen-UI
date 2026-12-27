import assert from 'node:assert/strict'
import { expect } from '@playwright/test'
import { comparisonArgs } from './benchmark-args.mjs'
import { compareConsumers } from './consumer-page.mjs'
import { elapsedMs, median, rendererProbe, traceStyles } from './renderer-metrics.mjs'

// Real viewport updates with one rendering opportunity between reversals.
// node scripts/performance/check-gallery-resize.mjs OLD_URL NEW_URL [PAIRS] [--trace]
const { baseline, candidate, count: pairs, values: { trace } } = comparisonArgs({
  options: { trace: { type: 'boolean', default: false } },
})
const widths = [1160, 1118, 1074, 1040, 1124, 1090, 1149, 1060, 980, 1108, 1150, 1226]
const frame = () => new Promise(done => requestAnimationFrame(() => done()))

async function run(browser, root, style) {
  const page = await browser.newPage({ viewport: { width: 1226, height: 1050 }, reducedMotion: 'no-preference', colorScheme: 'dark' })
  try {
    const probe = await rendererProbe(page)
    const url = new URL(root)
    url.hash = style
    url.searchParams.set('mode', 'dark')
    await page.goto(url.href)
    const grid = page.locator('.eu-suite-grid')
    const usage = grid.getByRole('article').first().getByRole('button', { name: /最小用法/ })
    await usage.evaluate(node => node.scrollIntoView({ block: 'center', behavior: 'instant' }))
    await usage.focus()
    await page.evaluate(() => document.fonts.ready)
    await page.waitForTimeout(650)
    const marker = await page.evaluateHandle(() => {
      const result = { times: [], widths: [], live: false, id: 0 }
      function sample() {
        result.times.push(performance.now())
        result.widths.push(innerWidth)
        result.live ||= document.getAnimations().some(animation => animation.id === 'eu-responsive-reflow')
        result.id = requestAnimationFrame(sample)
      }
      result.id = requestAnimationFrame(sample)
      return result
    })
    const finish = trace ? await traceStyles(page) : null
    const before = await probe()
    for (const width of widths) {
      await page.setViewportSize({ width, height: 1050 })
      await page.evaluate(frame)
    }
    await page.evaluate(frame)
    const { times, widths: observed, live } = await marker.evaluate(result => {
      cancelAnimationFrame(result.id)
      return result
    })
    await marker.dispose()
    await page.waitForTimeout(650)
    const after = await probe()
    const counts = await finish?.()
    const gaps = times.slice(1).map((t, index) => t - times[index])
    assert(live && gaps.length, style + ' did not animate a reversal')
    assert.deepEqual(observed.filter((w, i) => w !== observed[i - 1] && (i || w !== 1226)), widths)
    await expect(usage).toBeFocused()
    assert(await grid.evaluate(node => getComputedStyle(node).gridTemplateColumns.split(' ').length === 3 &&
      document.documentElement.scrollWidth <= innerWidth + 1 && !document.getAnimations().some(a => a.id === 'eu-responsive-reflow')))
    assert.deepEqual(await page.pageErrors(), [])
    return { resize: counts ?? { ...elapsedMs(before, after), callbacks: times.length, medianGap: median(gaps), longestGap: Math.max(...gaps) } }
  } finally { await page.close() }
}
const result = await compareConsumers({ versions: { baseline, candidate }, pairs, styles: ['default', 'glass'], isolate: true, run })
console.log(JSON.stringify({ ...result, widths, trace,
  units: trace ? 'Style update counts through 650 ms settle' : 'renderer ms including 650 ms settle. Callback gaps in ms during resize include automation, not GPU or presentation.' }, null, 2))
