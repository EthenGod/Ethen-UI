import assert from 'node:assert/strict'
import { chromium, expect } from '@playwright/test'
import { comparisonArgs } from './benchmark-args.mjs'
import { setCalendarDate } from '../collections/calendar-clock.mjs'

// Run outside timing tests. Collecting garbage and inspecting the DOM change
// the very timings we measure in check-component-performance.mjs.
const { baseline: base, candidate, count, values } = comparisonArgs({
  runs: 12, minimum: 4, options: {
    switch: { type: 'boolean', default: false }, hover: { type: 'boolean', default: false },
  },
})
assert(!values.hover || !values.switch, 'Choose --hover or --switch')
const browser = await chromium.launch({ executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH })
const checkpoints = new Set([2, Math.ceil(count / 2), count])

async function collect(cdp) {
  await cdp.send('HeapProfiler.collectGarbage')
  await cdp.send('HeapProfiler.collectGarbage')
  return cdp.send('Memory.getDOMCounters')
}

// Switch via the real toolbar. Scrolling to the table also exercises
// teardown during the document thumb's exit and thumb-length transitions.
async function switchGalleries(page, cdp) {
  const samples = []
  await page.evaluate(() => { window.oldShells = [] })
  for (let round = 1; round <= count; round++) {
    for (const style of ['glass', 'default']) {
      const button = page.getByRole('radio', { name: style === 'glass' ? '液态玻璃' : '默认风格', exact: true })
      await page.locator('.eu-suite-shell').evaluate(el => { window.oldShells.push(new WeakRef(el)) })
      await button.click()
      await expect(page.locator('.eu-suite-root')).toHaveAttribute('data-library', style)
      await expect(button).toBeFocused()
      if (style === 'glass') {
        await page.locator('.eu-table-frame').evaluate(el => el.scrollIntoView({ block: 'center', behavior: 'instant' }))
      }
      await page.waitForTimeout(600)
    }
    if (!checkpoints.has(round)) continue
    const counters = await collect(cdp)
    const retainedShells = await page.evaluate(() =>
      window.oldShells.filter(ref => ref.deref()?.isConnected === false).length)
    samples.push({ round, ...counters, retainedShells })
  }
  return samples
}

// Moving the pointer after Escape would redraw the light and mask a stale
// dialog reference. Inspect weak references without asking DevTools to
// enumerate detached trees, which can itself pin the most recent dialog.
async function dismissHoveredCalendar(page, cdp, calendar, popup) {
  const samples = []
  await page.evaluate(() => { window.oldPopups = [] })
  for (let round = 1; round <= count; round++) {
    await calendar.click()
    await popup.locator('.eu-month-header button').last().hover()
    await popup.evaluate(el => {
      window.oldPopups.push(new WeakRef(el))
      return new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve())))
    })
    await page.keyboard.press('Escape')
    await expect(popup).toHaveCount(0)
    if (!checkpoints.has(round)) continue
    await page.waitForTimeout(500)
    const counters = await collect(cdp)
    const retainedPopups = await page.evaluate(() =>
      window.oldPopups.filter(ref => ref.deref()?.isConnected === false).length)
    samples.push({ round, ...counters, retainedPopups })
  }
  return samples
}

async function run(root, style) {
  const page = await browser.newPage({
    viewport: { width: 1143, height: 1261 }, colorScheme: 'dark', reducedMotion: 'no-preference',
    timezoneId: 'UTC',
  })
  try {
    const url = new URL(root)
    url.hash = style === 'switch' ? 'default' : style
    url.searchParams.set('mode', 'dark')
    await page.addInitScript(setCalendarDate, '2026-12-19T10:00:00Z')
    // Count repeated PNG work without retaining a reference to any canvas.
    if (style !== 'switch' && !values.hover) await page.addInitScript(() => {
      const encode = HTMLCanvasElement.prototype.toDataURL
      let encodes = 0
      HTMLCanvasElement.prototype.toDataURL = function (...args) {
        encodes++
        return encode.apply(this, args)
      }
      window.readCanvasEncodes = () => encodes
    })
    await page.goto(url.href)
    const cdp = await page.context().newCDPSession(page)
    if (style === 'switch') {
      await page.locator('.eu-table-frame').waitFor({ state: 'attached' })
      await page.evaluate(() => document.fonts.ready)
      return await switchGalleries(page, cdp)
    }
    const menu = page.getByRole('button', { name: '更多照片操作', exact: true })
    const calendar = page.locator('.eu-date-open')
    const popup = page.locator('.eu-collection-popup')
    await calendar.evaluate(node => node.scrollIntoView({ block: 'center', behavior: 'instant' }))
    await page.evaluate(() => document.fonts.ready)
    await page.waitForTimeout(600)
    if (values.hover) return await dismissHoveredCalendar(page, cdp, calendar, popup)
    const startupEncodes = await page.evaluate(() => window.readCanvasEncodes())
    await cdp.send('DOM.enable')
    const samples = []
    async function close() {
      await page.keyboard.press('Escape')
      await expect(popup).toHaveCount(0)
    }
    for (let round = 1; round <= count; round++) {
      await menu.press('ArrowDown')
      await expect(page.getByRole('menuitem').first()).toBeFocused()
      await close()
      await calendar.press('Enter')
      await expect(page.locator('.eu-day[data-selected]')).toBeFocused()
      await close()
      if (!checkpoints.has(round)) continue
      // Let pending focus restores, transforms and observer cleanups drain.
      await page.waitForTimeout(500)
      const counters = await collect(cdp)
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
  for (const style of values.switch ? ['switch'] : ['default', 'glass']) {
    results[style] = { base: await run(base, style), candidate: await run(candidate, style) }
    console.error('completed', style)
  }
  console.log(JSON.stringify({ browser: browser.version(), rounds: count, results }, null, 2))
} finally { await browser.close() }
