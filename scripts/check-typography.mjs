// Pass the gallery and review:icons roots, followed by an evidence directory.
// --baseline also records older builds which do not use the shared stacks yet.
import assert from 'node:assert/strict'
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { chromium, expect } from '@playwright/test'
import { captureOptions, settledFrame } from './design-screenshot.mjs'

const [gallery, icons, output, mode] = process.argv.slice(2)
assert(gallery?.endsWith('/') && icons?.endsWith('/') && output && (!mode || mode === '--baseline'))
mkdirSync(output, { recursive: true })
const browser = await chromium.launch({ executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH })
const settings = { ...captureOptions, viewport: { width: 1234, height: 1208 }, reducedMotion: 'reduce', colorScheme: 'dark' }
const report = { platform: process.platform, browser: browser.version(), settings, scenes: {} }
const families = new Map()

async function inspect(page, name, samples) {
  await settledFrame(page)
  const cdp = await page.context().newCDPSession(page)
  try {
    await cdp.send('DOM.enable')
    await cdp.send('CSS.enable')
    const { root } = await cdp.send('DOM.getDocument')
    const scene = report.scenes[name] = {}
    for (const [key, role, selector] of samples) {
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
      if (!mode) {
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
    await page.goto(gallery + '#' + skin)
    await expect(page.locator('.eu-suite-root')).toHaveAttribute('data-library', skin)
    await expect(page.locator('[data-component]')).toHaveCount(skin === 'glass' ? 11 : 13)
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
    await page.close()
  }
  if (!mode) {
    assert.equal(new Set(families.values()).size, 4)
    // Compare resolved families, independent of the weight chosen for a run.
    const faces = run => [...new Set(run.fonts.map(f => f.familyName))].sort()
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
