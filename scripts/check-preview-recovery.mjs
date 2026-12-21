import assert from 'node:assert/strict'
import { chromium, expect } from '@playwright/test'

// Exercise actual production imports, including today's hashed file becoming unavailable in an open tab.
const [base = 'http://127.0.0.1:4184/'] = process.argv.slice(2)
const browser = await chromium.launch({ executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH })
const errors = []
function observe(page) { page.on('pageerror', error => errors.push(error.message)) }

async function checkSkin(sample, scenario) {
  const page = await browser.newPage({ viewport: { width: 320, height: 700 } })
  observe(page)
  const pathname = sample ? /\/assets\/glass-(?!skin-|collection-)[\w-]+\.js$/ : /\/assets\/glass-skin-[\w-]+\.js$/
  const release = Promise.withResolvers()
  let blocked = true, intercepted = false
  await page.route(url => pathname.test(url.pathname), async route => {
    if (!blocked) return route.continue()
    intercepted = true
    await release.promise
    await route.fulfill({ status: 404, contentType: 'text/plain', body: 'Not found' }).catch(() => {})
  })
  const nav = page.getByRole('navigation', { name: sample ? '样板风格' : '组件库风格' })
  const root = page.locator(sample ? '.eu-proof-root' : '.eu-suite-root')
  const input = page.getByRole('textbox', { name: sample ? '封面标题' : '文档标题' })
  const notice = page.locator('.eu-preview-load-notice')
  const trigger = page.getByRole('button', { name: sample ? '预览封面' : '版面设置', exact: true })
  const draft = '保留这段草稿'
  const direct = scenario === 'direct'
  try {
    const url = new URL(sample ? '?sample&mode=dark' : '?mode=dark', base)
    url.hash = direct ? 'glass' : 'default'
    await page.goto(url.href, { waitUntil: 'domcontentloaded' })
    if (!direct) {
      await input.fill(draft)
      await nav.getByText('液态玻璃', { exact: true }).click()
    }
    await expect.poll(() => intercepted).toBe(true)
    if (scenario === 'editing') {
      await input.focus()
      await input.evaluate(el => el.setSelectionRange(1, 4, 'backward'))
    }
    if (scenario === 'panel') {
      await trigger.click()
      await expect(page.getByRole('dialog')).toBeVisible()
    }
    if (scenario === 'cancel') await nav.getByText('默认风格', { exact: true }).click()
    const failed = page.waitForResponse(res => pathname.test(new URL(res.url()).pathname) && res.status() === 404)
    release.resolve()
    await failed
    await expect(root).toHaveAttribute('data-library', 'default')
    if (scenario === 'cancel') {
      await page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done))))
      await expect(notice).toHaveCount(0)
      assert.equal(new URL(page.url()).hash, '#default')
      return
    }
    await expect(notice).toContainText('液态玻璃未能加载')
    assert.equal(new URL(page.url()).hash, '#default')
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1))
    if (scenario === 'panel') {
      await expect(page.getByRole('dialog')).toBeVisible()
      await page.keyboard.press('Escape')
      await expect(trigger).toBeFocused()
    }
    if (scenario === 'editing') {
      await expect(input).toBeFocused()
      assert.deepEqual(await input.evaluate(el => [el.selectionStart, el.selectionEnd, el.selectionDirection]), [1, 4, 'backward'])
    }
    if (direct) await input.fill(draft)
    await expect(input).toHaveValue(draft)
    if (direct) {
      // A new document can see the latest HTML; the original tab must keep its draft.
      const [fresh] = await Promise.all([page.waitForEvent('popup'), notice.getByRole('link').click()])
      observe(fresh)
      await expect(fresh.locator(sample ? '.eu-proof-root' : '.eu-suite-root')).toHaveAttribute('data-library', 'glass')
      await fresh.close()
      await expect(input).toHaveValue(draft)
    }
    blocked = false
    await notice.getByRole('button', { name: '重试加载' }).click()
    await expect(root).toHaveAttribute('data-library', 'glass')
    await expect(input).toHaveValue(draft)
    await expect(notice).toHaveCount(0)
    await expect(nav.locator('button[aria-checked=true],button[aria-pressed=true]')).toBeFocused()
  } finally { release.resolve(); await page.close() }
}

// Changing the URL can switch skins before the next animation frame.
// Use different controls in each direction to detect stale focus origins.
async function checkHashFocus() {
  const page = await browser.newPage({ viewport: { width: 320, height: 700 }, reducedMotion: 'reduce' })
  observe(page)
  try {
    await page.goto(new URL('?mode=light#default', base).href)
    const root = page.locator('.eu-suite-root')
    const input = page.getByRole('textbox', { name: '文档标题' })
    const guide = page.locator('[data-gallery-focus="guide"]')
    const draft = '保留选区和草稿'
    await input.fill(draft)
    for (const hash of ['#default', '']) {
      await guide.focus()
      await page.evaluate(() => { location.hash = '#glass' })
      await expect(root).toHaveAttribute('data-library', 'glass')
      await expect(guide).toBeFocused()
      await input.focus()
      await input.evaluate(el => el.setSelectionRange(1, 4, 'backward'))
      await page.evaluate(hash => { location.hash = hash }, hash)
      await expect(root).toHaveAttribute('data-library', 'default')
      await expect(input).toBeFocused()
      await expect(input).toHaveValue(draft)
      assert.deepEqual(await input.evaluate(el => [el.selectionStart, el.selectionEnd, el.selectionDirection]), [1, 4, 'backward'])
    }
  } finally { await page.close() }
}

async function checkSampleEntry() {
  const page = await browser.newPage()
  observe(page)
  try {
    const pattern = '**/assets/page-*.js'
    await page.route(pattern, route => route.fulfill({ status: 404, contentType: 'text/plain', body: 'Not found' }))
    await page.goto(new URL('?sample#glass', base).href)
    await expect(page.getByText('影集样板未能加载')).toBeVisible()
    await page.unroute(pattern)
    await page.getByRole('button', { name: '重新加载影集' }).click()
    await expect(page.getByRole('textbox', { name: '封面标题' })).toBeVisible()
    await expect(page.locator('.eu-proof-root')).toHaveAttribute('data-library', 'glass')
  } finally { await page.close() }
}

try {
  await checkHashFocus()
  console.log('gallery hash focus and selection passed')
  for (const sample of [false, true]) {
    for (const scenario of ['direct', 'editing', 'panel', 'cancel']) {
      await checkSkin(sample, scenario)
      console.log(sample ? 'sample' : 'gallery', scenario, 'passed')
    }
  }
  await checkSampleEntry()
  assert.deepEqual(errors, [])
  console.log('sample entry reload passed; zero uncaught page errors')
} finally { await browser.close() }
