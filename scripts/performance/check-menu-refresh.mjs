import assert from 'node:assert/strict'
import { expect } from '@playwright/test'
import { comparisonArgs } from './benchmark-args.mjs'
import { bundleConsumer, compareConsumers, mountConsumer, tableOptions } from './consumer-page.mjs'
import { elapsedMs, rendererProbe } from './renderer-metrics.mjs'

// node scripts/performance/check-menu-refresh.mjs OLD_DIST NEW_DIST [PAIRS=5] [--small] [--icons]
const { baseline, candidate, count: pairs, values } = comparisonArgs({
  runs: 5, options: { small: { type: 'boolean', default: false }, icons: { type: 'boolean', default: false } },
})
const count = values.small ? 2 : 80
const steps = 12
const versions = {}
for (const [key, dir] of Object.entries({ baseline, candidate })) {
  versions[key] = await bundleConsumer(dir, 'scripts/performance/menu-refresh-fixture.tsx')
}

async function measure(browser, files, style, type) {
  const page = await browser.newPage({ ...tableOptions, locale: 'zh-CN' })
  const errors = []
  page.on('pageerror', error => errors.push(error.message))
  const results = {}
  try {
    const metrics = await rendererProbe(page)
    await mountConsumer(page, files, style, { type, count, icons: values.icons })
    const context = type === 'context'
    const trigger = context ? page.locator('.eu-context-area') : page.getByRole('button', { name: '下拉操作' })
    const items = page.getByRole('menuitem')
    const target = items.nth(1)
    await trigger.waitFor()
    await page.evaluate(() => document.fonts.ready)
    const sample = async (name, action) => {
      const before = await metrics()
      const result = await action()
      results[type + '-' + name] = elapsedMs(before, await metrics())
      return result
    }
    const refresh = (mode, length) => page.evaluate(([kind, n]) => window.refresh(kind, n), [mode, length])
    async function batch(name) {
      const mode = name === 'closed' ? 'stable' : name
      await refresh(mode, 2)
      await page.waitForTimeout(180)
      const { revision, shown, flushMs } = await sample(name, () => refresh(mode, steps))
      results[type + '-' + name].flushMs = flushMs
      const expected = Array.from({ length: steps }, (_, i) => name === 'closed' ? null :
        name === 'edited' ? '新操作 ' + (revision - steps + i + 1) : '操作 1')
      assert.deepEqual(shown, expected, type + ' ' + name + ' focus or text at next frame')
      return revision
    }
    const first = await batch('closed')
    await sample('open', async () => {
      await trigger.press(context ? 'Shift+F10' : 'ArrowDown')
      await expect(items.first()).toBeFocused()
      await page.waitForTimeout(400)
    })
    await expect(items).toHaveCount(count)
    await page.keyboard.press('ArrowDown')
    await expect(target).toBeFocused()
    await batch('stable')
    await batch('copy')
    const last = await batch('edited')
    await page.waitForTimeout(250)
    await sample('close', async () => {
      await page.keyboard.press('Enter')
      await page.locator('.eu-collection-popup').waitFor({ state: 'detached' })
      await page.waitForTimeout(210)
    })
    await expect(trigger).toBeFocused()
    const stats = await page.evaluate(() => window.stats)
    assert.deepEqual(stats.actions, [[last, 'cmd1']])
    if (!context) assert.deepEqual(stats.open, [[first, true], [last, false]])
    assert.deepEqual(errors, [])
    return results
  } finally { await page.close() }
}

async function run(browser, files, style) {
  const action = await measure(browser, files, style, 'action')
  const context = await measure(browser, files, style, 'context')
  return { ...action, ...context }
}
const result = await compareConsumers({ versions, styles: ['default', 'glass'], pairs, isolate: true, run })
console.log(JSON.stringify({ ...result, count, steps, icons: values.icons,
  units: 'renderer ms and time in flushSync per refresh batch after 2 warmups' }, null, 2))
