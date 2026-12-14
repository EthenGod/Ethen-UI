import assert from 'node:assert/strict'
import { expect } from '@playwright/test'
import { sampleAnimation } from './browser-animation-sampling.mjs'

// Scrub the actual pair of browser animations. Measuring only the final label
// misses the horizontal stretch halfway through a change of aspect ratio.
function measureLettering(bubble) {
  const animations = bubble.getAnimations({ subtree: true })
  const lens = animations.find(a => a.effect.target === bubble && a.effect.getKeyframes()[0].translate)
  const text = animations.find(a => a.effect.target !== bubble && a.effect.getKeyframes()[0].scale)
  if (!lens || !text) throw new Error('Expected a shared bubble and an animated label')
  const range = document.createRange()
  const node = text.effect.target.firstChild
  range.setStart(node, 0)
  range.setEnd(node, 1)
  const measure = fraction => {
    for (const a of [lens, text]) a.currentTime = a.effect.getTiming().duration * fraction
    return range.getBoundingClientRect()
  }
  lens.pause()
  text.pause()
  const end = measure(1)
  let drift = 0
  for (let n = 0; n < 50; n++) {
    const { width, height } = measure(n / 50)
    drift = Math.max(drift, Math.abs(width / end.width - 1), Math.abs(height / end.height - 1))
  }
  lens.finish()
  text.finish()
  return drift
}

// A handoff can be cancelled while the exit is already under way. Keep
// the compositor clock still to exercise the same cancellation on fast hosts.
async function checkInterruptedDismissal(page, tip) {
  await sampleAnimation(page, async () => {
    await page.keyboard.press('Tab')
    await expect(tip).toHaveText('收藏')
    await page.keyboard.press('Escape')
    await expect(tip).toHaveAttribute('data-exiting', 'true')
    const cancelled = await tip.evaluate(el => {
      const trip = el.getAnimations().find(a => !a.transitionProperty && a.effect.getKeyframes()[0].translate)
      if (!trip) return false
      trip.cancel()
      return true
    })
    assert(cancelled, 'Expected a moving tooltip on dismissal')
  }, 0)
  await expect(tip).toHaveCount(0)
  await expect(page.getByRole('button', { name: '星标', exact: true })).toBeFocused()
  await page.keyboard.press('Shift+Tab')
  await expect(tip).toContainText('共享文件')
}

async function checkToolbarReflow(page, tip) {
  // Stack the same buttons without changing their size or closing the hint.
  await page.locator('.eu-review-line').evaluate(line => { line.style.flexDirection = 'column' })
  await expect(tip).toHaveAttribute('data-placement', /^(left|right)$/)
  await expect.poll(() => tip.evaluate(node => {
    const box = node.getBoundingClientRect()
    return box.left >= 11 && box.right <= innerWidth - 11 && node.scrollWidth <= node.clientWidth + 1
  })).toBe(true)
  await page.mouse.move(4, 550)
  await page.keyboard.press('Tab')
  await expect(tip).toHaveText('收藏')
  // Go directly from a keyboard step to the preceding button. A separate
  // move over empty space would mask a missed first mouse entry.
  const previous = page.getByRole('button', { name: '详情', exact: true })
  await previous.hover()
  await expect(tip).toContainText('共享文件')
  await previous.click()
  await expect(tip).toHaveCount(0)
}

// Focusing a clipped button can scroll the toolbar after the tooltip has
// opened. Keep its description on this reveal, then release it on the wheel.
async function checkFocusReveal(page, tip) {
  const rail = page.locator('.eu-review-line')
  await rail.evaluate(node => {
    Object.assign(node.style, { flexDirection: 'row', flexWrap: 'nowrap', width: '270px', overflowX: 'auto' })
  })
  const star = page.getByRole('button', { name: '星标', exact: true })
  await star.evaluate(node => { node.style.marginInlineStart = '360px' })
  await page.getByRole('button', { name: '详情', exact: true }).focus()
  await expect(tip).toContainText('共享文件')
  await page.keyboard.press('Escape')
  await expect(tip).toHaveCount(0)
  await expect.poll(() => rail.evaluate(node => node.scrollLeft)).toBe(0)
  await page.keyboard.press('Tab')
  await expect(star).toBeFocused()
  await expect.poll(() => rail.evaluate(node => node.scrollLeft)).toBeGreaterThan(0)
  await expect(tip).toHaveText('收藏')
  await expect(star).toHaveAttribute('aria-describedby', await tip.getAttribute('id'))
  await expect.poll(() => star.evaluate(node => {
    const box = node.getBoundingClientRect()
    const hint = document.getElementById(node.getAttribute('aria-describedby'))?.getBoundingClientRect()
    return hint && Math.abs(box.left + box.width / 2 - hint.left - hint.width / 2) < 2
  })).toBe(true)
  await rail.hover({ position: { x: 8, y: 12 } })
  await page.mouse.wheel(-60, 0)
  await expect(tip).toHaveCount(0)
  await expect(star).toBeFocused()
}

export async function checkTooltipLettering(page, origin) {
  const size = page.viewportSize()
  try {
    await page.setViewportSize({ width: 390, height: 720 })
    for (const skin of ['default', 'glass']) {
      await page.emulateMedia({ reducedMotion: 'no-preference' })
      await page.goto(new URL('./review/?case=controls&hints&' + skin, origin).href)
      await page.getByRole('button', { name: '返回', exact: true }).focus()
      await page.keyboard.press('Tab')
      const tip = page.getByRole('tooltip')
      await expect(tip).toContainText('共享文件')
      await tip.evaluate(el => Promise.all(el.getAnimations().map(a => a.finished)).then(() => null))
      for (const key of ['Tab', 'Shift+Tab']) {
        const drift = await sampleAnimation(page, async () => {
          await page.keyboard.press(key)
          await expect(tip).toContainText(key === 'Tab' ? '收藏' : '共享文件')
          return tip.evaluate(measureLettering)
        }, .1)
        assert(drift < .01, skin + ' ' + key + ' glyph size drift ' + drift)
      }
      await checkInterruptedDismissal(page, tip)
      await page.emulateMedia({ reducedMotion: 'reduce' })
      const reduced = skin === 'glass' ? '[data-eu-glass-reduced=true]' : '[data-reduce-motion=true]'
      await page.locator(reduced).first().waitFor()
      const shared = await tip.elementHandle()
      for (const key of ['Tab', 'Shift+Tab']) {
        await page.keyboard.press(key)
        await expect(tip).toContainText(key === 'Tab' ? '收藏' : '共享文件')
        assert(await tip.evaluate((node, original) => node === original, shared), skin + ' replaced the shared tooltip')
        assert.equal(await tip.evaluate(node => node.getAnimations({ subtree: true }).length), 0)
      }
      await shared.dispose()
      await checkToolbarReflow(page, tip)
      await page.keyboard.press('Tab')
      await expect(tip).toHaveText('收藏')
      await page.keyboard.press('Escape')
      await expect(tip).toHaveCount(0)
      await checkFocusReveal(page, tip)
    }
  } finally {
    await page.emulateMedia({ reducedMotion: 'no-preference' })
    await page.setViewportSize(size)
  }
}
