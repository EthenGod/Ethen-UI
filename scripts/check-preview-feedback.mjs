import assert from 'node:assert/strict'
import { chromium, expect } from '@playwright/test'

const [base = 'http://127.0.0.1:4184/'] = process.argv.slice(2)
const browser = await chromium.launch({ executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH })
const context = await browser.newContext({ viewport: { width: 320, height: 700 }, hasTouch: true })
const errors = []

// The browser may deliver two clipboard replies in the opposite order. No OS clipboard access.
await context.addInitScript(() => {
  const pending = []
  Object.defineProperty(navigator, 'clipboard', { configurable: true, value: {
    writeText: () => new Promise((accept, reject) => pending.push({ accept, reject })),
  } })
  window.finishCopy = (index, success) => {
    const attempt = pending[index]
    if (success) attempt.accept()
    else attempt.reject(new DOMException('Test denial', 'NotAllowedError'))
  }
})

async function chromeColor(page) {
  const color = () => page.evaluate(() => {
    const canvas = getComputedStyle(document.documentElement).backgroundColor
    return { canvas, meta: document.querySelector('meta[name="theme-color"]').content }
  })
  await expect.poll(async () => {
    const { canvas, meta } = await color()
    return canvas !== 'rgba(0, 0, 0, 0)' && canvas === meta
  }).toBe(true)
  return (await color()).canvas
}

async function copyFeedback(page, sample) {
  await page.getByRole('button', { name: sample ? '查看实现' : '接入项目', exact: true }).click()
  const dialog = page.getByRole('dialog')
  const copy = dialog.getByRole('button', { name: '复制代码', exact: true })
  const tip = dialog.getByText('请选中下方代码复制。', { exact: true })
  await copy.click()
  await copy.click()
  await page.evaluate(() => { window.finishCopy(1, false); window.finishCopy(0, true) })
  await expect(tip).toBeVisible()
  // v5 dismissed the actionable error at 2.4s, just like a successful copy.
  await page.waitForTimeout(2750)
  await expect(tip).toBeVisible()
  await copy.click()
  await copy.click()
  await page.evaluate(() => { window.finishCopy(3, true); window.finishCopy(2, false) })
  await expect(dialog.getByRole('button', { name: '已复制' })).toBeVisible()
  await expect(tip).toHaveCount(0)
  await expect(copy).toBeVisible({ timeout: 5000 })
  await page.keyboard.press('Escape')
  await expect(dialog).toHaveCount(0)
}

async function checkPage(sample, library) {
  const page = await context.newPage()
  page.on('pageerror', error => errors.push(error.message))
  try {
    const query = sample ? '?sample&mode=system' : '?mode=system'
    const root = page.locator(sample ? '.eu-proof-root' : '.eu-suite-root')
    await page.emulateMedia({ colorScheme: 'light' })
    await page.goto(new URL(query + '#' + library, base).href)
    await expect(root).toHaveAttribute('data-library', library)
    const light = await chromeColor(page)
    await page.emulateMedia({ colorScheme: 'dark' })
    await expect(root).toHaveAttribute('data-eu-mode', 'dark')
    assert.notEqual(await chromeColor(page), light)
    if (library === 'glass' && !sample) {
      const colors = new Set()
      for (const scene of ['蓝灰', '海蓝', '银灰']) {
        await page.getByRole('button', { name: scene + '背景', exact: true }).click()
        colors.add(await chromeColor(page))
      }
      assert.equal(colors.size, 3, 'Each glass scene has a distinct canvas color')
    }
    await page.getByRole('button', { name: '切换浅色模式' }).click()
    await expect(root).toHaveAttribute('data-eu-mode', 'light')
    await chromeColor(page)
    await copyFeedback(page, sample)
    const nav = page.getByRole('navigation', { name: sample ? '样板风格' : '组件库风格' })
    const other = library === 'default' ? 'glass' : 'default'
    await nav.getByText(other === 'glass' ? '液态玻璃' : '默认风格', { exact: true }).click()
    await expect(root).toHaveAttribute('data-library', other)
    await chromeColor(page)
    console.log(sample ? 'sample' : 'gallery', library, 'clipboard retries and browser theme passed')
  } finally { await page.close() }
}

try {
  if (new URL(base).protocol !== 'file:') {
    const page = await context.newPage()
    await page.emulateMedia({ colorScheme: 'dark' })
    // Hold the module graph off the page to observe the real loading document.
    await page.route('**/*', route => route.request().resourceType() === 'script' ? route.abort() : route.continue())
    await page.goto(new URL('?mode=system#glass', base).href)
    await expect(page.getByText('正在加载预览…')).toBeVisible()
    assert.equal(await chromeColor(page), 'rgb(17, 20, 24)')
    await page.close()
  }
  for (const sample of [false, true]) {
    for (const library of ['default', 'glass']) await checkPage(sample, library)
  }
  assert.deepEqual(errors, [])
} finally { await browser.close() }
