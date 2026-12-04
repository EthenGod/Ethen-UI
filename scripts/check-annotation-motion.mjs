import assert from 'node:assert/strict'
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { chromium, expect } from '@playwright/test'

const [base = 'http://127.0.0.1:4184/', output = 'artifacts/annotations/motion/filter'] = process.argv.slice(2)
mkdirSync(output, { recursive: true })
const browser = await chromium.launch({ executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH,
  ignoreDefaultArgs: ['--hide-scrollbars'] })
const report = { base, browser: browser.version(), cases: [], pickers: [], errors: [] }

// Freezing only the card's current WAAPI effect lets the test inspect the same
// painted instant on slow and fast machines. All input uses the gallery controls.
async function observeRestoration(card) {
  await card.evaluate(node => {
    const grid = node.parentElement
    const snapshot = () => {
      const headerBottom = Math.max(0, document.querySelector('.eu-suite-header').getBoundingClientRect().bottom)
      const blocked = []
      let scanned = 0
      for (const sibling of grid.children) {
        if (sibling === node) continue
        for (const target of sibling.querySelectorAll('button, a[href], input, select, textarea')) {
          if (target.matches(':disabled, [aria-disabled="true"]')) continue
          const box = target.getBoundingClientRect()
          const x = box.x + box.width / 2, y = box.y + box.height / 2
          if (!box.width || !box.height || x <= 0 || x >= document.documentElement.clientWidth || y <= headerBottom || y >= innerHeight) continue
          scanned++
          if (node.contains(document.elementFromPoint(x, y))) {
            blocked.push({ card: sibling.dataset.component, control: target.getAttribute('aria-label') || target.textContent.trim() })
          }
        }
      }
      const { x, y } = node.getBoundingClientRect()
      return { x, y, scanned, blocked }
    }
    const observer = new MutationObserver(() => {
      observer.disconnect()
      const movement = node.getAnimations().find(animation =>
        animation.effect.getKeyframes().some(key => key.translate != null || key.left != null || key.transform?.startsWith('translate(')))
      const times = [0, 40, 80, 120, 160]
      const frames = times.map(time => {
        if (movement) { movement.pause(); movement.currentTime = time }
        return { time, ...snapshot() }
      })
      if (movement) movement.currentTime = 0
      window.annotationFilter = { animated: Boolean(movement), frames }
    })
    observer.observe(grid, { childList: true })
  })
}

async function restore(library, { width, height, reduced = false, touch = false }) {
  const page = await browser.newPage({ viewport: { width, height }, colorScheme: library === 'glass' ? 'dark' : 'light',
    hasTouch: touch, reducedMotion: reduced ? 'reduce' : 'no-preference' })
  page.on('pageerror', error => report.errors.push(error.message))
  try {
    const url = new URL(base)
    url.hash = library
    url.searchParams.set('mode', library === 'glass' ? 'dark' : 'light')
    await page.goto(url.href)
    const cards = page.locator('[data-component]')
    const search = page.getByLabel('搜索组件', { exact: true })
    const id = library === 'default' ? 'selection' : 'glass-select'
    const survivor = page.locator('[data-component="' + id + '"]')
    await expect(survivor).toBeVisible()
    const total = await cards.count()
    await search.focus()
    await search.evaluate(input => {
      const header = document.querySelector('.eu-suite-header').getBoundingClientRect()
      window.scrollBy({ top: input.getBoundingClientRect().top - header.height - 20, behavior: 'instant' })
    })
    await search.fill(library === 'default' ? '复选' : 'GlassSelect')
    await expect(cards).toHaveCount(1)
    await survivor.evaluate(card => card.getAnimations().forEach(animation => animation.finish()))
    await observeRestoration(survivor)
    await search.fill('')
    await expect(cards).toHaveCount(total)
    await page.waitForFunction(() => window.annotationFilter)
    const reading = await page.evaluate(() => window.annotationFilter)
    const [first] = reading.frames, last = reading.frames.at(-1)
    report.cases.push({ library, width, height, touch, reduced, ...reading })
    assert(reading.frames.every(frame => frame.scanned > 0 && !frame.blocked.length), JSON.stringify(reading.frames))
    assert(Math.hypot(first.x - last.x, first.y - last.y) <= 16.1, 'Restoring occupied columns must keep travel short')
    if (reduced) assert.equal(reading.animated, false)
    await expect(search).toBeFocused()
    // Open the restored card at the frozen first frame, bypassing automatic
    // scrolling and Playwright's stability wait that would mask a moving target.
    const trigger = cards.first().locator('header button')
    const point = await trigger.evaluate(button => {
      const rect = button.getBoundingClientRect()
      const x = rect.x + rect.width / 2, y = rect.y + rect.height / 2
      return { x, y, hit: button.contains(document.elementFromPoint(x, y)) }
    })
    assert(point.hit, 'The restored code button must be directly reachable')
    if (touch) await page.touchscreen.tap(point.x, point.y)
    else await page.mouse.click(point.x, point.y)
    const dialog = page.getByRole('dialog')
    await expect(dialog).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(dialog).toHaveCount(0)
    await expect(trigger).toBeFocused()
  } finally { await page.close() }
}

// Add long option content to the shipped native control to exercise a real
// scrollport in both directions. Escape returns to the field while the popup
// keeps painting its exit; Space immediately reverses the same native popup.
async function reopenScrolledPicker(above, reduced) {
  const page = await browser.newPage({ viewport: { width: 320, height: 340 }, reducedMotion: reduced ? 'reduce' : 'no-preference' })
  page.on('pageerror', error => report.errors.push(error.message))
  try {
    await page.goto(new URL('?mode=dark#glass', base).href)
    const field = page.getByRole('combobox', { name: '正文字号' })
    await field.focus()
    await field.evaluate((select, above) => {
      for (let i = 0; i < 40; i++) select.add(new Option('字号 ' + (24 + i), String(24 + i)))
      const rect = select.getBoundingClientRect()
      const top = (innerHeight - rect.height) / 2 + (above ? 8 : -8)
      window.scrollBy({ top: rect.top - top, behavior: 'instant' })
    }, above)
    const value = await field.inputValue()
    await field.press('Space')
    await page.keyboard.press(above ? 'End' : 'Home')
    const rect = await field.boundingBox()
    await page.mouse.move(rect.x + rect.width / 2, above ? rect.y - 24 : rect.y + rect.height + 24)
    await page.mouse.wheel(0, above ? -4000 : 4000)
    await expect.poll(() => field.evaluate((select, above) => {
      const option = select.querySelector('option:focus')?.getBoundingClientRect()
      return option && (above ? option.top > innerHeight : option.bottom < 0)
    }, above)).toBe(true)
    await field.evaluate(select => {
      select.addEventListener('focus', () => {
        const style = getComputedStyle(select, '::picker(select)')
        window.annotationPickerExit = { height: parseFloat(style.height), origin: parseFloat(style.transformOrigin.split(' ')[1]),
          duration: style.transitionDuration, side: select.dataset.euPickerSide }
      }, { once: true })
    })
    await page.keyboard.press('Escape')
    await page.keyboard.press('Space')
    const exit = await field.evaluate(select => ({ ...window.annotationPickerExit, reopened: select.matches(':open') }))
    report.pickers.push({ above, reduced, ...exit })
    if (reduced) {
      assert(exit.duration.split(',').every(time => parseFloat(time) === 0), 'Reduced motion should close the picker immediately')
    } else {
      assert(exit.height > 0 && Math.abs(exit.origin - (above ? exit.height : 0)) <= 1, 'Picker must exit at the field edge after scrolling')
    }
    assert(exit.reopened, 'First Space during exit should reopen the picker')
    await page.keyboard.press('ArrowDown')
    await page.keyboard.press('Enter')
    await expect(field).toBeFocused()
    await expect(field).not.toHaveValue(value)
    assert(!await field.evaluate(select => select.matches(':open')))
  } finally { await page.close() }
}

try {
  for (const library of ['default', 'glass']) {
    for (const profile of [{ width: 1280, height: 900 }, { width: 320, height: 700, touch: true },
      { width: 680, height: 340 }, { width: 320, height: 700, touch: true, reduced: true }]) {
      await restore(library, profile)
    }
  }
  for (const above of [false, true]) for (const reduced of [false, true]) await reopenScrolledPicker(above, reduced)
  assert.deepEqual(report.errors, [])
  console.log(report.cases.length, 'filter restorations across five frames and', report.pickers.length, 'scrolled picker exits and immediate reopens passed')
} catch (error) {
  report.errors.push(String(error))
  throw error
} finally {
  writeFileSync(join(output, 'frames.json'), JSON.stringify(report, null, 2) + '\n')
  await browser.close()
}
