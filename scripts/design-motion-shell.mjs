import { gallerySize } from './gallery-inventory.mjs'
import assert from 'node:assert/strict'
import { mkdirSync, writeFileSync } from 'node:fs'
import { resolve, join } from 'node:path'
import { chromium, expect } from '@playwright/test'
import { captureOptions, settledFrame } from './design-screenshot.mjs'

const [base = 'http://127.0.0.1:4184/', output = 'artifacts/motion-audit/shell'] = process.argv.slice(2)
const dir = resolve(output)
mkdirSync(dir, { recursive: true })
const browser = await chromium.launch({ executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH, ignoreDefaultArgs: ['--hide-scrollbars'] })
const evidence = { browser: browser.version(), cold: [], reversal: null, lateActions: [], checks: [], errors: [] }

async function pageFor(viewport, options = {}) {
  const page = await browser.newPage({ ...captureOptions, viewport, ...options })
  page.on('pageerror', error => evidence.errors.push(error.message))
  return page
}

// Hold the real production chunk while the user can still act on the page.
async function holdChunk(page, pattern) {
  let release, received
  const gate = new Promise(done => { release = done })
  const requested = new Promise(done => { received = done })
  await page.route(pattern, async route => { received(); await gate; await route.continue().catch(() => {}) })
  return { release, requested }
}

async function coldEntry(sample, mode, colorScheme) {
  const page = await pageFor({ width: 320, height: 700 }, { colorScheme })
  const gate = await holdChunk(page, '**/assets/*.js')
  try {
    const nav = page.goto(new URL('?' + (sample ? 'sample&' : '') + 'mode=' + mode + '#glass', base).href)
    await gate.requested
    await expect(page.getByRole('status')).toBeVisible()
    const canvas = await page.evaluate(() => getComputedStyle(document.documentElement).backgroundColor)
    const dark = mode === 'dark' || (mode === 'system' && colorScheme === 'dark')
    assert.equal(canvas, dark ? 'rgb(17, 20, 24)' : 'rgb(244, 245, 247)')
    await page.screenshot({ path: join(dir, 'entry-' + (sample ? 'sample' : 'gallery') + '-' + mode + '.png') })
    gate.release()
    await nav
    await expect(page.locator(sample ? '.eu-proof-root' : '.eu-suite-root')).toHaveAttribute('data-eu-mode', dark ? 'dark' : 'light')
    evidence.cold.push({ sample, mode, colorScheme, canvas })
  } finally { gate.release(); await page.close() }
}

async function reverseWhileLoading() {
  const page = await pageFor({ width: 1280, height: 900 })
  const gate = await holdChunk(page, '**/assets/glass-skin-*.js')
  try {
    await page.goto(base)
    const nav = page.getByRole('navigation', { name: '组件库风格' })
    await nav.getByText('液态玻璃', { exact: true }).click()
    await gate.requested
    await expect(page.locator('.eu-suite-main')).toHaveAttribute('aria-busy', 'true')
    const cards = page.locator('[data-component]')
    await expect(page.locator('.eu-suite-root')).toHaveAttribute('data-library', 'default')
    await expect(cards).toHaveCount(gallerySize('default'))
    const retainedCards = await cards.count()
    await nav.getByText('默认风格', { exact: true }).click()
    await expect(page.locator('.eu-suite-main')).not.toHaveAttribute('aria-busy', 'true')
    const response = page.waitForResponse('**/assets/glass-skin-*.js')
    gate.release()
    await response
    await settledFrame(page)
    assert.equal(new URL(page.url()).hash, '#default')
    await expect(page.locator('.eu-suite-root')).toHaveAttribute('data-library', 'default')
    await nav.getByText('液态玻璃', { exact: true }).click()
    await expect(page.locator('.eu-suite-root[data-library="glass"] [data-component]')).toHaveCount(gallerySize('glass'))
    await expect(nav.locator('button[aria-pressed=true],button[aria-checked=true]')).toBeFocused()
    evidence.reversal = { retainedCards, reversedTo: 'default', openedAgain: 'glass' }
  } finally { gate.release(); await page.close() }
}

async function inspectGallery(library, width, height, preference) {
  const page = await pageFor({ width, height }, {
    reducedMotion: preference === 'system' ? 'reduce' : 'no-preference', hasTouch: width === 320,
  })
  try {
    await page.goto(new URL('?' + (preference === 'app' ? 'motion=reduced&' : '') + 'mode=dark#' + library, base).href)
    const cards = page.locator('[data-component]')
    await expect(cards).toHaveCount(gallerySize(library))
    const expand = cards.first().getByRole('button', { name: /放大.*预览/ })
    await expand.click()
    const dialog = page.getByRole('dialog')
    const toolbar = dialog.locator('.eu-suite-inspector-toolbar')
    await expect(toolbar).toBeVisible()
    await settledFrame(page)
    const toolbarY = async () => (await toolbar.boundingBox()).y
    const ys = [await toolbarY()]
    await toolbar.getByText('最小用法', { exact: true }).click()
    await expect(dialog.locator('pre code')).toBeVisible()
    ys.push(await toolbarY())
    await toolbar.getByText('效果预览', { exact: true }).click()
    ys.push(await toolbarY())
    assert(Math.max(...ys) - Math.min(...ys) <= 1, 'Inspector tabs should stay under the pointer')
    await page.keyboard.press('Escape')
    await expect(expand).toBeFocused()

    const search = page.getByLabel('搜索组件', { exact: true })
    await search.focus()
    await search.evaluate(el => el.scrollIntoView({ block: 'center', behavior: 'instant' }))
    const start = await page.evaluate(() => scrollY)
    // Observe the first layout commit so a throttled test runner cannot miss a short animation.
    await search.evaluate(input => {
      const target = input.closest('section')
      window.filterPaint = new Promise(resolve => {
        const observer = new MutationObserver(() => {
          const nodes = [...target.querySelectorAll('[data-component]')]
          if (nodes.length !== 1) return
          observer.disconnect()
          const moves = nodes[0].getAnimations().flatMap(a => {
            const frames = a.effect?.getKeyframes()
            if (frames?.[0].translate) {
              const [x, y = 0] = frames[0].translate.split(' ').map(parseFloat)
              return [{ x, y, duration: a.effect.getTiming().duration }]
            }
            if (frames?.[0].transform?.startsWith('translate(')) {
              const m = new DOMMatrix(frames[0].transform)
              return [{ x: m.m41, y: m.m42, duration: a.effect.getTiming().duration }]
            }
            if (!frames?.[0].left) return []
            return [{ x: parseFloat(frames[0].left), y: parseFloat(frames[0].top), duration: a.effect.getTiming().duration }]
          })
          resolve({ moves, scroll: scrollY, opacity: getComputedStyle(nodes[0]).opacity })
        })
        observer.observe(target, { childList: true, subtree: true })
      })
    })
    await search.fill('滑块')
    await expect(cards).toHaveCount(1)
    const sample = await page.evaluate(() => window.filterPaint)
    assert.equal(sample.opacity, '1')
    assert(Math.abs(start - sample.scroll) <= 1, 'Filtering must retain the search position')
    assert.equal(sample.moves.length, preference === 'normal' ? 1 : 0)
    for (const move of sample.moves) assert(Math.hypot(move.x, move.y) <= 16.01 && move.duration <= 200)
    await search.fill('没有此组件')
    await expect(page.getByText('没有找到组件')).toBeVisible()
    await page.getByRole('button', { name: '清空搜索', exact: true }).click()
    await expect(search).toBeFocused()
    await expect(cards).toHaveCount(gallerySize(library))
    if (width === 1280) {
      const field = page.locator('[data-component="' + (library === 'default' ? 'fields' : 'glass-fields') + '"]')
      await search.evaluate(el => el.scrollIntoView({ block: 'center', behavior: 'instant' }))
      // Freeze only the moving card at mid-flight. The next real edit can
      // arrive at exactly that frame even on a heavily loaded test runner.
      await field.evaluate(card => {
        const grid = card.parentElement
        window.filterReversal = []
        const pos = () => ({ x: card.getBoundingClientRect().x, y: card.getBoundingClientRect().y })
        const listener = () => {
          const before = pos()
          const observer = new MutationObserver(() => {
            observer.disconnect()
            const after = pos()
            const returned = grid.children.length > 1 && grid.firstElementChild.querySelector('button')
            let reachable
            if (returned) {
              const box = returned.getBoundingClientRect()
              reachable = returned.contains(document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2))
            }
            const movement = card.getAnimations().find(a => a.effect.getKeyframes().some(f => f.translate || f.left || f.transform?.startsWith('translate(')))
            if (movement) { movement.pause(); movement.currentTime = 80 }
            window.filterReversal.push({ before, after, reachable, middle: pos() })
            if (window.filterReversal.length === 3) {
              movement?.play()
              grid.closest('section').removeEventListener('input', listener, true)
            }
          })
          observer.observe(grid, { childList: true })
        }
        grid.closest('section').addEventListener('input', listener, true)
      })
      await search.fill('输入 Field')
      await expect(cards).toHaveCount(1)
      await search.fill('')
      await expect(cards).toHaveCount(gallerySize(library))
      await search.fill('输入 Field')
      await expect(cards).toHaveCount(1)
      const reversal = await page.evaluate(() => window.filterReversal)
      assert.equal(reversal.length, 3)
      for (const { before, after } of [reversal[0], reversal[2]]) {
        assert(Math.hypot(after.x - before.x, after.y - before.y) < 1, 'Card jumped while its path was clear')
      }
      assert.equal(reversal[1].reachable, true, 'Restoring cards must expose their controls on the first frame')
      assert(Math.hypot(reversal[1].middle.x - reversal[1].after.x, reversal[1].middle.y - reversal[1].after.y) <= 16)
      sample.reversal = reversal
      await expect(search).toBeFocused()
      await search.fill('')
    }
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
    assert(overflow <= 1)
    evidence.checks.push({ library, width, height, preference, toolbarY: ys, filter: sample, scrollBefore: start, overflow })
  } finally { await page.close() }
}

async function actWhileLoading(openPanel) {
  const page = await pageFor({ width: 320, height: 700 })
  const gate = await holdChunk(page, '**/assets/glass-skin-*.js')
  try {
    await page.goto(base)
    await page.getByRole('navigation', { name: '组件库风格' }).getByText('液态玻璃', { exact: true }).click()
    await gate.requested
    const trigger = page.getByRole('button', { name: '版面设置', exact: true })
    const title = page.getByRole('textbox', { name: '文档标题' })
    if (openPanel) {
      await trigger.click()
      await expect(page.getByRole('dialog')).toBeVisible()
    } else {
      await title.fill('正在校对一篇文章')
      await title.evaluate(input => input.setSelectionRange(2, 4, 'backward'))
    }
    const downloaded = page.waitForResponse('**/assets/glass-skin-*.js')
    gate.release()
    await downloaded
    if (openPanel) {
      await settledFrame(page)
      await expect(page.getByRole('dialog', { name: '版面设置' })).toBeVisible()
      await expect(page.locator('.eu-suite-root')).toHaveAttribute('data-library', 'default')
      await page.keyboard.press('Escape')
    }
    await expect(page.locator('.eu-suite-root[data-library="glass"] [data-component]')).toHaveCount(gallerySize('glass'))
    if (openPanel) await expect(trigger).toBeFocused()
    else {
      await expect(title).toHaveValue('正在校对一篇文章')
      await expect(title).toBeFocused()
      assert.deepEqual(await title.evaluate(input => [input.selectionStart, input.selectionEnd, input.selectionDirection]), [2, 4, 'backward'])
    }
    evidence.lateActions.push(openPanel ? 'retained sheet through exit and restored trigger' : 'retained text and selection')
  } finally { gate.release(); await page.close() }
}

try {
  await coldEntry(false, 'dark', 'light')
  await coldEntry(true, 'system', 'dark')
  await coldEntry(false, 'light', 'dark')
  await reverseWhileLoading()
  await actWhileLoading(true)
  await actWhileLoading(false)
  for (const library of ['default', 'glass']) {
    await inspectGallery(library, 1280, 900, 'normal')
    await inspectGallery(library, 320, 700, 'normal')
    await inspectGallery(library, 660, 350, 'app')
    await inspectGallery(library, 320, 700, 'system')
  }
  assert.deepEqual(evidence.errors, [])
  console.log(evidence.cold.length, 'cold entries, a cancelled switch,', evidence.lateActions.length, 'actions during loading and', evidence.checks.length, 'inspector/filter/scroll checks passed')
} finally {
  writeFileSync(join(dir, 'shell.json'), JSON.stringify(evidence, null, 2) + '\n')
  await browser.close()
}
