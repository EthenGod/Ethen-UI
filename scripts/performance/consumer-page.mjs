import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { expect } from '@playwright/test'
import { build } from 'vite'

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

export async function mountTable(page, files, style, rows, refresh = 'stable', edit = false) {
  await mountConsumer(page, files, style, { rows, refresh, edit })
  await expect(page.locator('tbody tr')).toHaveCount(+rows)
  await page.evaluate(() => document.fonts.ready)
}
