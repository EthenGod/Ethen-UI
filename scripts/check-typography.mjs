import { gallerySize } from './gallery-inventory.mjs'
// Pass the gallery and review:icons roots, followed by an evidence directory.
// --baseline also records older builds which do not use the shared stacks yet.
import assert from 'node:assert/strict'
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { chromium, expect } from '@playwright/test'
import { captureOptions, settledFrame } from './design-screenshot.mjs'

const [gallery, icons, output, mode] = process.argv.slice(2)
assert(gallery?.endsWith('/') && icons?.endsWith('/') && output && (!mode || ['--baseline', '--misans', '--blocked'].includes(mode)))
mkdirSync(output, { recursive: true })
const browser = await chromium.launch({ executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH })
const settings = { ...captureOptions, viewport: { width: 1234, height: 1208 }, reducedMotion: 'reduce', colorScheme: 'dark' }
const report = { platform: process.platform, browser: browser.version(), settings, scenes: {} }
const families = new Map()

// Replace text only in a separate test view. Keep the controls, their DOM
// structure and their inherited styles so a theme override stays observable.
const mixed = [
  ['heading', 'ui', '.eu-suite-intro h1', '搜索 Ethen UI · 项目 08', 26],
  ['section', 'ui', '.eu-suite-section-title h2', '图层 Layers 03 / 12', 17],
  ['hint', 'ui', '.eu-suite-section-title > span', '快捷键 Ctrl + K　字号 12 px　进度 64%', 12],
  ['identifier', 'mono', '.eu-suite-card-foot code', '编号 ID 1Il-O0', 12],
  ['button', 'ui', '.eu-suite-stage .button--primary, .eu-suite-stage .eu-lg-save-label', '项目 A8', 14],
]

async function inspect(page, name, samples) {
  await settledFrame(page)
  const cdp = await page.context().newCDPSession(page)
  try {
    await cdp.send('DOM.enable')
    await cdp.send('CSS.enable')
    const { root } = await cdp.send('DOM.getDocument')
    const scene = report.scenes[name] = {}
    for (const [key, role, selector, text, px] of samples) {
      const { nodeId } = await cdp.send('DOM.querySelector', { nodeId: root.nodeId, selector })
      assert(nodeId, name + ' ' + selector)
      const { fonts } = await cdp.send('CSS.getPlatformFontsForNode', { nodeId })
      const { stack, size, weight, expected } = await page.locator(selector).first().evaluate((el, role) => {
        const css = getComputedStyle(el)
        // Serialize the role using the engine's own CSS syntax without touching the page.
        const probe = document.createElement('span').style
        probe.fontFamily = css.getPropertyValue('--eu-font-' + role)
        return { stack: css.fontFamily, size: css.fontSize, weight: css.fontWeight, expected: probe.fontFamily }
      }, role)
      assert(fonts.length, name + ' ' + selector)
      scene[key] = { role, stack, size, weight, fonts }
      if (text) {
        const el = page.locator(selector).first()
        assert((await el.innerText()).includes(text), name + ' ' + selector)
        assert.equal(size, px + 'px')
        const fits = await el.evaluate((n, text) => {
          const box = n.closest('button') ?? n
          const range = document.createRange()
          range.selectNodeContents([...n.childNodes].find(child => child.nodeValue === text))
          const lines = [...range.getClientRects()]
          return box.scrollWidth <= box.clientWidth + 1 && lines.length > 0 &&
            Math.max(...lines.map(r => r.top)) < Math.min(...lines.map(r => r.bottom))
        }, text)
        assert(fits, name + ' ' + key)
        scene[key].sample = text
        scene[key].tracking = await el.evaluate(n => getComputedStyle(n).letterSpacing)
      }
      if (mode !== '--baseline') {
        assert.equal(stack, expected, name + ' ' + role)
        if (!families.has(role)) families.set(role, stack)
        assert.equal(stack, families.get(role), name + ' ' + selector)
      }
    }
    await page.screenshot({ path: join(output, name + '.png'), caret: 'hide' })
  } finally { await cdp.detach() }
}

try {
  for (const skin of ['default', 'glass']) {
    const page = await browser.newPage(settings)
    const downloads = []
    page.on('request', request => {
      if (request.resourceType() === 'font') downloads.push(request.url())
    })
    if (mode === '--blocked') await page.route(/MiSansVF.*\.ttf$/, route => route.abort())
    await page.goto(gallery + '#' + skin)
    await expect(page.locator('.eu-suite-root')).toHaveAttribute('data-library', skin)
    await expect(page.locator('[data-component]')).toHaveCount(gallerySize(skin))
    await inspect(page, skin, [
      ['brand', 'ui', '.eu-suite-brand'], ['heading', 'ui', 'h1'],
      ['title', 'reading', '.eu-reading-text h3'], ['text', 'ui', '.eu-reading-text p'],
      ['caption', 'mono', '.eu-reading-proof figcaption'], ['api', 'mono', '.eu-suite-card-foot code'],
    ])
    await page.getByRole('button', { name: '接入项目', exact: true }).click()
    await expect(page.locator('.eu-suite-install-command')).toBeVisible()
    await inspect(page, skin + '-guide', [
      ['instructions', 'ui', '.eu-suite-guide-heading p'], ['command', 'mono', '.eu-suite-install-command code'],
    ])
    await page.goto(gallery + '?sample#' + skin)
    await expect(page.locator('.eu-proof-titles strong')).toBeVisible()
    await page.locator('.eu-proof-print img').evaluate(img => img.decode())
    await inspect(page, skin + '-sample', [
      ['heading', 'ui', 'h1'], ['label', 'ui', '.eu-proof-titles span'], ['cover', 'display', '.eu-proof-titles strong'],
    ])
    await page.goto(icons + '#' + skin)
    await expect(page.locator('.eu-icon-review')).toHaveAttribute('data-skin', skin)
    await inspect(page, skin + '-icons', [
      ['brand', 'ui', '.eu-icon-review strong'], ['heading', 'ui', 'h1'],
      ['label', 'ui', '[data-icon] small'], ['count', 'mono', '.eu-icon-filters span'],
    ])
    await page.goto(gallery + '#' + skin)
    await expect(page.locator('.eu-suite-root')).toHaveAttribute('data-library', skin)
    for (const [, , selector, text] of mixed) {
      await page.locator(selector).first().evaluate((el, text) => {
        const node = [...el.childNodes].find(n => n.nodeType === Node.TEXT_NODE && n.nodeValue.trim())
        if (!node) throw new Error('Missing text for ' + text)
        node.nodeValue = text
      }, text)
    }
    await inspect(page, skin + '-mixed', mixed)
    if (mode !== '--baseline') {
      // Re-registering an identical face in the lazy theme starts a second
      // download on no-store hosts, even if the first theme finished loading.
      const declared = await page.evaluate(() => Array.from(document.fonts, f => f.family.replaceAll('"', '')))
      for (const family of ['Ethen Open Sans', 'Ethen Noto SC', 'Ethen Mono']) {
        assert.equal(declared.filter(name => name === family).length, 1, skin + ' ' + family)
      }
      if (mode === '--blocked') assert(downloads.some(url => url.includes('MiSansVF')), 'Missing MiSans request')
      assert(downloads.every(url => [gallery, icons].some(root => url.startsWith(root))), 'External font request')
      const expected = mode === '--misans' ? 'MiSansVF' : 'NotoSansCJKsc-Regular'
      for (const [key, role] of mixed) {
        const latin = role === 'mono' ? 'Noto Sans Mono' : 'Open Sans'
        const { fonts } = report.scenes[skin + '-mixed'][key]
        assert(fonts.some(f => f.isCustomFont && f.postScriptName === expected), skin + ' ' + key + JSON.stringify(fonts))
        assert(fonts.some(f => f.isCustomFont && f.familyName.startsWith(latin)), key + JSON.stringify(fonts))
      }
    }
    await page.close()
  }
  if (mode !== '--baseline') {
    assert.equal(new Set(families.values()).size, 4)
    // Compare resolved families, independent of the weight chosen for a run.
    const faces = run => [...new Set(run.fonts.map(f => f.familyName))].sort()
    const styles = run => run.fonts.map(f => f.postScriptName).sort()
    for (const [key] of mixed) {
      const a = report.scenes['default-mixed'][key]
      const b = report.scenes['glass-mixed'][key]
      assert.equal(a.weight, b.weight, key)
      assert.equal(a.tracking, b.tracking, key)
      assert.deepEqual(styles(a), styles(b), key)
    }
    for (const key of ['brand', 'heading']) {
      const expected = faces(report.scenes.default[key])
      for (const name of ['glass', 'default-icons', 'glass-icons']) {
        assert.deepEqual(faces(report.scenes[name][key]), expected, name + ' ' + key)
      }
    }
  }
  console.log(report.browser, Object.keys(report.scenes).length, 'scenes')
} finally {
  await browser.close()
  writeFileSync(join(output, 'fonts.json'), JSON.stringify(report, null, 2) + '\n')
}
