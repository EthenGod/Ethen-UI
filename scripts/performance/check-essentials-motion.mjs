import assert from 'node:assert/strict'
import { expect } from '@playwright/test'
import { comparisonArgs } from './benchmark-args.mjs'
import { compareConsumers } from './consumer-page.mjs'
import { elapsedMs, median, rendererProbe } from './renderer-metrics.mjs'

// node scripts/performance/check-essentials-motion.mjs OLD_URL NEW_URL [PAIRS] [--reads] [--grip]
// The two sites must include the same notes and notification demos. Run
// DOM instrumentation separately, never mix its costs with the timings.
const { baseline, candidate, count: pairs, values: { reads, grip } } = comparisonArgs({
  options: { reads: { type: 'boolean', default: false }, grip: { type: 'boolean', default: false } },
})
const viewport = { width: 844, height: 390 }
const styles = ['default', 'glass'].flatMap(style => ['no-preference', 'reduce'].map(mode => style + '/' + mode))
const widths = [155, 188, 202, 172, 247, 204, 175, 270]
const pull = [20, 30, 50, 70, 90, 110, 130, 150, 125, 100, 80, 45]
const drag = [16, 30, 40, 56, 44, 32, 14, 8, 24, 42, 30, 0]
const swipe = Array.from({ length: 12 }, (_, i) => (i + 2) * 14)
const tick = () => new Promise(resolve => requestAnimationFrame(() => resolve()))
const frames = page => page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(() => done()))))

function installSampler(diagnose) {
  let distances, times, frame, calls, region, editor, effects
  if (diagnose) {
    for (const method of ['getAttribute', 'setAttribute']) {
      const original = SVGElement.prototype[method]
      SVGElement.prototype[method] = function (key, ...args) {
        if (calls && (this.localName === 'filter' || this.localName === 'feImage') &&
            ['width', 'height', 'x', 'y'].includes(key)) calls['optics.' + method]++
        return original.call(this, key, ...args)
      }
    }
    for (const [owner, method] of [[Range, 'getClientRects'], [Range, 'getBoundingClientRect'], [Element, 'getBoundingClientRect']]) {
      const original = owner.prototype[method]
      const name = owner.name + '.' + method
      owner.prototype[method] = function (...args) {
        if (calls) calls[name]++
        return original.apply(this, args)
      }
    }
  }
  const moved = event => { if (event.pointerType === 'touch') distances.push([event.clientX, event.clientY]) }
  function timing() {
    times.push(performance.now())
    if (diagnose) {
      effects.slide ||= !!editor?.querySelector('.eu-reflow-in')
      effects.fade ||= !!editor?.querySelector('.eu-reflow-previous')
      effects.pull ||= !!parseFloat(region?.style.getPropertyValue('--eu-toast-pull'))
    }
    frame = requestAnimationFrame(timing)
  }
  window.beginSample = () => {
    times = []
    distances = []
    if (diagnose) {
      calls = {
        'Range.getClientRects': 0, 'Range.getBoundingClientRect': 0, 'Element.getBoundingClientRect': 0,
        'optics.getAttribute': 0, 'optics.setAttribute': 0,
      }
      region = document.querySelector('.eu-toast-region')
      editor = document.querySelector('.eu-example-note .eu-textarea-frame')
      effects = { slide: false, fade: false, pull: false }
    }
    addEventListener('pointermove', moved, true)
    frame = requestAnimationFrame(timing)
  }
  window.endSample = () => {
    cancelAnimationFrame(frame)
    removeEventListener('pointermove', moved, true)
    const result = { times, distances, calls, effects }
    calls = null
    return result
  }
}

async function run(browser, url, config) {
  const [style, reducedMotion] = config.split('/')
  const page = await browser.newPage({ viewport, colorScheme: 'dark', reducedMotion, hasTouch: true,
    isMobile: true, deviceScaleFactor: 1, locale: 'zh-CN' })
  const errors = []
  page.on('pageerror', error => errors.push(error.message))
  const metrics = await rendererProbe(page)
  const cdp = await page.context().newCDPSession(page)
  const card = name => page.locator('[data-component="' + (style === 'glass' ? 'glass-' : '') + name + '"]')
  const center = item => item.evaluate(node => node.scrollIntoView({ block: 'center', behavior: 'instant' }))
  const results = {}
  async function sample(name, action, tail = 420) {
    await frames(page)
    await page.evaluate(() => window.beginSample())
    const before = await metrics()
    await action()
    await frames(page)
    const { times, distances, calls, effects } = await page.evaluate(() => window.endSample())
    const active = await metrics()
    // Include the final resize/gesture effects, with a fixed observation
    // window. Frame intervals only cover the interaction and two callbacks.
    await page.waitForTimeout(tail)
    const after = await metrics()
    const intervals = times.slice(1).map((value, i) => value - times[i])
    assert(intervals.length, 'Missing callback intervals')
    if (reads) {
      const expected = reducedMotion === 'no-preference'
      if (name === 'short') assert.equal(effects.slide, expected, config + ' caption motion')
      if (name === 'unbroken') assert.equal(effects.fade, expected, config + ' long paragraph fade')
      if (name === 'pull') assert.equal(effects.pull, expected, config + ' elastic edge')
    }
    results[name] = {
      ...elapsedMs(before, after), activeCPU: elapsedMs(before, active).ThreadTime,
      callbacks: times.length, medianGap: median(intervals), longestGap: Math.max(...intervals),
      moveEvents: distances.length, ...calls,
    }
    return distances
  }
  try {
    const address = new URL(url)
    address.searchParams.set('mode', 'dark')
    address.hash = style
    await page.goto(address.href)
    const notes = card('notes')
    const field = notes.getByRole('textbox', { name: '照片说明' })
    await field.waitFor()
    await page.evaluate(() => document.fonts.ready)
    await center(field)
    await page.evaluate(installSampler, reads)
    const paragraphs = Array.from({ length: 120 }, (_, i) => i + ' 午后退潮，浅滩露出一条白色的沙脊。').join('\n')
    // Unlike direct width changes this also exercises pointer capture,
    // centered sizing, the label and the controls surrounding the editor.
    if (grip) {
      const handle = notes.locator('.eu-textarea-grip')
      await field.fill(paragraphs)
      await field.evaluate(node => {
        node.setSelectionRange(0, 0)
        node.scrollTop = (node.scrollHeight - node.clientHeight) * .45
      })
      await page.waitForTimeout(580)
      const box = await handle.boundingBox()
      const x = Math.round(box.x + box.width / 2), y = Math.round(box.y + box.height / 2)
      const send = (type, dx) => cdp.send('Input.dispatchTouchEvent', { type,
        touchPoints: dx == null ? [] : [{ x: x - dx, y, id: 1 }] })
      const initial = await field.evaluate(node => [node.offsetWidth, node.scrollTop])
      await send('touchStart', 0)
      await expect(handle).toHaveAttribute('data-dragging')
      const sizes = []
      const moves = await sample('grip', async () => {
        for (const dx of drag) {
          await send('touchMove', dx)
          sizes.push(await field.evaluate(node => new Promise(done => requestAnimationFrame(() => done(node.offsetWidth)))))
        }
        await send('touchEnd')
      })
      assert.equal(moves.length, drag.length)
      assert(Math.min(...sizes) < initial[0] - 50 && Math.abs(sizes.at(-1) - initial[0]) <= 1, sizes.join())
      await expect(handle).not.toHaveAttribute('data-dragging')
      await expect(field).toHaveValue(paragraphs)
      await expect(field).toBeFocused()
      await expect(notes.locator('.eu-textarea-flow')).toHaveCount(0)
      assert(await field.evaluate((node, top) => !node.selectionStart && !node.selectionEnd && Math.abs(node.scrollTop - top) <= 2, initial[1]))
      assert.deepEqual(errors, [])
      return results
    }
    await field.fill('')
    await page.waitForTimeout(600)
    const typed = '0123456789'.repeat(3)
    await sample('input', () => page.keyboard.type(typed))
    await expect(field).toHaveValue(typed)
    await expect(field).toHaveAccessibleDescription('还可输入 50 个字')
    for (const [name, text] of [['short', '午后退潮，浅滩露出一条白色的沙脊。'], ['paragraphs', paragraphs], ['unbroken', 'a'.repeat(1080)]]) {
      await field.fill(text)
      await field.evaluate(node => {
        node.setSelectionRange(0, 0)
        node.style.width = '270px'
        node.scrollTop = (node.scrollHeight - node.clientHeight) * .45
      })
      await page.waitForTimeout(460)
      const position = await field.evaluate(node => node.scrollTop)
      await sample(name, () => field.evaluate(async (node, sequence) => {
        for (const width of sequence) {
          await new Promise(requestAnimationFrame)
          node.style.width = width + 'px'
        }
      }, [...widths, ...widths]))
      await expect(field).toHaveValue(text)
      await expect(field).toBeFocused()
      await expect(notes.locator('.eu-textarea-flow')).toHaveCount(0)
      assert(await field.evaluate((node, start) => node.selectionStart === 0 && node.selectionEnd === 0 &&
        Math.abs(node.scrollTop - start) <= 2, position), name + ' selection or scroll position changed')
    }
    await expect(field).toHaveAccessibleDescription('已超出 1000 个字')
    await field.blur()
    await center(card('toast'))
    const toggle = card('toast').getByRole('button', { name: '收藏影集', exact: true })
    // Prepare the same eight records before starting the timed gesture.
    // Keep separate commits without eight automation round trips on a
    // short-lived stack (or earlier alerts can expire during setup).
    await toggle.evaluate(async button => {
      for (let i = 0; i < 8; i++) {
        button.click()
        await Promise.resolve()
      }
    })
    const region = page.locator('.eu-toast-region')
    const rows = region.locator('.eu-toast')
    await expect(rows).toHaveCount(8)
    // Using the viewport's keyboard entry opens the list and pauses timers.
    await page.keyboard.press('F6')
    await expect(region).toHaveAttribute('data-eu-open', 'true')
    await expect(rows.first().locator('.eu-toast-title')).toHaveText('已取消收藏「山野」')
    await page.waitForTimeout(580)
    assert(await region.evaluate(node => node.scrollHeight > node.clientHeight))
    async function gesture(name, offsets, axis) {
      const title = rows.first().locator('.eu-toast-title')
      const box = await title.boundingBox()
      const x = Math.round(box.x + box.width / 2), y = Math.round(box.y + box.height / 2)
      const point = d => ({ x: x - (axis === 'x' ? d : 0), y: y - (axis === 'y' ? d : 0), id: 1 })
      const send = (type, d) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: d == null ? [] : [point(d)] })
      await send('touchStart', 0)
      await send('touchMove', 16)
      await expect(axis === 'y' ? region : rows.first()).toHaveAttribute(axis === 'y' ? 'data-eu-moving' : 'data-eu-dragging')
      const moves = await sample(name, async () => {
        for (const d of offsets) {
          await send('touchMove', d)
          await page.evaluate(tick)
        }
        await send('touchEnd')
      }, 680)
      assert.equal(moves.length, offsets.length, name + ' delivered pointer moves')
      for (const [index, [px, py]] of moves.entries()) {
        const target = point(offsets[index])
        assert(Math.hypot(px - target.x, py - target.y) < 1)
      }
    }
    await gesture('pull', pull, 'y')
    await expect(region).not.toHaveAttribute('data-eu-moving')
    await expect.poll(() => region.evaluate(el => el.style.getPropertyValue('--eu-toast-pull'))).toBe('')
    await expect(rows).toHaveCount(8)
    await gesture('dismiss', swipe, 'x')
    await expect(rows).toHaveCount(7)
    await expect(rows.first().locator('.eu-toast-title')).toHaveText('已收藏「山野」')
    await expect(region).toHaveAttribute('data-eu-open', 'true')
    assert.deepEqual(errors, [])
    return results
  } finally { await page.close() }
}
const result = await compareConsumers({ versions: { baseline, candidate }, styles, pairs, isolate: true, run })
console.log(JSON.stringify({ ...result, reads, viewport, ...(grip ? { drag } : { widths, pull, swipe }), colorScheme: 'dark',
  units: 'Renderer ms including settle, activeCPU excludes settle. Callback gaps in ms include automation, not GPU or presentation.' }, null, 2))
