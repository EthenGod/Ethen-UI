import assert from 'node:assert/strict'
import { mkdirSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { chromium } from '@playwright/test'
import { checkGlassButtonFallback } from './check-button-feedback.mjs'

// Run against a built gallery. "before" records the historical broken drag, too.
const [origin = 'http://127.0.0.1:4184/', phase = 'after', output = 'artifacts/motion-audit/glass'] = process.argv.slice(2)
assert(['before', 'after'].includes(phase))
const directory = resolve(output, phase)
mkdirSync(directory, { recursive: true })
const browser = await chromium.launch({ executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH })
const results = [], errors = []
const details = []
const settled = page => page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done))))

async function checkTouchPan(page, cdp) {
  async function swipe(target, dx, dy) {
    await target.evaluate(node => node.scrollIntoView({ block: 'center', behavior: 'instant' }))
    await settled(page)
    const box = await target.boundingBox()
    const x = box.x + Math.min(box.width / 2, 140), y = box.y + Math.min(box.height / 2, 36)
    const send = (type, touchPoints) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints })
    await send('touchStart', [{ x, y }])
    await settled(page)
    for (let step = 1; step <= 8; step++) {
      await send('touchMove', [{ x: x + dx * step / 8, y: y + dy * step / 8 }])
      await settled(page)
    }
    const offset = await target.evaluate(node => getComputedStyle(node).translate)
    await send('touchEnd', [])
    return offset
  }
  const card = page.locator('[data-component="glass-buttons"]')
  const favorite = card.locator('button[aria-pressed]')
  const checked = await favorite.getAttribute('aria-pressed')
  const offset = await swipe(favorite, 52, 0)
  if (phase === 'after') assert(parseFloat(offset) > 0.5, 'The glass button lost horizontal touch tracking')
  assert.equal(await favorite.getAttribute('aria-pressed'), checked, 'Dragging the button activated it')
  await favorite.tap()
  assert.notEqual(await favorite.getAttribute('aria-pressed'), checked)

  const field = page.getByRole('textbox', { name: '文档标题' })
  await field.evaluate(node => node.scrollIntoView({ block: 'center', behavior: 'instant' }))
  const before = await page.evaluate(() => scrollY)
  await swipe(field, 1, -105)
  await page.waitForFunction(before => scrollY - before > 40, before)
  await card.getByRole('button', { name: '最小用法' }).click()
  const code = page.locator('pre.eu-suite-code')
  await code.waitFor()
  await settled(page)
  await swipe(code, -100, 0)
  await page.waitForFunction(() => document.querySelector('pre.eu-suite-code').scrollLeft > 35)
  await page.keyboard.press('Escape')
  await page.getByRole('dialog').waitFor({ state: 'detached' })
}

async function drag(width, preference) {
  const touch = width === 320
  const mode = touch ? 'dark' : 'light'
  const context = await browser.newContext({
    viewport: { width, height: touch ? 700 : 800 }, hasTouch: touch, deviceScaleFactor: 1,
    colorScheme: mode, reducedMotion: preference === 'system' ? 'reduce' : 'no-preference',
  })
  try {
    const page = await context.newPage()
    page.on('pageerror', error => errors.push(error.message))
    const url = new URL(origin)
    url.hash = 'glass'
    url.searchParams.set('mode', mode)
    if (preference === 'app') url.searchParams.set('motion', 'reduced')
    await page.goto(url.href)
    const card = page.locator('[data-component="glass-slider"]')
    const input = card.getByRole('slider', { name: '音量' })
    const control = card.locator('.dk-range')
    await input.scrollIntoViewIfNeeded()
    await settled(page)
    const rail = await control.locator('.dk-slider-rail').boundingBox()
    assert(rail && rail.width > 50)
    const cdp = touch ? await context.newCDPSession(page) : null
    const point = value => ({ x: rail.x + rail.width * value / 100, y: rail.y + rail.height / 2 })
    async function press(value) {
      const p = point(value)
      if (cdp) await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [p] })
      else { await page.mouse.move(p.x, p.y); await page.mouse.down() }
    }
    async function move(value) {
      const p = point(value)
      if (cdp) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [p] })
      else await page.mouse.move(p.x, p.y)
    }
    const samples = []
    await press(Number(await input.inputValue()))
    for (const target of [68, 76, 91, 83, 48, 25]) {
      if (preference === 'during' && target === 91) await page.emulateMedia({ reducedMotion: 'reduce' })
      await move(target)
      await settled(page)
      const frame = await input.evaluate(node => {
        const thumb = node.parentElement.querySelector('.dk-slider-thumb')
        const style = getComputedStyle(thumb)
        return {
          value: node.valueAsNumber, dragging: node.parentElement.classList.contains('is-scrubbing'),
          reduced: node.closest('.eu-glass-theme').hasAttribute('data-eu-glass-reduced'),
          scale: style.scale, transform: style.transform,
        }
      })
      if (touch && preference === 'app') {
        frame.image = 'touch-' + target + '.png'
        await control.screenshot({ path: join(directory, frame.image) })
      }
      samples.push({ target, ...frame })
    }
    if (cdp) await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
    else await page.mouse.up()
    await settled(page)
    assert.equal(await control.locator('.is-scrubbing').count(), 0)
    const end = Number(await input.inputValue())
    await input.press('ArrowRight')
    assert.equal(Number(await input.inputValue()), end + 1)
    if (touch && preference === 'full') await checkTouchPan(page, cdp)
    results.push({ width, mode, input: touch ? 'touch' : 'mouse', preference, samples })
  } finally { await context.close() }
}

async function checkFieldAndTooltip(width, height, flip) {
  const page = await browser.newPage({ viewport: { width, height } })
  try {
    page.on('pageerror', error => errors.push(error.message))
    const url = new URL(origin)
    url.hash = 'glass'
    await page.goto(url.href)
    const fields = page.locator('[data-component="glass-fields"]')
    const name = fields.getByRole('textbox', { name: '项目名称' })
    const positions = () => fields.locator('input').evaluateAll(nodes => nodes.map(n => n.getBoundingClientRect().top + scrollY))
    await name.focus()
    const filled = await positions()
    await name.fill('')
    assert.equal(await name.getAttribute('aria-invalid'), 'true')
    const invalid = await positions()
    await name.fill('再次编辑')
    const restored = await positions()

    const trigger = page.locator('[data-component="glass-tooltip"]').getByRole('button', { name: '组件信息' })
    await trigger.scrollIntoViewIfNeeded()
    await page.keyboard.press('Tab')
    await trigger.evaluate((node, flip) => {
      node.scrollIntoView({ block: 'center', behavior: 'instant' })
      if (flip) scrollBy({ top: node.getBoundingClientRect().top - 5, behavior: 'instant' })
    }, flip)
    // React Aria dismisses anchored tips on scroll. Focus after the viewport settles.
    await settled(page)
    await trigger.evaluate(node => node.focus({ preventScroll: true }))
    const tip = page.locator('.dk-tooltip[data-placement]')
    await tip.waitFor({ state: 'visible' })
    const placement = await tip.evaluate(node => {
      const style = getComputedStyle(node)
      return { side: node.dataset.placement, origin: style.transformOrigin, anchor: style.getPropertyValue('--trigger-anchor-point') }
    })
    assert.equal(placement.side, flip ? 'bottom' : 'top')
    await page.keyboard.press('Escape')
    await tip.waitFor({ state: 'detached' })
    details.push({ width, height, filled, invalid, restored, placement })
  } finally { await page.close() }
}

async function checkGlassContact() {
  const page = await browser.newPage({ viewport: { width: 1027, height: 1180 } })
  try {
    const url = new URL(origin)
    url.hash = 'glass'
    await page.goto(url.href)
    const title = page.getByRole('textbox', { name: '文档标题' })
    await title.fill('沿岸阅读和观察记录')
    await title.evaluate(node => node.scrollIntoView({ block: 'center', behavior: 'instant' }))
    const bounds = await title.boundingBox()
    const x = bounds.x + 12, y = bounds.y + bounds.height / 2
    await page.mouse.move(x, y)
    await page.mouse.down()
    if (phase === 'after') await page.waitForFunction(() =>
      parseFloat(getComputedStyle(document.activeElement).scale) > 1.005)
    await page.mouse.move(x + 60, y, { steps: 6 })
    const field = await title.evaluate(node => ({
      scale: getComputedStyle(node).scale, offset: getComputedStyle(node).translate,
      start: node.selectionStart, end: node.selectionEnd, value: node.value,
      dragging: node.hasAttribute('data-dk-glass-dragging'),
    }))
    await page.mouse.up()
    assert(field.end > field.start, 'Dragging the material input must select its text')
    await page.keyboard.type('A')
    assert.equal(await title.inputValue(), field.value.slice(0, field.start) + 'A' + field.value.slice(field.end))
    await page.waitForFunction(() => !document.querySelector('.dk-field input[data-dk-glass-motion]'))
    if (phase === 'after') assert(field.dragging && parseFloat(field.offset) > 0.5)

    const trigger = page.locator('[data-component="glass-dialog"]').getByRole('button', { name: '新建项目' })
    await trigger.click()
    const panel = page.locator('.dk-dialog[data-variant="dialog"]')
    await panel.waitFor()
    await page.waitForFunction(() => !document.querySelector('.dk-dialog[data-entering]'))
    await settled(page)
    await panel.evaluate(node => Promise.allSettled(node.getAnimations().map(animation => animation.finished)))
    const center = async () => {
      const box = await panel.boundingBox()
      return { x: box.x + box.width / 2, y: box.y + box.height / 2, width: box.width }
    }
    const rest = await center()
    const header = await panel.locator('.dk-dialog-header').boundingBox()
    await page.mouse.move(header.x + 12, header.y + 9)
    await page.mouse.down()
    if (phase === 'after') await page.waitForFunction(() =>
      parseFloat(getComputedStyle(document.querySelector('.dk-dialog')).scale) > 1.001)
    const held = await center()
    await page.mouse.move(header.x + 48, header.y + 9, { steps: 6 })
    const pulled = await center()
    await page.mouse.up()
    await page.keyboard.press('Escape')
    await panel.waitFor({ state: 'detached' })
    assert(await trigger.evaluate(node => node === document.activeElement))
    if (phase === 'after') {
      assert(held.width > rest.width)
      assert(Math.abs(held.x - rest.x) < 1 && Math.abs(held.y - rest.y) < 1,
        'Press displaced the centered dialog: ' + JSON.stringify({ rest, held }))
      assert(pulled.x > held.x && pulled.x - held.x < 3, 'Dialog drag must use a bounded elastic offset')
    }
    writeFileSync(join(directory, 'glass-contact.json'), JSON.stringify({ field, dialog: { rest, held, pulled } }, null, 2) + '\n')
  } finally { await page.close() }
}

try {
  for (const width of [1024, 320]) for (const preference of ['full', 'app', 'system', 'during']) await drag(width, preference)
  await checkFieldAndTooltip(1024, 800, false)
  await checkFieldAndTooltip(320, 256, true)
  await checkGlassContact()
  if (phase === 'after') await checkGlassButtonFallback(browser, origin)
  writeFileSync(join(directory, 'slider.json'), JSON.stringify({ browser: browser.version(), results, errors }, null, 2) + '\n')
  writeFileSync(join(directory, 'details.json'), JSON.stringify(details, null, 2) + '\n')
  assert.deepEqual(errors, [])
  for (const row of results) {
    if (phase === 'before' && row.preference !== 'full') continue
    for (const sample of row.samples) {
      assert(sample.dragging && Math.abs(sample.target - sample.value) <= 1,
        row.input + ' ' + row.preference + ': thumb missed target ' + sample.target + ', read ' + sample.value)
      if (sample.reduced) {
        assert(['1', 'none', '1 1'].includes(sample.scale), 'Reduced motion must preserve the resting thumb shape')
        assert(['none', 'matrix(1, 0, 0, 1, 0, 0)'].includes(sample.transform))
      }
    }
  }
  if (phase === 'after') for (const row of details) {
    assert.equal(row.placement.origin, row.placement.anchor, 'Tooltip must pivot at the resolved trigger edge')
    for (const [index, top] of row.filled.entries()) {
      assert(Math.abs(top - row.invalid[index]) <= 1 && Math.abs(top - row.restored[index]) <= 1,
        'Validation shifted an input inside the card')
    }
  }
  console.log(phase + ': ' + results.length + ' real slider drags, ' + results.reduce((sum, row) => sum + row.samples.length, 0) + ' sampled positions')
} finally { await browser.close() }
