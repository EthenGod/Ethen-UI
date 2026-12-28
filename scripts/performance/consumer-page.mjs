import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { chromium, expect } from '@playwright/test'
import { build } from 'vite'
import { median } from './renderer-metrics.mjs'

// Compile one consumer against each public bundle. Each measurement uses
// the same fixture, browser routing, fonts and viewport.
export async function bundleConsumer(dir, input) {
  const { output } = await build({
    configFile: false, publicDir: false, logLevel: 'error',
    resolve: {
      dedupe: ['react', 'react-dom'],
      alias: [
        { find: /^@ethengod\/ui\/glass$/, replacement: resolve(dir, 'glass.js') },
        { find: /^@ethengod\/ui$/, replacement: resolve(dir, 'index.js') },
      ],
    },
    build: { write: false, rolldownOptions: { input } },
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

export async function mountConsumer(page, files, style, params) {
  await page.route('http://table.test/**', route => {
    const path = new URL(route.request().url()).pathname
    if (path.startsWith('/src/fonts/') && fonts.has(path.slice('/src/fonts/'.length))) {
      return route.fulfill({ path: resolve('.' + path) })
    }
    if (!Object.hasOwn(files, path)) return route.abort()
    if (path === '/') return route.fulfill({ contentType: 'text/html', body: files[path](style) })
    return route.fulfill({ contentType: path.endsWith('.css') ? 'text/css' : 'text/javascript', body: files[path] })
  })
  await page.goto('http://table.test/?' + new URLSearchParams({ style, ...params }))
}

export const tableOptions = { colorScheme: 'dark', viewport: { width: 1221, height: 1000 } }
export const bundleTable = dir => bundleConsumer(dir, 'scripts/performance/table-fixture.tsx')

export async function mountTable(page, files, style, rows, {
  refresh = 'stable', edit = false, outerTheme = false, offPage = 0,
} = {}) {
  await mountConsumer(page, files, style, { rows, refresh, edit, outerTheme, offPage })
  await expect(page.locator('tbody tr')).toHaveCount(+rows)
  await page.evaluate(() => document.fonts.ready)
}

export async function compareConsumers({ versions, styles, pairs, isolate, run }) {
  const launch = () => chromium.launch({ executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH })
  const shared = isolate ? null : await launch()
  let version
  try {
    const results = []
    for (let pair = 0; pair < pairs; pair++) for (const style of styles) {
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
      for (const action of Object.keys(samples[0].baseline)) {
        const stats = medians[style][action] = {}
        for (const side of Object.keys(versions)) {
          stats[side] = Object.fromEntries(Object.keys(samples[0][side][action]).map(name =>
            [name, median(samples.map(row => row[side][action][name]))]))
        }
      }
    }
    return { browser: version, freshBrowser: isolate, pairs, medians, results }
  } finally { await shared?.close() }
}
