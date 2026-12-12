import assert from 'node:assert/strict'
import { expect } from '@playwright/test'

// Consumers can turn an existing loop into a finite effect without changing
// its name. It must finish and notify them even if it never scrolls back.
async function checkFiniteEffect(indicator, loop) {
  const saved = await indicator.evaluateHandle((el, a) => {
    const state = { css: el.style.cssText, ended: false }
    state.finish = event => {
      if (event.animationName === a.animationName) state.ended = true
    }
    el.addEventListener('animationend', state.finish)
    el.style.animationDuration = (a.currentTime + 240) + 'ms'
    el.style.animationIterationCount = '1'
    return state
  }, loop)
  try {
    await expect.poll(() => saved.evaluate(state => state.ended)).toBe(true)
  } finally {
    await indicator.evaluate((el, state) => {
      el.removeEventListener('animationend', state.finish)
      el.style.cssText = state.css
    }, saved)
    await saved.dispose()
  }
}

// A progress fill briefly leaves its clip on every turn. Its track stays put.
export async function checkLoadingVisibility(page, indicator, track = indicator) {
  const viewport = page.viewportSize()
  const show = () => track.evaluate(el => el.scrollIntoView({ block: 'center', behavior: 'instant' }))
  try {
    await page.setViewportSize(track === indicator ? { width: 388, height: 336 } : { width: 320, height: 80 })
    await show()
    await expect(track).toBeInViewport()
    const loop = await indicator.evaluateHandle(el => el.getAnimations().find(a => a.effect.getTiming().iterations === Infinity))
    const rate = () => loop.evaluate(a => a.playbackRate)
    const hide = async () => {
      await page.evaluate(() => scrollTo({ top: 0, behavior: 'instant' }))
      await expect(track).not.toBeInViewport()
      await expect.poll(rate).toBe(0)
    }
    try {
      await expect.poll(rate).toBeGreaterThan(0)
      await hide()
      const stopped = await loop.evaluate(a => a.currentTime)
      await show()
      await expect(track).toBeInViewport()
      await expect.poll(rate).toBeGreaterThan(0)
      await expect.poll(() => loop.evaluate(a => a.currentTime)).toBeGreaterThan(stopped)
      assert(await indicator.evaluate((el, a) => el.getAnimations().includes(a), loop), 'The original loop must resume')
      await hide()
      await checkFiniteEffect(indicator, loop)
      await show()
      await expect.poll(() => indicator.evaluate(el => el.getAnimations().some(a =>
        a.effect.getTiming().iterations === Infinity && a.playbackRate > 0,
      ))).toBe(true)
    } finally {
      await loop.dispose()
    }
  } finally {
    await page.setViewportSize(viewport)
  }
}
