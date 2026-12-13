import assert from 'node:assert/strict'
import { mkdirSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { chromium, expect } from '@playwright/test'
import { sampleAnimation, samplingRate } from './browser-animation-sampling.mjs'

// Run against a production preview. "before" also records the original jumps.
const [base = 'http://127.0.0.1:4184/', phase = 'after', output = 'artifacts/motion-audit/samples'] = process.argv.slice(2)
assert(['before', 'after'].includes(phase))
const directory = resolve(output, phase)
mkdirSync(directory, { recursive: true })
const browser = await chromium.launch({ executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH, ignoreDefaultArgs: ['--hide-scrollbars'] })
const result = { browser: browser.version(), loads: [], overlays: [], formats: [], segments: [], errors: [] }
const changed = phase === 'after'

async function openPage(path, viewport = { width: 320, height: 700 }, systemReduced = false) {
  const page = await browser.newPage({ viewport, colorScheme: 'dark', deviceScaleFactor: 1, reducedMotion: systemReduced ? 'reduce' : 'no-preference' })
  page.on('pageerror', error => result.errors.push(error.message))
  await page.goto(new URL(path, base).href)
  return page
}

async function delayedSkin(kind, layerName) {
  const sample = kind === 'sample'
  const page = await openPage(sample ? '?sample&mode=dark#default' : '?mode=dark#default')
  const navigation = page.getByRole('navigation', { name: sample ? '样板风格' : '组件库风格' })
  const title = page.getByRole('textbox', { name: sample ? '封面标题' : '文档标题' })
  const shell = page.locator(sample ? '.eu-proof-page' : '.eu-suite-shell')
  const root = page.locator(sample ? '.eu-proof-root' : '.eu-suite-root')
  const pattern = sample ? /\/assets\/glass-(?!skin-|collection-)[\w-]+\.js$/ : /\/assets\/reading-glass-[\w-]+\.js$/
  let release
  const loading = new Promise(resolve => { release = resolve })
  try {
    await title.waitFor()
    await page.route(pattern, async route => { await loading; await route.continue() })
    const request = page.waitForRequest(request => pattern.test(request.url()))
    await navigation.getByText('液态玻璃', { exact: true }).click()
    await request
    // Give React's delayed fallback the opportunity to paint on slow storage.
    await page.waitForTimeout(400)
    const visible = await shell.isVisible() && await title.isVisible()
    const during = { visible, library: await root.getAttribute('data-library') }
    if (changed) assert(visible, kind + ' form disappeared while the new skin loaded')
    if (layerName && visible) {
      const picker = layerName === '封面画幅'
      const label = layerName === '实现与来源' ? '查看实现' : '预览封面'
      const trigger = picker ? page.getByRole('button', { name: /封面画幅/ }) : page.getByRole('button', { name: label, exact: true })
      await trigger.click()
      const dialog = picker ? page.getByRole('listbox') : page.getByRole('dialog', { name: layerName })
      await expect(dialog).toBeVisible()
      const fetched = page.waitForResponse(response => pattern.test(response.url()))
      release()
      await (await fetched).finished()
      await page.waitForLoadState('networkidle')
      await expect(dialog).toBeVisible()
      await expect(root).toHaveAttribute('data-library', 'default')
      if (picker) await dialog.getByRole('option', { name: '方形 · 1:1' }).click()
      else await page.keyboard.press('Escape')
      await expect(dialog).toHaveCount(0)
      await expect(root).toHaveAttribute('data-library', 'glass')
      const returned = picker ? page.getByRole('combobox', { name: layerName }) : trigger
      if (picker) await expect(returned).toHaveValue('1:1')
      await expect(returned).toBeFocused()
      result.overlays.push({ title: layerName, stayedOpen: true, returnedFocus: true })
    } else {
      if (visible && sample) {
        await navigation.getByText('默认风格', { exact: true }).click()
        await expect(page).toHaveURL(/#default$/)
        await navigation.getByText('液态玻璃', { exact: true }).click()
        await title.fill('加载期间继续编辑')
        await title.press('ArrowLeft')
      }
      if (!layerName) await page.screenshot({ path: join(directory, kind + '-loading.png') })
      const caret = visible && sample ? await title.evaluate(input => input.selectionStart) : null
      release()
      await expect(page.locator(sample ? '.eu-proof-glass .eu-proof-fields input' : '.eu-reading-controls .dk-field input')).toBeVisible()
      if (visible && sample) {
        await expect(title).toHaveValue('加载期间继续编辑')
        await expect(title).toBeFocused()
        assert.equal(await title.evaluate(input => input.selectionStart), caret)
      }
      if (!layerName) {
        await page.screenshot({ path: join(directory, kind + '-loaded.png') })
        result.loads.push({ kind, during, caret })
      }
    }
  } finally { release(); await page.close() }
}

async function changeFormat(page, lib) {
  if (lib === 'glass') {
    await page.getByRole('combobox', { name: '封面画幅' }).press('Space')
    await page.keyboard.press('End')
    await page.keyboard.press('Enter')
  } else {
    await page.getByRole('button', { name: /封面画幅/ }).click()
    await page.getByRole('option', { name: '方形 · 1:1' }).click()
  }
}

async function traceCrop(page, lib, reverse) {
  const cover = page.locator('.eu-proof-mat .eu-proof-print')
  const trace = await cover.evaluateHandle((print, reverse) => {
    const native = document.querySelector('.eu-proof-fields select')
    const initial = print.getBoundingClientRect()
    const square = initial.height
    return { finished: new Promise(resolve => {
      const frames = []
      const ends = []
      let turn = null
      const onEnd = event => {
        if (event.target === print && event.propertyName === 'aspect-ratio') {
          ends.push({ tick: document.timeline.currentTime, duration: event.elapsedTime * 1000 })
        }
      }
      print.addEventListener('transitionend', onEnd)
      const observer = new MutationObserver(() => {
        observer.disconnect()
        const start = performance.now()
        function frame() {
          const t = performance.now() - start
          const r = print.getBoundingClientRect()
          const transition = print.getAnimations().find(a => a.transitionProperty === 'aspect-ratio')
          frames.push({
            tick: document.timeline.currentTime, elapsed: transition?.currentTime, t: Math.round(t),
            width: r.width, center: r.x + r.width / 2, opacity: getComputedStyle(print).opacity,
          })
          if (reverse && !turn && r.width <= initial.width - (initial.width - square) * .33) {
            // The visible picker initiated the change. Retarget the same
            // native form control at a measured intermediate width.
            turn = { t: Math.round(t), width: r.width, index: frames.length - 1 }
            native.value = '3:2'
            native.dispatchEvent(new Event('change', { bubbles: true }))
          }
          // The reversal starts on its sampled frame. A late first paint
          // can put the return transition beyond a fixed clock window.
          const targetWidth = reverse ? initial.width : square
          const atTarget = (!reverse || turn !== null) && Math.abs(r.width - targetWidth) < 1
          const settled = atTarget && (!transition || transition.playState === 'finished')
          // Keep the original observation window for late shifts and reduced motion.
          if ((t < 520 || !settled) && t < 5000) requestAnimationFrame(frame)
          else {
            print.removeEventListener('transitionend', onEnd)
            resolve({ initial: initial.width, square, turn, ends, frames, settled })
          }
        }
        frame()
      })
      observer.observe(print, { attributes: true, attributeFilter: ['style'] })
    }) }
  }, reverse)
  try {
    await changeFormat(page, lib)
    return await trace.evaluate(handle => handle.finished)
  } finally { await trace.dispose() }
}

// A slow compositor can skip the turn or the shortened return. Replay only
// when the actual transition ended on that tick and its remaining duration
// fits between the two paints. A missing transition must still fail.
function missedCropFrame({ turn, frames, ends, initial, square }, intermediates) {
  if (!turn) return false
  const atSquare = Math.abs(turn.width - square) < 1
  const index = atSquare ? turn.index : turn.index + 1
  const before = frames[index - 1], after = frames[index]
  const end = ends.find(event => event.tick === after?.tick)
  if (!before || !end?.duration) return false
  // At the turn, the new transition starts at time zero.
  const elapsed = atSquare ? before.elapsed : 0
  if (elapsed == null || after.tick - before.tick + elapsed < end.duration) return false
  if (atSquare) return before.width > initial - (initial - square) * .33
  return intermediates.length === 1 && intermediates[0] === before && Math.abs(after.width - initial) < 1
}

async function formMotion(lib, width, mode) {
  const page = await openPage('?sample&mode=dark' + (mode === 'app' ? '&motion=reduced' : '') + '#' + lib,
    { width, height: width === 640 ? 340 : 760 }, mode === 'system')
  try {
    const settings = page.locator('.eu-proof-fields')
    const title = settings.getByRole('textbox', { name: '封面标题' })
    await title.fill('')
    await expect(title).toHaveAttribute('aria-invalid', 'true')
    const submit = settings.locator(':scope > button')
    await expect(submit).toBeDisabled()
    await title.fill('山海之间 · LongUnbrokenTypeSpecimenWithManyLetters')
    const captionX = () => submit.evaluate(async button => {
      // The document rail's entry changes the whole form width on narrow screens.
      // Compare the caption at the same settled gutter in both button states.
      await new Promise(requestAnimationFrame)
      const gutter = button.ownerDocument.documentElement.getAnimations()
        .filter(animation => animation.transitionProperty === '--eu-doc-reveal')
      await Promise.allSettled(gutter.map(animation => animation.finished))
      const text = document.createTreeWalker(button, NodeFilter.SHOW_TEXT).nextNode()
      const range = document.createRange()
      range.selectNodeContents(text)
      return range.getBoundingClientRect().left - button.getBoundingClientRect().left
    })
    const readyX = await captionX()
    const state = text => page.locator('.eu-proof-states').getByText(text, { exact: true })
    await state('禁用').click()
    await expect(submit).toBeDisabled()
    await state('等待').click()
    await expect(submit).toHaveText('准备预览')
    await title.press('Enter')
    await expect(page.getByRole('dialog')).toHaveCount(0)
    const labelShift = Math.abs(await captionX() - readyX)
    if (changed) assert(labelShift <= 1, lib + ' busy caption moved ' + labelShift + 'px')
    const loops = await submit.evaluate(button => button.getAnimations({ subtree: true }).filter(a => a.effect.getTiming().iterations === Infinity).length)
    if (mode !== 'full') assert.equal(loops, 0)
    await state('正常').click()

    const run = () => traceCrop(page, lib, mode === 'full')
    for (const rate of [1, samplingRate]) {
      const path = rate === 1 ? await run() : await sampleAnimation(page, run, rate)
      const record = { lib, width, mode, labelShift, loops, rate, ...path }
      const intermediates = path.frames.filter(frame => frame.width > path.square + 1 && frame.width < path.initial - 1)
      const replay = changed && mode === 'full' && rate === 1 && missedCropFrame(path, intermediates)
      if (replay) {
        result.missedFrames ??= []
        result.missedFrames.push(record)
      } else result.formats.push(record)
      if (changed) assert(path.settled, 'The crop did not settle at the requested width')
      const centers = path.frames.map(frame => frame.center)
      assert(Math.max(...centers) - Math.min(...centers) <= 1, 'The crop moved off center')
      assert(path.frames.every(frame => frame.opacity === '1'), 'The crop changed opacity')
      if (changed && mode === 'full') {
        assert(Math.abs(path.frames.at(-1).width - path.initial) < 1, 'The crop did not return to its original format')
        if (replay) continue
        assert(intermediates.length >= 2 && path.turn.width > path.square + 1, 'The crop must reverse from an intermediate width')
      }
      if (mode !== 'full') {
        assert.equal(intermediates.length, 0)
        assert(Math.abs(path.frames.at(-1).width - path.square) < 1)
      }
      break
    }
  } finally { await page.close() }
}

async function checkStateIndicator(preference) {
  const page = await openPage('?sample' + (preference === 'app' ? '&motion=reduced' : '') + '#default',
    { width: 390, height: 720 }, preference === 'system')
  try {
    const group = page.getByRole('radiogroup', { name: '预览按钮状态' })
    const first = group.getByRole('radio').first()
    await first.focus()
    await page.keyboard.press('ArrowRight')
    await expect(group.getByRole('radio', { name: '禁用' })).toBeFocused()
    await page.keyboard.press('Space')
    await expect(group.getByRole('radio', { name: '禁用' })).toBeChecked()
    await group.evaluate(node => Promise.all(node.getAnimations({ subtree: true }).map(a => a.finished)))
    const trace = await group.evaluate(async node => {
      const buttons = node.querySelectorAll('button')
      const x = () => new DOMMatrixReadOnly(getComputedStyle(node, '::before').transform).m41
      const start = x()
      buttons[2].click()
      await Promise.resolve()
      const end = x()
      const movement = node.getAnimations({ subtree: true }).find(a => a.transitionProperty === 'transform')
      if (movement) {
        movement.pause()
        movement.currentTime = movement.effect.getTiming().duration / 2
      }
      const middle = x()
      buttons[1].click()
      await Promise.resolve()
      const turn = x()
      await Promise.all(node.getAnimations({ subtree: true }).map(a => a.finished))
      return { start, end, middle, turn, rest: x(), moving: !!movement,
        step: buttons[2].offsetLeft - buttons[1].offsetLeft }
    })
    assert.equal(trace.moving, preference === 'full')
    if (trace.moving) {
      assert(trace.middle > trace.start + 1 && trace.middle < trace.start + trace.step - 1)
      assert(Math.abs(trace.turn - trace.middle) < 1, 'Selection must turn from its painted position')
    } else assert(Math.abs(trace.end - trace.start - trace.step) < 1)
    assert(Math.abs(trace.rest - trace.start) < 1)
    result.segments.push({ preference, ...trace })
  } finally { await page.close() }
}

try {
  if (changed) for (const preference of ['full', 'app', 'system']) await checkStateIndicator(preference)
  await delayedSkin('sample')
  await delayedSkin('reading')
  if (changed) for (const layer of ['封面预览', '实现与来源', '封面画幅']) await delayedSkin('sample', layer)
  for (const lib of ['default', 'glass']) {
    for (const [width, motion] of [[1280, 'full'], [320, 'full'], [640, 'app'], [320, 'system']]) await formMotion(lib, width, motion)
  }
  assert.deepEqual(result.errors, [])
  console.log(phase, result.loads.length, 'delayed switches,', result.overlays.length, 'retained panels,', result.formats.length, 'cover traces')
} finally {
  await browser.close()
  writeFileSync(join(directory, 'checks.json'), JSON.stringify(result, null, 2) + '\n')
}
