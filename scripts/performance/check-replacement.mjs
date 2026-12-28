import assert from 'node:assert/strict'
import { chromium, expect } from '@playwright/test'
import { comparisonArgs } from './benchmark-args.mjs'
import { bundleConsumer, mountConsumer, tableOptions } from './consumer-page.mjs'

// Run separately from timing. Replace the host contents while controls
// have active CSS transitions, then count only detached nodes we created.
const { baseline, candidate, count } = comparisonArgs({ runs: 6, minimum: 2 })
const versions = {}
for (const [version, dir] of Object.entries({ baseline, candidate })) {
  versions[version] = await bundleConsumer(dir, 'scripts/performance/replace-fixture.tsx')
}
const browser = await chromium.launch({ executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH })
const selectors = {
  rows: 'tbody tr', table: 'table', field: '[role=spinbutton]', button: 'button:not(#next)', menu: 'button:not(#next)',
}

async function retainedTargets(page, cdp) {
  await cdp.send('HeapProfiler.collectGarbage')
  await cdp.send('HeapProfiler.collectGarbage')
  return page.evaluate(() => {
    const live = window.targets.map(ref => ref.deref()).filter(Boolean)
    if (live.some(node => node.isConnected)) throw new Error('Host did not replace the selected nodes')
    return live.length
  })
}

async function run(files, style, kind) {
  const page = await browser.newPage({ ...tableOptions, reducedMotion: 'no-preference' })
  const errors = []
  page.on('pageerror', error => errors.push(error.message))
  try {
    const cdp = await page.context().newCDPSession(page)
    await mountConsumer(page, files, style, { kind })
    const nodes = page.locator(selectors[kind])
    await expect(nodes).toHaveCount(kind === 'rows' ? 40 : kind === 'field' ? 3 : 1)
    await page.evaluate(async () => {
      window.targets = []
      await document.fonts.ready
    })
    const table = kind === 'rows' || kind === 'table'
    const held = kind === 'button' || kind === 'field'
    const samples = []
    for (let round = 1; round <= count; round++) {
      await nodes.evaluateAll(elements => { window.targets.push(...elements.map(el => new WeakRef(el))) })
      if (table) {
        const select = page.locator('thead input')
        await select.press('Space')
        assert(await select.isChecked(), 'All rows must be selected before replacing the page')
      } else {
        await page.mouse.move(600, 200)
        await nodes.last().hover()
        if (held) await page.mouse.down()
      }
      // A host update must not release the held pointer or steal focus
      // before the old controls unmount.
      await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(() => {
        document.getElementById('next').click()
        resolve()
      }))))
      await expect(page.locator('output')).toHaveText(String(round))
      if (held) await page.mouse.up()
      if (round !== count && round !== Math.ceil(count / 2)) continue
      // Let React's last editable target move to the new page too.
      if (kind === 'field') await nodes.last().focus()
      // React Aria prunes disconnected transition targets on the next frame.
      // On a busy renderer the timer can expire before even that frame runs.
      await page.evaluate(() => {
        window.cleanupFrames = 0
        requestAnimationFrame(() => {
          window.cleanupFrames++
          requestAnimationFrame(() => { window.cleanupFrames++ })
        })
      })
      await page.waitForTimeout(500)
      const cleanupFrames = await page.evaluate(() => window.cleanupFrames)
      const initial = await retainedTargets(page, cdp)
      let retained = initial
      // Preserve the timer sample. Only finish an incomplete frame checkpoint,
      // without another host update, scroll, or interaction.
      if (initial && cleanupFrames < 2) {
        await page.waitForFunction(() => window.cleanupFrames === 2)
        retained = await retainedTargets(page, cdp)
      }
      samples.push({ round, cleanupFrames, initial, retained, ...await cdp.send('Memory.getDOMCounters') })
    }
    assert.deepEqual(errors, [])
    return samples
  } finally { await page.close() }
}

try {
  const results = []
  for (const style of ['default', 'glass']) {
    for (const kind of Object.keys(selectors)) {
      for (const [version, files] of Object.entries(versions)) {
        const samples = await run(files, style, kind)
        console.error(style, kind, version, samples.map(sample => sample.retained))
        results.push({ style, kind, version, samples })
      }
    }
  }
  console.log(JSON.stringify({ browser: browser.version(), count, results }, null, 2))
  assert(results.every(item => item.version === 'baseline' || item.samples.every(s => !s.retained)),
    'Detached controls retained by the candidate')
} finally { await browser.close() }
