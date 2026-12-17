import { gallerySize } from './gallery-inventory.mjs'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { mkdirSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { chromium, expect } from '@playwright/test'
import { sampleAnimation, samplingRate } from './browser-animation-sampling.mjs'
import { checkChoiceStates } from './check-choice-states.mjs'
import { checkSliderGeometry } from './check-slider-geometry.mjs'
import { checkAccordionExit } from './check-accordion-exit.mjs'
import { checkProgressMotion } from './check-progress-motion.mjs'
import { checkMotionChange } from './check-motion-change.mjs'
import { checkTooltipLettering } from './check-tooltip-lettering.mjs'
import { checkNarrowFields } from './check-narrow-fields.mjs'
import { checkHostTypography } from './check-host-typography.mjs'
import { checkFormActions } from './check-form-actions.mjs'
import { checkSelectReturn } from './check-select-return.mjs'

const [origin = 'http://127.0.0.1:4184/', phase = 'after', output = 'artifacts/motion-audit/default'] = process.argv.slice(2)
assert(['before', 'after'].includes(phase))
const directory = resolve(output, phase)
mkdirSync(directory, { recursive: true })
const browser = await chromium.launch({ executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH })
const page = await browser.newPage({ viewport: { width: 1080, height: 760 } })
const report = { phase, browser: browser.version(), overlays: [], drawerGestures: [], disclosure: [], buttons: [], reduced: [], errors: [] }
page.on('pageerror', error => report.errors.push(error.message))

const cases = [
  { name: 'Select', trigger: '远山蓝', root: '.select__popover' },
  { name: 'Popover', trigger: '点开浮层', root: '.popover' },
  { name: 'Tooltip', trigger: '悬停提示', root: '.tooltip', hover: true },
  { name: 'Modal', trigger: '打开弹窗', root: '.modal__container', panel: '.modal__dialog' },
  { name: 'Drawer', trigger: '版面设置', root: '.drawer__content', panel: '.drawer__dialog', shade: '.drawer__backdrop' },
]

async function openOverlay(item, trigger) {
  if (item.hover) {
    await page.mouse.move(1, 1)
    await trigger.hover()
  } else {
    await trigger.click()
  }
}

async function checkOverlay(item) {
  const trigger = page.getByRole('button', { name: item.trigger, exact: item.name !== 'Select' }).first()
  const panel = page.locator(item.root)
  await trigger.scrollIntoViewIfNeeded()
  await openOverlay(item, trigger)
  await expect.poll(() => panel.evaluate(el => Number(getComputedStyle(el).opacity))).toBeGreaterThan(.99)
  await page.keyboard.press('Escape')
  await expect(panel).toHaveCount(0)
  const unobserved = []
  let trace
  for (let attempt = 0; attempt < 3; attempt++) {
    // Close on a specific painted frame. Playwright's actionability waiting
    // would otherwise skip the exact interruption we're trying to measure.
    const probe = await page.evaluateHandle(item => ({ done: new Promise(resolve => {
      const frames = []
      const start = performance.now()
      let before
      function sample() {
        const root = document.querySelector(item.root)
        if (root) {
          const panel = item.panel ? root.querySelector(item.panel) : root
          const shade = item.shade ? document.querySelector(item.shade) : root
          const sample = {
            time: Math.round(performance.now() - start),
            opacity: Number(getComputedStyle(shade).opacity),
            left: panel.getBoundingClientRect().left,
            exiting: root.hasAttribute('data-exiting'),
          }
          if (item.name === 'Modal' && sample.exiting) {
            const backdrop = root.closest('.modal__backdrop')
            sample.exitTimings = [backdrop, root, panel].map(el => {
              const css = getComputedStyle(el)
              return [css.transitionDuration, css.transitionTimingFunction]
            })
          }
          frames.push(sample)
          if (!before && sample.opacity >= .22 && sample.opacity <= .8) {
            before = sample
            document.activeElement.dispatchEvent(new KeyboardEvent('keydown', {
              key: 'Escape', code: 'Escape', bubbles: true, cancelable: true,
            }))
          }
        }
        if ((!root && before) || performance.now() - start > 2200) {
          resolve({ before, frames, closed: !root, width: document.documentElement.clientWidth })
        } else requestAnimationFrame(sample)
      }
      requestAnimationFrame(sample)
    }) }), item)
    const dismiss = async () => {
      await openOverlay(item, trigger)
      return probe.evaluate(state => state.done)
    }
    // A reversed transition can finish between two paints. Only slow the
    // browser clock after a real dismissal with no observable exit frame.
    const rate = unobserved.length ? samplingRate : 1
    try {
      trace = rate === 1 ? await dismiss() : await sampleAnimation(page, dismiss, rate)
      trace.rate = rate
    } finally { await probe.dispose() }
    if (trace.closed && trace.before) {
      if (trace.frames.some(frame => frame.exiting)) break
      unobserved.push(trace)
      continue
    }
    await page.keyboard.press('Escape')
    await expect(panel).toHaveCount(0)
  }
  if (unobserved.length) {
    report.unobservedExits ??= []
    report.unobservedExits.push({ name: item.name, attempts: unobserved })
  }
  assert(trace.closed && trace.before, item.name + ' did not capture a mid-entry dismissal')
  const exit = trace.frames.filter(frame => frame.exiting)
  assert(exit.length, item.name + ' had no observed exiting frame')
  const rebound = Math.max(0, ...exit.map(frame => frame.opacity - trace.before.opacity))
  const excessTravel = item.name === 'Drawer' ? Math.max(0, ...trace.frames.map(frame => frame.left - trace.width)) : 0
  if (phase === 'after') {
    if (item.name === 'Modal') {
      // The backdrop contains the fading container. A fast ease-out on each
      // used to multiply to just 4% visible opacity halfway through dismissal.
      const [backdrop, container, panel] = exit[0].exitTimings
      assert.deepEqual(backdrop, container, 'The scrim and container must retire together')
      assert.deepEqual(container, panel, 'The panel movement must finish with the fade')
      assert(parseFloat(backdrop[0]) >= .16, 'The full exit must leave time to see its middle frames')
    }
    assert(rebound < .08, item.name + ' flashed on interruption: ' + rebound)
    assert(excessTravel <= 1, 'The drawer started past the viewport edge by ' + excessTravel + 'px')
  }
  report.overlays.push({ name: item.name, rebound, excessTravel, ...trace })
}

async function checkDisclosure(width) {
  await page.setViewportSize({ width, height: 700 })
  const accordion = page.locator('[data-component="accordion"] .accordion')
  await accordion.scrollIntoViewIfNeeded()
  const result = await accordion.evaluate(async root => {
    const buttons = root.querySelectorAll('button')
    const panels = root.querySelectorAll('.accordion__panel')
    const panel = panels[1]
    const body = panel.querySelector('.accordion__body-inner')
    const originalText = body.textContent
    const originalWidth = root.style.width
    // Stress the actual component with a longer paragraph and a narrowing
    // parent. The ordinary gallery text seldom rewraps during expansion.
    root.style.width = '270px'
    body.textContent = '用键盘逐项调整设置。Text wraps while this section is expanding. '.repeat(4)
    const frames = []
    const start = performance.now()
    let narrowed = false
    buttons[1].click()
    await new Promise(done => {
      function sample() {
        const time = performance.now() - start
        const height = panel.getBoundingClientRect().height
        frames.push({ time, height, natural: panel.scrollHeight, opacity: Number(getComputedStyle(panel).opacity),
          target: panel.style.getPropertyValue('--disclosure-panel-height') })
        if (!narrowed && height > 0 && panel.style.getPropertyValue('--disclosure-panel-height') !== 'auto') {
          root.style.width = '165px'
          narrowed = true
        }
        if (time >= 470) done()
        else requestAnimationFrame(sample)
      }
      requestAnimationFrame(sample)
    })
    const settle = frames.findIndex((frame, index) => index > 0 && frame.target === 'auto' && frames[index - 1].target !== 'auto')
    const settleJump = settle > 0 ? Math.abs(frames[settle].height - frames[settle - 1].height) : null
    const minOpacity = Math.min(...frames.filter(frame => frame.height > 1).map(frame => frame.opacity))
    body.textContent = originalText
    root.style.width = originalWidth
    return { narrowed, settleJump, minOpacity, frames, intrinsic: CSS.supports('height', 'calc-size(auto, size)') }
  })
  assert(result.narrowed && result.settleJump !== null, 'Did not observe a wrap followed by natural height')
  if (phase === 'after') {
    assert(result.minOpacity >= .99, 'The unfolding copy faded')
    if (result.intrinsic) assert(result.settleJump < 3, 'The height jumped after rewrapping: ' + result.settleJump)
  }
  const first = accordion.getByRole('button', { name: '颜色与主题' })
  const second = accordion.getByRole('button', { name: '交互与动效' })
  await first.press('Enter')
  await expect(first).toHaveAttribute('aria-expanded', 'true')
  await second.press('Enter')
  await first.press('Enter')
  await expect(first).toHaveAttribute('aria-expanded', 'true')
  await expect(accordion.locator('.accordion__panel').nth(1)).toHaveAttribute('hidden', 'until-found')
  await expect(first).toBeFocused()
  report.disclosure.push({ width, ...result })
}

async function settleDocumentGutter() {
  // Compare button states with the same document gutter. The first actual
  // pointer entering the viewport can reserve it on a fresh navigation.
  await page.mouse.move(100, 100)
  const documentRail = page.locator('body > .eu-document-scrollbar')
  if (await documentRail.count()) await expect(documentRail).toHaveCSS('opacity', '1')
}

async function checkButtonRow(width) {
  const row = page.locator('[data-component="buttons"] .eu-show-button-line').first()
  const primary = row.locator('button').first()
  const secondary = row.locator('button').last()
  const geometry = () => row.locator('button').evaluateAll(buttons => buttons.map(button =>
    [button.offsetLeft, button.offsetTop, button.offsetWidth, button.offsetHeight, button.scrollWidth - button.clientWidth]))
  await settleDocumentGutter()
  await row.scrollIntoViewIfNeeded()
  const idle = await geometry()
  await primary.click()
  await expect(primary).toHaveAttribute('data-pending', 'true')
  const pending = await geometry()
  await expect(primary).toHaveText('完成，再试一次')
  const done = await geometry()
  await secondary.click()
  await expect(secondary).toHaveAttribute('aria-pressed', 'true')
  const selected = await geometry()
  if (phase === 'after') {
    for (const state of [pending, done, selected]) assert.deepEqual(state, idle, 'Button layout shifted')
    assert(idle.every(geometry => geometry[4] <= 1), 'Button text clipped')
  }
  report.buttons.push({ width, idle, pending, done, selected })
}

async function checkDrawerGesture(placement) {
  const url = new URL('./review/', origin)
  url.searchParams.set('case', 'controls')
  url.searchParams.set('drawer', placement)
  const horizontal = placement === 'left' || placement === 'right'
  const direction = placement === 'left' || placement === 'top' ? -1 : 1
  const panel = page.getByRole('dialog')
  const opener = page.getByRole('button', { name: '打开抽屉' })
  const requests = page.locator('[data-close-requests]')
  const result = { placement }
  const coordinate = async () => panel.evaluate((element, horizontal) => {
    const box = element.getBoundingClientRect()
    return horizontal ? box.x : box.y
  }, horizontal)

  async function settle() {
    await page.waitForFunction(() => {
      const shade = document.querySelector('.drawer__backdrop')
      const wrapper = document.querySelector('.drawer__content')
      const panel = document.querySelector('.drawer__dialog')
      if (!panel || wrapper.hasAttribute('data-exiting') || Number(getComputedStyle(shade).opacity) < .999) return false
      return [panel, wrapper, shade].every(element => !element.hasAttribute('data-entering') &&
        !element.getAnimations().some(animation => animation.pending || animation.playState === 'running'))
    })
  }

  async function open(behavior) {
    await page.goto(url.href)
    await page.getByRole('combobox', { name: '关闭行为' }).selectOption(behavior)
    await opener.click()
    await settle()
    await expect(panel).toHaveAttribute('data-consumer-ref', 'attached')
    return coordinate()
  }

  async function drag(fraction) {
    const box = await panel.boundingBox()
    const grip = await panel.locator(placement === 'top' ? '.drawer__footer' : '.drawer__header').boundingBox()
    const distance = (horizontal ? box.width : box.height) * fraction
    // A right-aligned close button owns the end of the header. Start in its
    // free centre for every placement, leaving room for a 38% gesture.
    const x = grip.x + grip.width / 2
    const y = grip.y + grip.height / 2
    assert(await panel.evaluate((el, point) => {
      const hit = document.elementFromPoint(point.x, point.y)
      return el.contains(hit) && !hit?.closest('button')
    }, { x, y }), 'The drawer drag must start on a non-interactive grip')
    await page.mouse.move(x, y)
    await page.mouse.down()
    await page.mouse.move(x + (horizontal ? direction * distance : 0), y + (horizontal ? 0 : direction * distance), { steps: 6 })
    await expect(panel).toHaveAttribute('data-consumer-pointer', 'mouse')
    return coordinate()
  }

  if (horizontal) {
    const origin = await open('veto')
    const box = await panel.boundingBox()
    const heading = await panel.locator('.drawer__header').boundingBox()
    const edge = placement === 'right' ? box.x + 2 : box.x + box.width - 2
    const y = heading.y + heading.height - 3
    await page.mouse.move(edge, y)
    await page.mouse.down()
    await page.mouse.move(edge - direction * 50, y)
    await page.mouse.up()
    await page.mouse.move(edge + direction * 74, y)
    await page.mouse.move(edge + direction * 145, y)
    result.hoverAfterRelease = Math.abs(await coordinate() - origin)
    assert(result.hoverAfterRelease < 1, placement + ' followed a released pointer')
    await expect(requests).toHaveAttribute('data-close-requests', '0')
  }

  const lockedOrigin = await open('lock')
  await drag(.12)
  await expect(panel).toHaveAttribute('data-consumer-cancel', 'mouse')
  await page.mouse.up()
  await settle()
  result.lockedOffset = Math.abs(await coordinate() - lockedOrigin)
  assert(result.lockedOffset < 1, placement + ' kept its offset when dismissing was disabled')
  await expect(requests).toHaveAttribute('data-close-requests', '0')

  const vetoOrigin = await open('veto')
  result.heldOffset = Math.abs(await drag(.38) - vetoOrigin)
  assert(result.heldOffset > 10, placement + ' did not follow the pointer')
  await page.mouse.up()
  await expect(requests).toHaveAttribute('data-close-requests', '1')
  await settle()
  result.vetoOffset = Math.abs(await coordinate() - vetoOrigin)
  assert(result.vetoOffset < 1, placement + ' stayed displaced after the parent kept it open')

  const reopenOrigin = await open('reopen')
  await drag(.38)
  const sample = await panel.evaluateHandle(element => ({ done: new Promise(resolve => {
    const start = performance.now()
    const wrapper = element.closest('.drawer__content')
    const shade = element.closest('.drawer__backdrop')
    const frames = []
    let exited = false
    function frame() {
      const time = performance.now() - start
      const rect = element.getBoundingClientRect()
      const exiting = wrapper.hasAttribute('data-exiting')
      exited ||= exiting
      frames.push({ time, x: rect.x, y: rect.y, opacity: Number(getComputedStyle(shade).opacity), exiting })
      if ((exited && !exiting && time > 460) || time > 2000) {
        resolve({ frames, exited, sameNode: element === document.querySelector('.drawer__dialog') })
      } else requestAnimationFrame(frame)
    }
    requestAnimationFrame(frame)
  }) }))
  await page.mouse.up()
  try { result.reopen = await sample.evaluate(probe => probe.done) }
  finally { await sample.dispose() }
  assert(result.reopen.exited && result.reopen.sameNode, placement + ' did not reverse its mounted drawer')
  await settle()
  result.reopenOffset = Math.abs(await coordinate() - reopenOrigin)
  assert(result.reopenOffset < 1, placement + ' retained a dragged offset after reopening')
  assert.equal(await panel.evaluate(element => element.style.transform), 'rotate(0deg)')

  await open('close')
  await drag(.38)
  await page.mouse.up()
  await expect(panel).toHaveCount(0)
  await expect(opener).toBeFocused()
  report.drawerGestures.push(result)
}

async function checkReducedPalette() {
  const root = page.locator('.eu-suite-root')
  const target = await root.getAttribute('data-eu-mode') === 'light' ? 'dark' : 'light'
  // Sub-millisecond transitions can still run on every inherited color and
  // leave controls showing the previous theme's text for several frames.
  const events = await page.locator('[data-component="buttons"]').evaluateHandle(card => {
    const log = []
    const record = event => log.push(event.propertyName)
    card.addEventListener('transitionrun', record)
    return { log, stop: () => card.removeEventListener('transitionrun', record) }
  })
  try {
    await page.locator('[data-eu-theme-toggle]').press('Space')
    await expect(root).toHaveAttribute('data-eu-mode', target)
    const transitions = await events.evaluate(async ({ log }) => {
      await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))
      return log
    })
    assert.equal(transitions.length, 0, 'Unexpected reduced transitions: ' + [...new Set(transitions)].join(', '))
    return target
  } finally {
    await events.evaluate(({ stop }) => stop())
    await events.dispose()
  }
}

try {
  const entry = new URL(origin)
  entry.hash = 'default'
  const response = await page.goto(entry.href)
  report.entry = createHash('sha256').update(await response.body()).digest('hex')
  await expect(page.locator('[data-component]')).toHaveCount(gallerySize('default'))
  for (const item of cases) await checkOverlay(item)
  for (const width of [1080, 320]) {
    await page.reload()
    await checkDisclosure(width)
    await checkButtonRow(width)
  }
  for (const mode of ['system', 'app']) {
    await page.emulateMedia({ reducedMotion: mode === 'system' ? 'reduce' : 'no-preference' })
    entry.searchParams.set('motion', mode === 'app' ? 'reduced' : 'system')
    await page.goto(entry.href)
    await expect(page.locator('.eu-suite-root')).toHaveAttribute('data-reduce-motion', 'true')
    const trigger = page.locator('[data-component="accordion"]').getByRole('button', { name: '交互与动效' })
    await trigger.press('Enter')
    const panel = page.locator('[data-component="accordion"] .accordion__panel').nth(1)
    await expect(panel).toHaveAttribute('data-expanded', 'true')
    const duration = await panel.evaluate(el => parseFloat(getComputedStyle(el).transitionDuration))
    assert(duration < .002)
    const like = page.locator('[data-component="buttons"]').getByRole('button', { name: /^(已)?收藏$/ })
    await settleDocumentGutter()
    await like.hover()
    const bounds = await like.boundingBox()
    await page.mouse.move(bounds.x + bounds.width / 2, bounds.y + bounds.height / 2)
    await page.mouse.down()
    await expect(like).toHaveAttribute('data-pressed', 'true')
    const pressIdentity = await like.evaluate(button => new DOMMatrix(getComputedStyle(button).transform === 'none'
      ? undefined : getComputedStyle(button).transform).isIdentity)
    await page.mouse.up()
    await expect(like).toHaveAttribute('aria-pressed', 'true')
    if (phase === 'after') assert(pressIdentity, mode + ' reduction still scales the button')
    const palette = phase === 'after' ? await checkReducedPalette() : undefined
    report.reduced.push({ mode, duration, pressIdentity, palette })
  }
  if (phase === 'after') {
    await page.emulateMedia({ reducedMotion: 'no-preference' })
    await page.setViewportSize({ width: 1080, height: 760 })
    for (const placement of ['left', 'right', 'top', 'bottom']) await checkDrawerGesture(placement)
    report.choices = await checkChoiceStates(page, origin)
    report.sliders = await checkSliderGeometry(browser, origin)
    await checkAccordionExit(page, origin)
    await checkProgressMotion(page, origin)
    await checkMotionChange(page, origin)
    await checkTooltipLettering(page, origin)
    await checkNarrowFields(page, origin)
    await checkHostTypography(page, origin)
    await checkSelectReturn(page, origin)
    await checkFormActions(page, origin)
  }
  assert.deepEqual(report.errors, [])
  console.log(phase, report.overlays.map(({ name, rebound }) => name + ' ' + rebound.toFixed(3)).join(', '),
    'wrap jumps', report.disclosure.map(row => row.settleJump.toFixed(2)).join(', '),
    'drawer gestures', report.drawerGestures.map(row => row.placement).join(', '))
} finally {
  writeFileSync(join(directory, 'default.json'), JSON.stringify(report, null, 2) + '\n')
  await browser.close()
}
