import assert from 'node:assert/strict'
import { expect } from '@playwright/test'

// Sample the real CSS transition on a slower browser animation clock. The DOM
// must still be connected, and the lens must have access to its live backdrop.
// Arm the frame observer before the input. The click and element handle
// round trips can otherwise consume the entire intermediate frame window.
async function opticalFrame(page, surface, trigger) {
  const probe = page.waitForFunction(target => {
    const node = target ?? document.querySelector('.eu-collection-popup')
    if (!node?.isConnected) return false
    const picker = node instanceof HTMLSelectElement
    const paint = picker ? getComputedStyle(node, '::picker(select)') : getComputedStyle(node)
    const strength = Number(paint.getPropertyValue('--eu-glass-popup-strength'))
    if (strength < .25 || strength > .75) return false
    const lens = picker ? getComputedStyle(node.querySelector('.dk-picker-glass'), '::before') : paint
    const foreground = node.querySelector(picker ? ':scope > :is(option, optgroup)' : ':scope > :is(.eu-commands, .eu-date-dialog)')
    if (!foreground && (picker || node.matches('.eu-collection-popup'))) throw new Error('Missing foreground')
    const ink = foreground ? Number(getComputedStyle(foreground).opacity) : null
    return { strength, filter: lens.backdropFilter, hostOpacity: Number(paint.opacity), ink }
  }, surface, { timeout: 6000 })
  const [frame] = await Promise.all([probe, trigger()])
  const sample = await frame.jsonValue()
  assert.equal(sample.hostOpacity, 1)
  if (sample.ink !== null) {
    assert(Math.abs(sample.ink - sample.strength) < .01, 'Options and commands must follow the lens fade')
  }
  assert.match(sample.filter, /url\(/)
  const opticalOpacity = Number(/opacity\(([\d.]+)\)/.exec(sample.filter)?.[1])
  assert(Math.abs(opticalOpacity - sample.strength) < .01, 'The live lens must follow the popup through its transition')
  return sample.strength
}

// The optics observer is installed before this probe. Sample the first
// non-empty delivery rather than waiting for a later, already warm frame.
async function watchFirstLens(page) {
  await page.evaluate(() => {
    const insertion = new MutationObserver(() => {
      const popup = document.querySelector('.eu-collection-popup')
      if (!popup) return
      insertion.disconnect()
      const size = new ResizeObserver(([{ contentRect }]) => {
        if (!contentRect.width || !contentRect.height) return
        size.disconnect()
        popup.firstLens = getComputedStyle(popup).backdropFilter
      })
      size.observe(popup)
    })
    insertion.observe(document.body, { childList: true, subtree: true })
  })
}

export async function checkGlassPopupPresence(page) {
  const select = page.getByRole('combobox', { name: '正文字号', exact: true })
  const surface = await select.elementHandle()
  const session = await page.context().newCDPSession(page)
  const speed = playbackRate => session.send('Animation.setPlaybackRate', { playbackRate })
  async function sample(node, trigger) {
    // Allow a slow renderer to present the middle of the real transition.
    // Resume at native speed after sampling, except during the reversal.
    await speed(.04)
    return opticalFrame(page, node, trigger)
  }
  try {
    await session.send('Animation.enable')
    const enter = await sample(surface, () => select.press('Space'))
    await speed(1)
    const strength = () => select.evaluate(node =>
      Number(getComputedStyle(node, '::picker(select)').getPropertyValue('--eu-glass-popup-strength')))
    await expect.poll(strength).toBe(1)
    const exit = await sample(surface, () => page.keyboard.press('Escape'))
    await page.keyboard.press('Space')
    const reopened = await strength()
    await speed(1)
    assert(reopened > .05 && reopened < .95 && Math.abs(reopened - exit) < .35, 'Reopening should take over the current optical strength')
    await expect.poll(strength).toBe(1)
    await page.keyboard.press('Escape')
    await expect.poll(() => select.evaluate(node => getComputedStyle(node, '::picker(select)').display)).toBe('none')

    // React Aria closes a tooltip when its scrollport moves. Bring the
    // trigger into view before measuring the exit of a stationary bubble.
    const info = page.getByRole('button', { name: '组件信息', exact: true })
    await info.scrollIntoViewIfNeeded()
    await page.mouse.move(1, 1)
    await info.hover()
    const tip = page.getByRole('tooltip', { name: '查看组件信息', exact: true })
    await expect(tip).toBeVisible()
    await expect(tip).toHaveCSS('--eu-glass-popup-strength', '1')
    const bubble = await tip.elementHandle()
    const hintExit = await sample(bubble, () => page.keyboard.press('Escape'))
    await speed(1)
    await expect(tip).toHaveCount(0)
    const collections = []
    for (const trigger of [page.locator('.eu-photo-more'), page.locator('.eu-date-open')]) {
      await trigger.evaluate(el => el.scrollIntoView({ block: 'center', behavior: 'instant' }))
      await watchFirstLens(page)
      const opening = await sample(null, () => trigger.click())
      await speed(1)
      const popup = page.locator('.eu-collection-popup')
      const panel = await popup.elementHandle()
      assert.match(await panel.evaluate(el => el.firstLens), /url\(/, 'The first popup frame needs a live lens')
      await expect(popup).toHaveCSS('--eu-glass-popup-strength', '1')
      const closing = await sample(panel, () => page.keyboard.press('Escape'))
      await speed(1)
      await expect(popup).toHaveCount(0)
      collections.push({ opening, closing })
    }
    return { enter, exit, reopened, hintExit, collections }
  } finally {
    await speed(1)
    await session.detach()
  }
}
