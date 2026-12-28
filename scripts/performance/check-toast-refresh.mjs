import assert from 'node:assert/strict'
import { expect } from '@playwright/test'
import { comparisonArgs } from './benchmark-args.mjs'
import { bundleConsumer, compareConsumers, mountConsumer } from './consumer-page.mjs'
import { elapsedMs, rendererProbe } from './renderer-metrics.mjs'

// node scripts/performance/check-toast-refresh.mjs OLD_DIST NEW_DIST [PAIRS] [--small]
const { baseline, candidate, count: pairs, values } = comparisonArgs({
  options: { small: { type: 'boolean', default: false } },
})
const count = values.small ? 3 : 24
const steps = 20
const viewport = { width: 844, height: 390 }
const versions = {}
for (const [key, dir] of Object.entries({ baseline, candidate })) {
  versions[key] = await bundleConsumer(dir, 'scripts/performance/toast-refresh-fixture.tsx')
}

async function run(browser, files, style) {
  const page = await browser.newPage({ viewport, colorScheme: 'dark', locale: 'zh-CN', reducedMotion: 'no-preference' })
  const errors = []
  page.on('pageerror', error => errors.push(error.message))
  try {
    const metrics = await rendererProbe(page)
    await mountConsumer(page, files, style, { count })
    await page.getByRole('button', { name: '收藏影集' }).click()
    await page.evaluate(() => document.fonts.ready)
    const region = page.locator('.eu-toast-region')
    await expect(region.locator('.eu-toast')).toHaveCount(count)
    await page.keyboard.press('F6')
    await expect(region).toHaveAttribute('data-eu-open', 'true')
    await page.waitForTimeout(600)
    const refresh = (mode, n) => page.evaluate(([key, length]) => window.refresh(key, length), [mode, n])
    const result = {}
    for (const mode of ['host', 'message']) {
      await refresh(mode, 3)
      await page.waitForTimeout(350)
      const start = await metrics()
      const { shown, flushMs, revision } = await refresh(mode, steps)
      await page.evaluate(() => new Promise(requestAnimationFrame))
      result[mode] = { ...elapsedMs(start, await metrics()), flushMs }
      assert.deepEqual(shown, Array.from({ length: steps }, (_, i) =>
        mode === 'host' ? String(revision - steps + i + 1) : '更新 ' + i))
      await expect(region.locator('.eu-toast')).toHaveCount(count)
      await expect(region).toHaveAttribute('data-eu-open', 'true')
    }
    await expect(page.locator('output')).toHaveText(count + ' / 更新 ' + (steps - 1))
    assert.deepEqual(errors, [])
    return result
  } finally { await page.close() }
}

const result = await compareConsumers({ versions, styles: ['default', 'glass'], pairs, isolate: true, run })
console.log(JSON.stringify({ ...result, count, steps, viewport,
  units: 'renderer ms over 20 separate frames after 3 warmups. flushMs includes construction and synchronous work inside flushSync.' }, null, 2))
