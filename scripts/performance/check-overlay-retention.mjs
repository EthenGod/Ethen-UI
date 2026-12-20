import assert from 'node:assert/strict'
import { chromium, expect } from '@playwright/test'
import { setCalendarDate } from '../collections/calendar-clock.mjs'

// Run outside timing tests. Collecting garbage and inspecting the DOM change
// the very timings we measure in check-component-performance.mjs.
const [base, candidate, count = '12'] = process.argv.slice(2)
assert(base && candidate && Number.isSafeInteger(+count) && +count >= 4,
  'node scripts/performance/check-overlay-retention.mjs BASELINE CANDIDATE [ROUNDS>=4]')
const browser = await chromium.launch({ executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH })
const checkpoints = new Set([2, Math.ceil(+count / 2), +count])

async function run(root, style) {
  const page = await browser.newPage({
    viewport: { width: 1143, height: 1261 }, colorScheme: 'dark', reducedMotion: 'no-preference',
    timezoneId: 'UTC',
  })
  try {
    const url = new URL(root)
    url.hash = style
    url.searchParams.set('mode', 'dark')
    await page.addInitScript(setCalendarDate, '2026-12-19T10:00:00Z')
    // Count repeated PNG work without retaining a reference to any canvas.
    await page.addInitScript(() => {
      const encode = HTMLCanvasElement.prototype.toDataURL
      let encodes = 0
      HTMLCanvasElement.prototype.toDataURL = function (...args) {
        encodes++
        return encode.apply(this, args)
      }
      window.readCanvasEncodes = () => encodes
    })
    await page.goto(url.href)
    const menu = page.getByRole('button', { name: '更多照片操作', exact: true })
    const calendar = page.locator('.eu-date-open')
    const popup = page.locator('.eu-collection-popup')
    await calendar.evaluate(node => node.scrollIntoView({ block: 'center', behavior: 'instant' }))
    await page.evaluate(() => document.fonts.ready)
    await page.waitForTimeout(600)
    const startupEncodes = await page.evaluate(() => window.readCanvasEncodes())
    const cdp = await page.context().newCDPSession(page)
    await cdp.send('DOM.enable')
    const samples = []
    async function close() {
      await page.keyboard.press('Escape')
      await expect(popup).toHaveCount(0)
    }
    for (let round = 1; round <= +count; round++) {
      await menu.press('ArrowDown')
      await expect(page.getByRole('menuitem').first()).toBeFocused()
      await close()
      await calendar.press('Enter')
      await expect(page.locator('.eu-day[data-selected]')).toBeFocused()
      await close()
      if (!checkpoints.has(round)) continue
      // Let pending focus restores, transforms and observer cleanups drain.
      await page.waitForTimeout(500)
      await cdp.send('HeapProfiler.collectGarbage')
      await cdp.send('HeapProfiler.collectGarbage')
      const counters = await cdp.send('Memory.getDOMCounters')
      // Count detached tree roots separately from all live and detached nodes.
      const { detachedNodes } = await cdp.send('DOM.getDetachedDomNodes')
      const encodes = await page.evaluate(() => window.readCanvasEncodes()) - startupEncodes
      samples.push({ round, ...counters, detachedRoots: detachedNodes.length, encodes })
    }
    return samples
  } finally { await page.close() }
}

try {
  const results = {}
  for (const style of ['default', 'glass']) {
    results[style] = { base: await run(base, style), candidate: await run(candidate, style) }
    console.error('completed', style)
  }
  console.log(JSON.stringify({ browser: browser.version(), rounds: +count, results }, null, 2))
} finally { await browser.close() }
