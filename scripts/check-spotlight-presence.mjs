import assert from 'node:assert/strict'
import { expect } from '@playwright/test'

// Freeze the animation created by a real interaction, before its first paint.
async function holdNext(dialog, phase) {
  await dialog.evaluate((node, next) => {
    new MutationObserver((_, observer) => {
      if (node.dataset.presence !== next) return
      const tween = node.getAnimations().find(a => '--eu-spot-strength' in a.effect.getKeyframes()[0])
      if (!tween) return
      observer.disconnect()
      tween.pause()
      tween.currentTime = 0
    }).observe(node, { attributes: true, attributeFilter: ['data-presence'] })
  }, phase)
}

async function frame(dialog, fraction) {
  await expect.poll(() => dialog.evaluate(node => node.getAnimations().some(a => a.playState === 'paused'))).toBe(true)
  return dialog.evaluate((node, part) => {
    const animation = node.getAnimations().find(a => a.playState === 'paused')
    const duration = animation.effect.getComputedTiming().duration
    animation.currentTime = duration * part
    const css = getComputedStyle(node)
    const alphaOf = color => {
      const context = document.createElement('canvas').getContext('2d')
      context.fillStyle = color
      context.fillRect(0, 0, 1, 1)
      return context.getImageData(0, 0, 1, 1).data[3] / 255
    }
    const surfaces = ['.eu-spot-bar', '.eu-spot-panel'].map(selector => {
      const el = node.querySelector(selector), lens = el.querySelector('.eu-search-material')
      const filter = lens && getComputedStyle(lens, '::before').backdropFilter
      const fragment = filter?.match(/url\(["']?[^)]*#([^"')]+)["']?\)/)?.[1]
      const alpha = filter?.match(/opacity\(([\d.e+-]+)(%)?\)/)
      return { paint: Number(getComputedStyle(el).opacity), lens: lens && Number(getComputedStyle(lens).opacity),
        filtered: !!filter && filter !== 'none', hasMap: !!fragment && !!document.getElementById(fragment),
        output: alpha ? Number(alpha[1]) / (alpha[2] ? 100 : 1) : null,
        edge: lens && alphaOf(getComputedStyle(lens).borderTopColor),
        shadowTween: lens && lens.getAnimations().some(a => a.transitionProperty === 'box-shadow'),
        text: Number(getComputedStyle(el.querySelector('.eu-spot-icon,.eu-spot-scroll')).opacity) }
    })
    const bar = node.querySelector('.eu-spot-bar'), halo = getComputedStyle(bar, '::after')
    const haloPaint = halo.boxShadow.match(/(?:rgba?|color|oklab|oklch)\([^)]+\)/)?.[0]
    const haloAlpha = haloPaint ? alphaOf(haloPaint) : null
    return { duration, haloAlpha, from: Number(animation.effect.getKeyframes()[0]['--eu-spot-strength']),
      value: Number(css.getPropertyValue('--eu-spot-strength')), backdrop: Number(getComputedStyle(node, '::backdrop').opacity),
      native: node.matches(':modal'), focusInside: node.contains(node.ownerDocument.activeElement),
      rootOpacity: css.opacity, rootFilter: css.filter, rootBackdrop: css.backdropFilter, surfaces }
  }, fraction)
}

async function finish(dialog) {
  await dialog.evaluate(node => node.getAnimations().forEach(a => a.finish()))
}
function near(actual, target) { assert(Math.abs(actual - target) < .004, JSON.stringify({ actual, target })) }
function checkFrame(f, skin, material) {
  assert(f.native, JSON.stringify(f))
  assert.equal(f.rootOpacity, '1')
  assert.equal(f.rootFilter, 'none')
  assert.equal(f.rootBackdrop, 'none')
  near(f.backdrop, f.value)
  if (skin === 'glass') near(f.haloAlpha, .46 * f.value)
  else assert.equal(f.haloAlpha, null)
  for (const paint of f.surfaces) {
    if (skin === 'default') { near(paint.paint, f.value); continue }
    assert.equal(paint.paint, 1)
    if (material.filtered) {
      assert.equal(paint.lens, 1)
      assert(paint.filtered && paint.output !== null, JSON.stringify(paint))
      if (material.hasMap) assert(paint.hasMap, 'The active SVG lens must stay attached during exit')
      const strength = Math.min(1, f.value * 1.5)
      near(paint.output, strength * strength * (3 - 2 * strength))
      near(paint.edge, .32 * paint.output)
      assert.equal(paint.shadowTween, false)
    } else {
      near(paint.lens, f.value)
    }
    near(paint.text, f.value * f.value)
  }
}

async function focusFeedback(dialog, skin) {
  const bar = dialog.locator('.eu-spot-bar'), input = bar.locator('textarea')
  const viewport = dialog.locator('.eu-spot-scroll .eu-scroll-viewport')
  if (skin === 'default') {
    await viewport.focus()
    await expect.poll(() => bar.evaluate(el => el.getAnimations().length)).toBe(0)
    const idle = await bar.evaluate(el => getComputedStyle(el).borderTopColor)
    await input.focus()
    await expect.poll(() => bar.evaluate(el => getComputedStyle(el).borderTopColor)).not.toBe(idle)
    await expect.poll(() => bar.evaluate(el => el.getAnimations().length)).toBe(0)
    return { idle, focused: await bar.evaluate(el => getComputedStyle(el).borderTopColor) }
  }

  await expect.poll(() => bar.evaluate(el => +getComputedStyle(el, '::after').opacity)).toBe(1)
  const focusFrames = []
  for (const gaining of [false, true]) {
    const step = await bar.evaluate((el, focusInput) => {
      const target = focusInput ? el.querySelector('textarea') : el.closest('dialog').querySelector('.eu-scroll-viewport')
      target.focus({ preventScroll: true })
      // Read the actual CSS Transition from this focus change. A renderer
      // under load can skip a middle frame if we race its refresh clock.
      const tween = el.getAnimations({ subtree: true }).find(a => a.transitionProperty === 'opacity')
      if (!tween) throw new Error('Missing focus-glow transition')
      const duration = tween.effect.getComputedTiming().duration
      tween.pause()
      tween.currentTime = duration / 2
      const middle = +getComputedStyle(el, '::after').opacity
      tween.finish()
      return { duration, middle, end: +getComputedStyle(el, '::after').opacity }
    }, gaining)
    assert(step.middle > .1 && step.middle < .9 && step.end === Number(gaining), JSON.stringify(step))
    near(step.duration, gaining ? 250 : 200)
    focusFrames.push(step)
  }
  return focusFrames
}

export async function checkSpotlightPresence(browser, base) {
  const evidence = []
  for (const skin of ['default', 'glass']) {
    const page = await browser.newPage({ viewport: { width: 1226, height: 1180 }, reducedMotion: 'no-preference' })
    try {
      const url = new URL(base)
      url.hash = skin
      url.searchParams.set('mode', 'dark')
      await page.goto(url.href)
      const trigger = page.getByRole('button', { name: '全局搜索', exact: true })
      const dialog = page.locator('dialog.eu-spot-dialog'), input = dialog.getByRole('textbox', { name: '全局搜索', exact: true })
      const inspector = page.locator('.eu-suite-inspector')
      await trigger.click()
      await expect(dialog).toHaveAttribute('data-presence', 'open')
      const focus = await focusFeedback(dialog, skin)
      const material = await dialog.evaluate(node => {
        const lens = node.querySelector('.eu-search-material')
        const filter = lens && getComputedStyle(lens, '::before').backdropFilter
        return { filtered: !!filter && filter !== 'none', hasMap: !!filter?.includes('url(') }
      })
      await input.press('Escape')
      await expect(dialog).not.toBeVisible()
      await trigger.focus()
      await holdNext(dialog, 'entering')
      await page.keyboard.press('Control+k')
      const entering = await frame(dialog, .42)
      checkFrame(entering, skin, material)
      assert(entering.focusInside && entering.value > .1 && entering.value < .95)
      near(entering.duration, 250)

      // Close before entry settles, then reverse before the native modal is removed.
      await holdNext(dialog, 'exiting')
      await input.press('Escape')
      const interrupted = await frame(dialog, .55)
      checkFrame(interrupted, skin, material)
      near(interrupted.from, entering.value)
      near(interrupted.duration, 200 * entering.value)
      await holdNext(dialog, 'entering')
      await page.keyboard.press('Control+k')
      const reopened = await frame(dialog, .25)
      checkFrame(reopened, skin, material)
      near(reopened.from, interrupted.value)
      near(reopened.duration, 250 * (1 - interrupted.value))
      await finish(dialog)
      await expect(dialog).toHaveAttribute('data-presence', 'open')
      await expect(input).toBeFocused()

      // A selected item takes effect once the native dialog has actually closed.
      await input.fill('输入')
      const option = dialog.getByRole('option').first()
      const chosen = await option.locator('strong').innerText()
      await holdNext(dialog, 'exiting')
      await input.press('Enter')
      const exit = []
      for (const part of [.01, .53, .9, .99]) {
        const step = await frame(dialog, part)
        checkFrame(step, skin, material)
        if (exit.length) assert(step.value < exit.at(-1).value)
        exit.push(step)
      }
      near(exit[0].duration, 200)
      assert(exit.at(-1).value < .025)
      await expect(inspector).not.toBeVisible()
      await page.keyboard.press('Control+k')
      await expect(dialog).toHaveAttribute('data-presence', 'open')
      await expect(input).toHaveValue('输入')
      await expect(inspector).not.toBeVisible()
      await holdNext(dialog, 'exiting')
      await page.mouse.click(2, 2)
      checkFrame(await frame(dialog, .5), skin, material)
      await finish(dialog)
      await expect(dialog).not.toBeVisible()
      await expect(trigger).toBeFocused()
      await expect(inspector).not.toBeVisible()

      await trigger.click()
      await expect(dialog).toHaveAttribute('data-presence', 'open')
      await input.fill('输入')
      await holdNext(dialog, 'exiting')
      await option.click()
      checkFrame(await frame(dialog, .56), skin, material)
      await expect(inspector).not.toBeVisible()
      await finish(dialog)
      await expect(dialog).not.toBeVisible()
      await expect(inspector.getByRole('heading', { name: chosen, exact: true })).toBeVisible()
      await inspector.getByRole('button', { name: '关闭组件详情' }).click()
      await expect(inspector).not.toBeVisible()
      await expect(trigger).toBeFocused()

      // External cancellation must still close the top layer and restore focus.
      for (const phase of ['entering', 'exiting']) {
        await holdNext(dialog, phase)
        if (phase === 'entering') await trigger.click()
        else await input.press('Escape')
        await frame(dialog, .5)
        await dialog.evaluate(node => node.getAnimations()
          .find(a => '--eu-spot-strength' in a.effect.getKeyframes()[0]).cancel())
        if (phase === 'entering') await expect(dialog).toHaveAttribute('data-presence', 'open')
        else await expect(dialog).not.toBeVisible()
      }
      await expect(trigger).toBeFocused()

      // A live preference change must also release an already exiting modal.
      await trigger.click()
      await expect(dialog).toHaveAttribute('data-presence', 'open')
      await holdNext(dialog, 'exiting')
      await input.press('Escape')
      await frame(dialog, .35)
      await page.emulateMedia({ reducedMotion: 'reduce' })
      await expect(dialog).not.toBeVisible()
      await expect(trigger).toBeFocused()
      await page.keyboard.press('/')
      await expect(dialog).toHaveAttribute('data-presence', 'open')
      assert.equal(await dialog.evaluate(node => node.getAnimations().filter(a => a.playState !== 'finished' && '--eu-spot-strength' in a.effect.getKeyframes()[0]).length), 0)
      await input.press('Escape')
      await expect(dialog).not.toBeVisible()
      await expect(trigger).toBeFocused()
      evidence.push({ skin, material, focus, entering, interrupted, reopened, exit })
    } finally { await page.close() }
  }
  return evidence
}
