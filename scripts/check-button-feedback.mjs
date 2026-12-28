import assert from 'node:assert/strict'
import { expect } from '@playwright/test'
import { pauseBeforeInput, sampleAnimation } from './browser-animation-sampling.mjs'

const measure = button => button.evaluate(el => el.getBoundingClientRect().width)

// Pausing Chromium's animation clock during focus can leave outline-color
// running with a negative currentTime. Let focus settle first and report any
// unfinished transitions within Playwright's assertion timeout.
async function settledButton(button) {
  await expect.poll(() => button.evaluate(el => el.getAnimations()
    .filter(animation => animation.playState !== 'finished')
    .map(animation => animation.transitionProperty ?? animation.animationName ?? animation.playState)
  )).toEqual([])
}

async function cssPressWidth(page, button) {
  await settledButton(button)
  const active = await sampleAnimation(page, async () => {
    await page.keyboard.down('Space')
    await expect(button).toHaveAttribute('data-pressed', 'true')
    return measure(button)
  }, 0)
  await page.keyboard.up('Space')
  await expect(button).not.toHaveAttribute('data-pressed', 'true')
  await settledButton(button)
  return active
}

// The two CSS transitions list transform in different positions. Exercise
// both without the material runtime in the built consumer fixture.
export async function checkGlassButtonFallback(browser, origin) {
  const page = await browser.newPage({ reducedMotion: 'no-preference' })
  try {
    await page.goto(new URL('./review/?case=glass&static', origin).href)
    for (const name of ['保存', '查看']) {
      const button = page.getByRole('button', { name, exact: true })
      await button.focus()
      const start = await measure(button)
      const active = await cssPressWidth(page, button)
      await expect(button).toBeFocused()
      assert(active < start, name + ' did not respond without the material runtime')
      assert(Math.abs(await measure(button) - start) < .1)
    }
  } finally { await page.close() }
}

// Hold the two animation clocks at the start of a press. The default control
// uses a CSS transition and the glass control uses a requestAnimationFrame spring.
export async function checkButtonFeedback(browser, baseUrl) {
  const result = []
  for (const glass of [false, true]) {
    const page = await browser.newPage({ viewport: { width: 1280, height: 840 }, reducedMotion: 'no-preference' })
    try {
      if (glass) await page.clock.install()
      const library = glass ? 'glass' : 'default'
      await page.goto(baseUrl + '#' + library)
      const card = page.locator('[data-component="' + (glass ? 'glass-buttons' : 'buttons') + '"]')
      const button = card.locator('button[aria-pressed]')
      await expect(button).toHaveAccessibleName(glass ? '收藏玻璃样式' : '收藏')
      await button.scrollIntoViewIfNeeded()
      await button.focus()
      await expect(button).toHaveAttribute('aria-pressed', 'false')
      const start = await measure(button)
      let active
      if (glass) {
        await pauseBeforeInput(page)
        await page.keyboard.press('Space')
        await page.clock.runFor(32)
        active = await measure(button)
        await page.clock.runFor(640)
      } else {
        active = await cssPressWidth(page, button)
      }
      await expect(button).toHaveAttribute('aria-pressed', 'true')
      await expect(button).toBeFocused()
      const last = await measure(button)
      result.push({library, start, active, last})
    } finally {
      await page.close()
    }
  }
  for (const { library, start, active, last } of result) {
    assert(library === 'glass' ? active > start : active < start, 'Short press produced no feedback ' + JSON.stringify(result))
    assert(Math.abs(last - start) < .1, 'Button did not recover ' + JSON.stringify(result))
  }
  return result
}
