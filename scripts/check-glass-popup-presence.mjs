import assert from 'node:assert/strict'
import { expect } from '@playwright/test'

// Sample the real CSS transition on a slower browser animation clock. The DOM
// must still be connected, and the lens must have access to its live backdrop.
async function opticalFrame(page, surface) {
  const frame = await page.waitForFunction(node => {
    if (!node.isConnected) return false
    const picker = node instanceof HTMLSelectElement
    const paint = picker ? getComputedStyle(node, '::picker(select)') : getComputedStyle(node)
    const strength = Number(paint.getPropertyValue('--eu-glass-popup-strength'))
    if (strength < .25 || strength > .75) return false
    const lens = picker ? getComputedStyle(node.querySelector('.dk-picker-glass'), '::before') : paint
    return { strength, filter: lens.backdropFilter, hostOpacity: Number(paint.opacity) }
  }, surface, { timeout: 6000 })
  const sample = await frame.jsonValue()
  assert.equal(sample.hostOpacity, 1)
  assert.match(sample.filter, /url\(/)
  const opticalOpacity = Number(/opacity\(([\d.]+)\)/.exec(sample.filter)?.[1])
  assert(Math.abs(opticalOpacity - sample.strength) < .01, 'The live lens must follow the popup through its transition')
  return sample.strength
}

export async function checkGlassPopupPresence(page) {
  const select = page.getByRole('combobox', { name: '正文字号', exact: true })
  const surface = await select.elementHandle()
  const session = await page.context().newCDPSession(page)
  try {
    await session.send('Animation.enable')
    await session.send('Animation.setPlaybackRate', { playbackRate: .12 })
    await select.press('Space')
    const enter = await opticalFrame(page, surface)
    const strength = () => select.evaluate(node =>
      Number(getComputedStyle(node, '::picker(select)').getPropertyValue('--eu-glass-popup-strength')))
    await expect.poll(strength).toBe(1)
    await page.keyboard.press('Escape')
    const exit = await opticalFrame(page, surface)
    await page.keyboard.press('Space')
    const reopened = await strength()
    assert(reopened > .05 && reopened < .95 && Math.abs(reopened - exit) < .35, 'Reopening should take over the current optical strength')
    await expect.poll(strength).toBe(1)
    await page.keyboard.press('Escape')
    await expect.poll(() => select.evaluate(node => getComputedStyle(node, '::picker(select)').display)).toBe('none')

    // React Aria closes a tooltip when its scrollport moves. Bring the
    // trigger into view before measuring the exit of a stationary bubble.
    await session.send('Animation.setPlaybackRate', { playbackRate: 1 })
    const info = page.getByRole('button', { name: '组件信息', exact: true })
    await info.scrollIntoViewIfNeeded()
    await page.mouse.move(1, 1)
    await info.hover()
    const tip = page.getByRole('tooltip', { name: '查看组件信息', exact: true })
    await expect(tip).toBeVisible()
    await expect(tip).toHaveCSS('--eu-glass-popup-strength', '1')
    const bubble = await tip.elementHandle()
    await session.send('Animation.setPlaybackRate', { playbackRate: .12 })
    await page.keyboard.press('Escape')
    const hintExit = await opticalFrame(page, bubble)
    await expect(tip).toHaveCount(0)
    const collections = []
    for (const trigger of [page.locator('.eu-photo-more'), page.locator('.eu-date-open')]) {
      await session.send('Animation.setPlaybackRate', { playbackRate: 1 })
      await trigger.evaluate(el => el.scrollIntoView({ block: 'center', behavior: 'instant' }))
      await session.send('Animation.setPlaybackRate', { playbackRate: .12 })
      await trigger.click()
      const popup = page.locator('.eu-collection-popup')
      const panel = await popup.elementHandle()
      const opening = await opticalFrame(page, panel)
      await expect(popup).toHaveCSS('--eu-glass-popup-strength', '1')
      await page.keyboard.press('Escape')
      const closing = await opticalFrame(page, panel)
      await expect(popup).toHaveCount(0)
      collections.push({ opening, closing })
    }
    return { enter, exit, reopened, hintExit, collections }
  } finally {
    await session.send('Animation.setPlaybackRate', { playbackRate: 1 })
    await session.detach()
  }
}
