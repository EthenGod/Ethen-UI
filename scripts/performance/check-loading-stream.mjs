import assert from 'node:assert/strict'
import { expect } from '@playwright/test'
import { comparisonArgs } from './benchmark-args.mjs'
import { bundleConsumer, compareConsumers, mountConsumer } from './consumer-page.mjs'
import { elapsedMs, rendererProbe } from './renderer-metrics.mjs'

// node scripts/performance/check-loading-stream.mjs OLD_DIST NEW_DIST [PAIRS] [--reads]
const { baseline, candidate, count: pairs, values: { reads } } = comparisonArgs({
  options: { reads: { type: 'boolean', default: false } },
})
const rows = 100
const steps = 24
const versions = {}
for (const [key, dir] of Object.entries({ baseline, candidate })) {
  versions[key] = await bundleConsumer(dir, 'scripts/performance/loading-stream-fixture.tsx')
}

async function run(browser, files, style) {
  const page = await browser.newPage({ viewport: { width: 800, height: 600 }, colorScheme: 'dark' })
  const errors = []
  page.on('pageerror', error => errors.push(error.message))
  try {
    const metrics = await rendererProbe(page)
    await mountConsumer(page, files, style, { rows })
    const list = page.locator('main')
    const albums = list.locator(':scope > div')
    const rates = album => album.evaluate(el => el.getAnimations({ subtree: true })
      .filter(a => a.effect.getTiming().iterations === Infinity).map(a => a.playbackRate))
    await expect(albums).toHaveCount(rows)
    await expect.poll(() => rates(albums.last())).toEqual([0, 0, 0])
    await expect.poll(() => rates(albums.first())).toEqual([1, 1, 1])
    if (reads) await list.evaluate(el => {
      const root = el.closest('.eu-theme, .eu-glass-theme')
      const get = root.getAnimations
      window.scans = { visits: 0, loops: 0 }
      root.getAnimations = function (options) {
        const result = get.call(this, options)
        window.scans.visits++
        window.scans.loops += result.length
        return result
      }
    })
    const before = await metrics()
    await page.evaluate(async n => {
      const frame = () => new Promise(resolve => requestAnimationFrame(() => resolve()))
      for (let i = 0; i < n; i++) {
        await frame()
        window.addAlbum()
      }
      await frame()
      await frame()
    }, steps)
    const after = await metrics()
    const diagnostics = reads && await page.evaluate(() => window.scans)
    await expect(albums).toHaveCount(rows + steps)
    await expect.poll(() => rates(albums.last())).toEqual([0, 0, 0])
    await albums.last().scrollIntoViewIfNeeded()
    await expect.poll(() => rates(albums.last())).toEqual([1, 1, 1])
    await expect.poll(() => rates(albums.first())).toEqual([0, 0, 0])
    assert.deepEqual(errors, [])
    return { append: { ...elapsedMs(before, after), ...diagnostics } }
  } finally { await page.close() }
}
const result = await compareConsumers({ versions, styles: ['default', 'glass'], pairs, isolate: true, run })
console.log(JSON.stringify({ ...result, reads, rows, steps, units: 'Renderer ms. Optional whole-theme scans and returned animation counts.' }, null, 2))
