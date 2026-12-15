// Called by check-consumer before it removes the isolated install.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { extname, join } from 'node:path'
import { chromium } from '@playwright/test'

const browser = await chromium.launch({ executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH })
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css',
  '.otf': 'font/otf', '.ttf': 'font/ttf', '.woff2': 'font/woff2' }
const origin = 'https://consumer.test'
try {
  for (const [dir, entry, selector] of [['dist', 'index.html', '.button'], ['dist-glass', 'glass.html', '.dk-button']]) {
    for (const blocked of [false, true]) {
      const page = await browser.newPage({ offline: true, locale: 'zh-CN' })
      const external = []
      const requests = []
      await page.route('**/*', route => {
        const { origin: host, pathname } = new URL(route.request().url())
        if (host !== origin || !/^\/(?:assets\/)?[\w.-]+$/.test(pathname)) {
          external.push(route.request().url())
          return route.abort()
        }
        requests.push(pathname)
        if (blocked && pathname.includes('MiSansVF')) return route.abort()
        return route.fulfill({ body: readFileSync(join(process.argv[2], dir, pathname)), contentType: types[extname(pathname)] })
      })
      await page.goto(origin + '/' + entry)
      const button = page.locator(selector).filter({ hasText: '保存' }).first()
      await button.evaluate(el => { el.dataset.fontProbe = ''; el.textContent = '保存 A8' })
      const cdp = await page.context().newCDPSession(page)
      await cdp.send('DOM.enable')
      await cdp.send('CSS.enable')
      const { root } = await cdp.send('DOM.getDocument')
      const node = await cdp.send('DOM.querySelector', { nodeId: root.nodeId, selector: '[data-font-probe]' })
      async function render() {
        await button.evaluate(async el => { el.getBoundingClientRect(); await document.fonts.ready })
        const { fonts } = await cdp.send('CSS.getPlatformFontsForNode', node)
        assert(fonts.every(f => f.isCustomFont), JSON.stringify(fonts))
        return fonts.map(f => f.postScriptName)
      }
      const names = await render()
      assert(names.some(name => name.startsWith('OpenSans')), names.join())
      assert(names.includes(blocked ? 'NotoSansCJKsc-Regular' : 'MiSansVF'), names.join())
      assert.equal(requests.some(path => path.endsWith('.otf')), blocked, requests.join())
      if (!blocked) {
        // This Extension B ideograph (U+2000B) is absent from the official MiSans SC file.
        await button.evaluate(el => { el.textContent += ' 𠀋' })
        const fallback = await render()
        assert(fallback.includes('MiSansVF') && fallback.includes('NotoSansCJKsc-Regular'), fallback.join())
      }
      assert.deepEqual(external, [])
      console.log(dir, blocked ? 'blocked' : 'normal + missing glyph', names)
      await page.close()
    }
  }
} finally { await browser.close() }
