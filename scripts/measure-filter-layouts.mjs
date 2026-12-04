import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { chromium, expect } from '@playwright/test'

const [beforePath, afterPath, output] = process.argv.slice(2)
assert(beforePath && afterPath && output, 'Usage: node scripts/measure-filter-layouts.mjs <before checkout> <after checkout> <report.json>')
mkdirSync(dirname(resolve(output)), { recursive: true })
const sha = bytes => createHash('sha256').update(bytes).digest('hex')
const times = Array.from({ length: 41 }, (_, index) => index * 4)
const builds = Object.entries({ before: beforePath, after: afterPath }).map(([version, checkout]) => {
  const dir = resolve(checkout, 'out')
  const record = JSON.parse(readFileSync(join(dir, '.vite/ethen-build.json'), 'utf8'))
  assert(record.revision && sha(readFileSync(join(dir, 'index.html'))) === record.entry, 'A matching recorded build is required')
  const file = join(dir, 'Ethen-UI-Preview.html')
  return { version, url: pathToFileURL(file).href, revision: record.revision, entrySha256: record.entry, offlineSha256: sha(readFileSync(file)) }
})
const report = {
  builds: builds.map(({ url, ...identity }) => identity),
  viewport: { width: 1226, height: 1200 }, deviceScaleFactor: 1, query: '输入', targetFieldTop: 230, times,
  method: 'Fresh Chromium process per round and isolated page per case. Enter from the built offline gallery. Pause the real 160ms card movement and wait for other finite animations and fonts to settle. Pause Chromium virtual time. Read the 0ms card geometry once outside the counter interval. Take CDP Performance.getMetrics A, set the paused animation currentTime to each listed time and perform one getBoundingClientRect per time in one synchronous Runtime.evaluate, then take CDP Performance.getMetrics B. The measured first read repeats 0ms; the final read is at 160ms. No snapshot, screenshot or post-settle read between the final read and B.',
  runs: [], summaries: [],
}
const save = () => writeFileSync(output, JSON.stringify(report, null, 2) + '\n')

async function evaluate(session, expression) {
  const result = await session.send('Runtime.evaluate', { expression, returnByValue: true })
  assert(!result.exceptionDetails, result.exceptionDetails?.exception?.description)
  return result.result.value
}
async function layoutCount(session) {
  const { metrics } = await session.send('Performance.getMetrics')
  const metric = metrics.find(({ name }) => name === 'LayoutCount')
  assert(metric, 'LayoutCount is unavailable')
  return metric.value
}
async function sample(browser, build, skin, round) {
  const mode = skin === 'glass' ? 'dark' : 'light'
  const page = await browser.newPage({ viewport: report.viewport, deviceScaleFactor: 1, colorScheme: mode, reducedMotion: 'no-preference' })
  try {
    await page.goto(build.url + '?mode=' + mode + '#' + skin)
    await expect(page.locator('.eu-suite-grid[data-library="' + skin + '"]')).toBeVisible()
    await page.evaluate(() => document.fonts.ready)
    const field = page.getByLabel('搜索组件', { exact: true })
    await field.focus()
    await field.evaluate((el, y) => scrollBy({ top: el.getBoundingClientRect().top - y, behavior: 'instant' }), report.targetFieldTop)
    const card = page.locator('[data-component="' + (skin === 'glass' ? 'glass-fields' : 'fields') + '"]')
    await card.evaluate(el => {
      const observer = new MutationObserver(() => {
        const motion = el.getAnimations().find(a => a.effect.getKeyframes().some(f =>
          f.left != null || f.translate != null || f.transform?.startsWith('translate(')))
        if (!motion) return
        observer.disconnect()
        motion.pause()
        motion.currentTime = 0
        window.filterMeasurement = { card: el, motion }
      })
      observer.observe(el.parentElement, { childList: true, attributes: true, subtree: true })
    })
    await field.fill(report.query)
    await expect(page.locator('[data-component]')).toHaveCount(1)
    await page.waitForFunction(() => {
      const motion = window.filterMeasurement?.motion
      if (motion?.playState !== 'paused' || motion.pending || document.fonts.status !== 'loaded') return false
      return !document.getAnimations().some(a => a !== motion && (a.pending || a.playState === 'running') &&
        Number.isFinite(a.effect?.getComputedTiming().endTime))
    }, undefined, { timeout: 30000 })
    const session = await page.context().newCDPSession(page)
    await session.send('Performance.enable')
    await session.send('Emulation.setVirtualTimePolicy', { policy: 'pause' })
    const initial = await evaluate(session, `(() => {
      const { card, motion } = window.filterMeasurement
      motion.currentTime = 0
      const r = card.getBoundingClientRect()
      return { x: r.x, y: r.y, duration: motion.effect.getTiming().duration,
        properties: Object.keys(motion.effect.getKeyframes()[0]).filter(k => ['left','top','translate','transform'].includes(k)) }
    })()`)
    assert.equal(initial.duration, 160)
    const start = await layoutCount(session)
    const frames = await evaluate(session, `(() => {
      const { card, motion } = window.filterMeasurement
      return ${JSON.stringify(times)}.map(time => {
        motion.currentTime = time
        const { x, y } = card.getBoundingClientRect()
        return [time, x, y]
      })
    })()`)
    const end = await layoutCount(session)
    assert.equal(frames.length, 41)
    assert.equal(frames[0][1], initial.x)
    assert.equal(frames[0][2], initial.y)
    assert(Math.abs(frames.at(-1)[1] - initial.x) > 300, 'Expected the field card to travel from column two to one')
    return { round, version: build.version, skin, mode, initial, start, end, delta: end - start, frames }
  } finally {
    await page.close()
  }
}

for (let round = 1; round <= 5; round++) {
  const browser = await chromium.launch({ executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH,
    ignoreDefaultArgs: ['--hide-scrollbars'] })
  report.browser = browser.version()
  try {
    const orderedBuilds = round % 2 ? builds : [...builds].reverse()
    const skins = round % 2 ? ['default', 'glass'] : ['glass', 'default']
    for (const build of orderedBuilds) for (const skin of skins) {
      const result = await sample(browser, build, skin, round)
      report.runs.push(result)
      save()
      console.log([round, build.version, skin, result.start, result.end, result.delta].join(' '))
    }
  } finally { await browser.close() }
}
for (const skin of ['default', 'glass']) for (const build of builds) {
  const group = report.runs.filter(run => run.skin === skin && run.version === build.version)
  const deltas = group.map(run => run.delta)
  const sorted = [...deltas].sort((a, b) => a - b)
  assert.equal(sorted.length, 5)
  report.summaries.push({ skin, version: build.version, deltas, min: sorted[0], max: sorted.at(-1), median: sorted[2] })
}
save()
console.log(JSON.stringify(report.summaries))
