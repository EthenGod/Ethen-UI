import assert from 'node:assert/strict'
import { chromium, expect } from '@playwright/test'

const [baseline, candidate, count = '5'] = process.argv.slice(2)
assert(baseline && candidate && Number.isInteger(+count) && +count > 0)
const browser = await chromium.launch({ executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH })
const warmup = 5, commits = 40
async function measure(page) {
  return page.evaluate(({ warmup, commits }) => {
    const refresh = () => window.dispatchEvent(new Event('refresh-index'))
    for (let i = 0; i < warmup; i++) refresh()
    const start = performance.now()
    for (let i = 0; i < commits; i++) refresh()
    return performance.now() - start
  }, { warmup, commits })
}
async function run(url, style, n) {
  const page = await browser.newPage({ reducedMotion: 'reduce', colorScheme: 'dark' })
  try {
    url.searchParams.set('style', style)
    url.searchParams.set('n', n)
    await page.goto(url.href)
    const trigger = page.getByRole('button', { name: '全局搜索' })
    await expect(trigger).toBeVisible()
    const closed = await measure(page)
    await trigger.press('Enter')
    const input = page.getByRole('textbox')
    await expect(input).toBeFocused()
    await expect(page.getByRole('option')).toHaveCount(n)
    await input.press('ArrowDown')
    const open = await measure(page)
    await expect(input).toHaveAttribute('aria-activedescendant', /option-1$/)
    await page.getByRole('option', { selected: true }).click()
    await expect(page.locator('body')).toHaveAttribute('data-picked', '1')
    await expect(page.locator('body')).toHaveAttribute('data-revision', String(2 * (warmup + commits)))
    await expect(trigger).toBeFocused()
    return { closed, open }
  } finally { await page.close() }
}
try {
  const results = []
  for (let i = 0; i < +count; i++) for (const style of ['default', 'glass']) for (const n of [25, 1500]) {
    const row = { style, n, i }
    const sides = Object.entries({ baseline, candidate })
    for (const [side, url] of i % 2 ? sides.reverse() : sides) row[side] = await run(new URL(url), style, n)
    results.push(row)
  }
  console.log(JSON.stringify({ browser: browser.version(), commits, warmup, units: 'ms per batch of synchronous updates', results }, null, 2))
} finally { await browser.close() }
