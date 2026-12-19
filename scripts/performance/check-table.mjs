import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { parseArgs } from 'node:util'
import { chromium, expect } from '@playwright/test'
import { build } from 'vite'
import { elapsedMs, median, rendererProbe } from './renderer-metrics.mjs'

// Compare compiled public entry points with identical application code, React
// and Chromium. No fixture, counters or dependencies are added to the gallery.
// node scripts/performance/check-table.mjs OLD_DIST NEW_DIST [PAIRS=5] [ROWS=1000] [--style glass] [--fresh-browser]
const { positionals, values } = parseArgs({
  allowPositionals: true,
  options: { style: { type: 'string' }, 'fresh-browser': { type: 'boolean', default: false } },
})
const [baseline, candidate, pairs = '5', rows = '1000'] = positionals
const styles = values.style === undefined ? ['default', 'glass'] : [values.style]
assert(styles.every(style => style === 'glass' || style === 'default'), 'Choose --style glass or --style default')
const isolate = values['fresh-browser']
assert(baseline && candidate && Number.isInteger(+pairs) && +pairs > 0 && Number.isInteger(+rows) && +rows > 2)
async function bundle(dir) {
  const { output } = await build({
    configFile: false, publicDir: false, logLevel: 'error',
    resolve: {
      dedupe: ['react', 'react-dom'],
      alias: [
        { find: /^@ethengod\/ui\/glass$/, replacement: resolve(dir, 'glass.js') },
        { find: /^@ethengod\/ui$/, replacement: resolve(dir, 'index.js') },
      ],
    },
    build: { write: false, rolldownOptions: { input: 'scripts/performance/table-fixture.tsx' } },
  })
  const entry = output.find(chunk => chunk.isEntry)
  return {
    ...Object.fromEntries(output.filter(file => file.type === 'chunk').map(file => ['/' + file.fileName, file.code])),
    '/app.css': readFileSync(resolve(dir, 'styles.css')),
    '/glass.css': readFileSync(resolve(dir, 'glass.css')),
    '/': style => `<!doctype html><meta charset="UTF-8">
      <link rel="stylesheet" href="/${style === 'glass' ? 'glass' : 'app'}.css">
      <div id="root"></div><script type="module" src="/${entry.fileName}"></script>`,
  }
}

const fonts = new Set(['NotoSansCJKsc-Regular.otf', 'open-sans-latin.woff2', 'noto-sans-mono-latin.woff2'])
const versions = { baseline: await bundle(baseline), candidate: await bundle(candidate) }
const launch = () => chromium.launch({ executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH })
const shared = isolate ? null : await launch()
let version
async function run(browser, files, style) {
  const page = await browser.newPage({ colorScheme: 'dark', viewport: { width: 1221, height: 1000 } })
  try {
    await page.route('http://table.test/**', route => {
      const path = new URL(route.request().url()).pathname
      if (path.startsWith('/src/fonts/') && fonts.has(path.slice('/src/fonts/'.length))) {
        return route.fulfill({ path: resolve('.' + path) })
      }
      if (!Object.hasOwn(files, path)) return route.abort()
      if (path === '/') return route.fulfill({ contentType: 'text/html', body: files[path](style) })
      return route.fulfill({ contentType: path.endsWith('.css') ? 'text/css' : 'text/javascript', body: files[path] })
    })
    const metrics = await rendererProbe(page)
    await page.goto('http://table.test/?style=' + style + '&rows=' + rows)
    await expect(page.locator('tbody tr')).toHaveCount(+rows)
    await page.evaluate(() => document.fonts.ready)
    const checkbox = page.locator('tbody input').first()
    await checkbox.focus()
    await page.waitForTimeout(500)
    const sample = async action => {
      const start = await page.evaluate(() => window.stats)
      const before = await metrics()
      await action()
      await page.waitForTimeout(420)
      const after = await metrics()
      const end = await page.evaluate(() => window.stats)
      return {
        ...elapsedMs(before, after),
        renders: end.renders - start.renders, comparisons: end.comparisons - start.comparisons,
      }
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
    for (const action of ['select', 'repeat', 'sort']) {
      const stats = medians[style][action] = {}
      for (const side of Object.keys(versions)) {
        stats[side] = Object.fromEntries(Object.keys(samples[0][side][action]).map(name =>
          [name, median(samples.map(row => row[side][action][name]))]))
      }
    }
  }
  console.log(JSON.stringify({ browser: version, freshBrowser: isolate, pairs: +pairs, rows: +rows,
    units: 'renderer ms and callback counts, repeat = six toggles', medians, results }, null, 2))
} finally { await shared?.close() }
