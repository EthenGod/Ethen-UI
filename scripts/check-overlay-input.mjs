import assert from 'node:assert/strict'
import { expect } from '@playwright/test'

const cases = [
  ['modal', '打开弹窗', '创建项目', 'Enter'],
  ['popover', '点开浮层', '粉色', 'click'],
  ['sheet', '版面设置', '应用排版', 'Enter'],
  ['glass-sheet', '打开侧边面板', '面板自动同步', 'Space'],
]

function observeExit(control, { trigger, keyboard }) {
  const layer = control.closest('.modal__backdrop, .drawer__backdrop, .popover, .eu-glass-overlay')
  // React Aria exposes the switch through its visually hidden input.
  const hitArea = control.closest('label') ?? control
  const rect = hitArea.getBoundingClientRect()
  const result = { activations: 0, exit: null, pressedAgain: false }
  function nextPress(event) {
    if (event.key !== 'Enter' && event.key !== ' ') return
    document.removeEventListener('keydown', nextPress, true)
    result.pressedAgain = !layer.isConnected && event.target === trigger
  }
  if (keyboard) document.addEventListener('keydown', nextPress, true)
  for (const event of ['click', 'change']) control.addEventListener(event, () => result.activations++)
  // Read the first exit, even when the next input arrives on a late frame.
  const observer = new MutationObserver(() => {
    if (!layer.hasAttribute('data-exiting')) return
    observer.disconnect()
    queueMicrotask(() => {
      const target = document.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2)
      result.exit = {
        stillFocused: control === document.activeElement,
        stillClickable: hitArea.contains(target),
        shielded: layer.contains(target),
        scrollLocked: getComputedStyle(document.documentElement).overflow === 'hidden',
      }
    })
  })
  observer.observe(layer, { attributes: true, attributeFilter: ['data-exiting'] })
  return result
}

// Change the timing and target of a real CSS transition after React Aria has
// subscribed to the original finished promise. Leave the replacement running
// past the other surface's exit, then finish it without a wall-clock race.
async function replaceExit(page, trigger, glass) {
  await trigger.press('Enter')
  const panel = page.locator(glass ? '.dk-dialog' : '.modal__container')
  await expect(panel).toBeVisible()
  await expect.poll(() => panel.evaluate(el => !el.closest('[data-entering]') && !el.getAnimations().length)).toBe(true)
  const locked = () => page.evaluate(() => getComputedStyle(document.documentElement).overflow === 'hidden')
  await panel.evaluate(el => el.style.setProperty('transition-duration', '8s', 'important'))
  await page.keyboard.press('Escape')
  await expect(panel).toHaveAttribute('data-exiting')
  const evidence = await panel.evaluate(async (el, glass) => {
    const name = glass ? 'transform' : 'opacity'
    const transition = () => el.getAnimations().find(a => a.transitionProperty === name)
    const original = transition()
    const cancelled = original.finished.then(() => false, () => true)
    el.style.setProperty(name, glass ? 'translateY(24px) scale(.9)' : '.22', 'important')
    const replacement = transition()
    const shade = glass ? el.parentElement.querySelector('.eu-glass-shade') : el.parentElement
    await Promise.allSettled(shade.getAnimations().map(a => a.finished))
    await new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done)))
    return {
      replaced: replacement !== original && await cancelled,
      retained: el.isConnected && replacement?.playState === 'running',
      material: !glass || !!el.style.getPropertyValue('--dk-glass-optics'),
    }
  }, glass)
  assert.deepEqual(evidence, { replaced: true, retained: true, material: true })
  assert(await locked(), 'the replacement keeps the scroll lock')
  await panel.evaluate(el => { for (const animation of el.getAnimations()) animation.finish() })
  await expect(panel).toHaveCount(0)
  await expect(trigger).toBeFocused()
  await expect.poll(locked).toBe(false)
  return evidence
}

// A zero-rate decoration reports "running" even after the actual exit
// finishes. Leave it attached through dismissal to exercise the real lock.
async function checkFrozenEffect(page, trigger, glass) {
  await trigger.press('Enter')
  const panel = page.locator(glass ? '.dk-dialog' : '.modal__container')
  await expect(panel).toBeVisible()
  await expect.poll(() => panel.evaluate(el => !el.closest('[data-entering]') && !el.getAnimations().length)).toBe(true)
  const state = await panel.evaluate(async el => {
    const effect = el.animate({ outlineOffset: ['0px', '1px'] }, 800)
    effect.playbackRate = 0
    await effect.ready
    return effect.playState
  })
  await page.keyboard.press('Escape')
  await expect(panel).toHaveCount(0)
  await expect(trigger).toBeFocused()
  await expect.poll(() => page.evaluate(() => getComputedStyle(document.documentElement).overflow)).not.toBe('hidden')
  return state
}

// A host decoration can stay at half progress indefinitely, even though
// its playState is "running". Only the material and shade own the exit.
async function checkScrollTimeline(page, trigger) {
  if (!await page.evaluate(() => typeof ScrollTimeline === 'function')) return false
  await trigger.press('Enter')
  const panel = page.locator('.eu-glass-overlay > .dk-dialog')
  await expect(panel).toBeVisible()
  await expect.poll(() => panel.evaluate(el => !el.closest('[data-entering]') && !el.getAnimations().length)).toBe(true)
  const decoration = await panel.evaluateHandle(el => {
    const source = document.createElement('div')
    source.style.cssText = 'position:absolute;width:8px;height:50px;overflow:auto;visibility:hidden'
    const content = document.createElement('div')
    content.style.height = '250px'
    source.append(content)
    el.append(source)
    source.scrollTop = 100
    return el.animate({ outlineOffset: ['1px', '4px'] }, { timeline: new ScrollTimeline({ source }), duration: 'auto' })
  })
  await expect.poll(() => decoration.evaluate(a => a.playState === 'running' &&
    Math.abs(a.effect.getComputedTiming().progress - .5) < .05)).toBe(true)
  await page.keyboard.press('Escape')
  await expect(panel).toHaveCount(0)
  await expect(trigger).toBeFocused()
  await expect.poll(() => page.evaluate(() => getComputedStyle(document.documentElement).overflow)).not.toBe('hidden')
  await decoration.dispose()
  return true
}

export async function checkOverlayInput(browser, baseUrl) {
  const page = await browser.newPage({ viewport: { width: 1240, height: 862 }, reducedMotion: 'no-preference' })
  const evidence = {}
  try {
    for (const [example, label, action, repeat] of cases) {
      const glass = example.startsWith('glass-')
      await page.goto(baseUrl + '?mode=light#' + (glass ? 'glass' : 'default'))
      const trigger = page.getByRole('button', { name: label, exact: true })
      if (repeat === 'click') {
        // Enter the page before taking the reference position. The first
        // pointer movement reveals the document rail.
        await page.mouse.move(32, 170)
        await expect.poll(() => page.evaluate(() => {
          const root = document.documentElement
          return !root.hasAttribute('data-eu-document-rail') ||
            Number(getComputedStyle(document.querySelector('.eu-document-scrollbar')).getPropertyValue('--eu-doc-reveal')) === 1
        })).toBe(true)
      }
      await trigger.evaluate(el => el.scrollIntoView({ block: 'center', behavior: 'instant' }))
      const gutter = () => page.evaluate(() => document.documentElement.hasAttribute('data-eu-document-gap'))
      const before = await gutter()
      await trigger.press('Space')
      const control = page.getByRole('dialog').getByRole(glass ? 'switch' : 'button', { name: action, exact: true })
      await expect(control).toBeVisible()
      await expect.poll(() => control.evaluate(el => !el.closest('[data-entering]'))).toBe(true)
      await control.focus()
      await expect(control).toBeFocused()
      await expect.poll(() => control.evaluate(el => {
        const hitArea = el.closest('label') ?? el
        const box = hitArea.getBoundingClientRect()
        return hitArea.contains(document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2))
      }), { message: example + ' is ready for input' }).toBe(true)
      const opener = await trigger.elementHandle()
      const sample = await control.evaluateHandle(observeExit, { trigger: opener, keyboard: repeat !== 'click' })
      await opener.dispose()
      const rect = await control.boundingBox()
      const top = await page.evaluate(() => scrollY)
      assert.equal(await gutter(), before, example + ' starts with the existing page gutter')
      await page.keyboard.press('Escape')
      if (repeat === 'click') await page.mouse.click(rect.x + rect.width / 2, rect.y + rect.height / 2)
      else await page.keyboard.press(repeat)
      const { pressedAgain } = await sample.jsonValue()
      if (pressedAgain) {
        // A busy frame can finish the exit before keydown. A real new press
        // on the restored trigger must open a fresh dialog and close normally.
        await expect(page.getByRole('dialog')).toHaveCount(1)
        await page.keyboard.press('Escape')
      }
      await expect(page.locator('[role="dialog"]'), example + ' releases its dialog').toHaveCount(0)
      await expect(trigger).toBeFocused()
      evidence[example] = await sample.jsonValue()
      await sample.dispose()
      assert.equal(evidence[example].activations, 0, example + ' blocks its old controls')
      assert.deepEqual(evidence[example].exit, {
        stillFocused: false, stillClickable: false, shielded: true, scrollLocked: true,
      }, example)
      await expect.poll(() => page.evaluate(() => scrollY)).toBe(top)
      assert.equal(await gutter(), before, example + ' ends with the existing page gutter')
      if (example === 'modal' || glass) {
        evidence[example].replacement = await replaceExit(page, trigger, glass)
        evidence[example].frozen = await checkFrozenEffect(page, trigger, glass)
      }
      if (glass) evidence[example].scrollTimeline = await checkScrollTimeline(page, trigger)
      if (example === 'modal') await expect(page.getByText('项目已创建', { exact: true })).toHaveCount(0)
      if (example === 'popover') await expect(page.getByText('当前选择：蓝色', { exact: true })).toBeVisible()
    }
    return evidence
  } finally {
    await page.close()
  }
}
