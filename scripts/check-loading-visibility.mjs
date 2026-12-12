import assert from 'node:assert/strict'
import { expect } from '@playwright/test'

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
    try {
      await expect.poll(rate).toBeGreaterThan(0)
      await page.evaluate(() => scrollTo({ top: 0, behavior: 'instant' }))
      await expect(track).not.toBeInViewport()
      await expect.poll(rate).toBe(0)
      const stopped = await loop.evaluate(a => a.currentTime)
      await show()
      await expect(track).toBeInViewport()
      await expect.poll(rate).toBeGreaterThan(0)
      await expect.poll(() => loop.evaluate(a => a.currentTime)).toBeGreaterThan(stopped)
      assert(await indicator.evaluate((el, a) => el.getAnimations().includes(a), loop), 'The original loop must resume')
    } finally {
      await loop.dispose()
    }
  } finally {
    await page.setViewportSize(viewport)
  }
}
