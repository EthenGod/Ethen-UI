import { expect } from '@playwright/test'
import { comparisonArgs } from './benchmark-args.mjs'
import { compareConsumers } from './consumer-page.mjs'
import { elapsedMs, rendererProbe, traceStyles } from './renderer-metrics.mjs'

// Native select :open can affect unrelated controls even after dismissal.
// Run the diagnostic trace separately from CPU measurements.
// node scripts/performance/check-picker-style.mjs OLD_URL NEW_URL [PAIRS] [--trace]
const { baseline, candidate, count: pairs, values: { trace } } = comparisonArgs({
  options: { trace: { type: 'boolean', default: false } },
})

async function run(browser, root) {
  const page = await browser.newPage({ viewport: { width: 1221, height: 1000 }, colorScheme: 'dark', reducedMotion: 'no-preference' })
  try {
    const url = new URL(root)
    url.searchParams.set('mode', 'dark')
    url.hash = 'glass'
    await page.goto(url.href)
    const card = id => page.locator('[data-component="glass-' + id + '"]')
    const select = card('select').getByRole('combobox', { name: /导出画质/ })
    const rail = page.locator('.eu-document-scrollbar')
    const wifi = card('switch').getByRole('switch', { name: '无线连接' })
    const volume = card('slider').getByRole('slider', { name: '音量' })
    const center = locator => locator.evaluate(el => el.scrollIntoView({ block: 'center', behavior: 'instant' }))
    await center(select)
    await page.evaluate(() => document.fonts.ready)
    await expect(rail).toHaveCSS('visibility', 'visible')
    await select.press('Enter')
    const high = page.getByRole('option', { name: /高清/ })
    await expect(high).toBeVisible()
    await expect(rail).toHaveCSS('visibility', 'hidden')
    await high.click()
    await expect(select).toHaveValue('high')
    await expect(rail).toHaveCSS('visibility', 'visible')
    await center(wifi)
    await expect(wifi).toBeChecked()
    await expect(volume).toHaveValue('64')
    await page.waitForTimeout(520)
    const probe = await rendererProbe(page)
    const finish = trace ? await traceStyles(page) : null
    const before = await probe()
    for (let i = 0; i < 3; i++) {
      await wifi.press('Space')
      await volume.press('ArrowRight')
    }
    const afterPicker = finish ? await finish() : elapsedMs(before, await probe())
    await expect(wifi).not.toBeChecked()
    await expect(volume).toHaveValue('67')
    return { afterPicker }
  } finally { await page.close() }
}

const result = await compareConsumers({ versions: { baseline, candidate }, styles: ['glass'], pairs, isolate: true, run })
console.log(JSON.stringify({ ...result, trace }, null, 2))
