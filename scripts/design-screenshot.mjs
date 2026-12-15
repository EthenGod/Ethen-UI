import { expect } from '@playwright/test'

// Keep language-dependent glyph selection and CSS pixel density comparable.
export const captureOptions = { locale: 'zh-CN', deviceScaleFactor: 1 }

// Native Slider/Drawer implementations may start transforms after their
// accessibility state changes. Photograph the final position without altering
// animation playback; the browser regression samples the moving frames.
export async function settledFrame(page) {
  await page.evaluate(async () => {
    await document.fonts.ready
    for (let i = 0; i < 2; i++) {
      await new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done)))
      await Promise.all(document.getAnimations().filter(a => a.playState === 'running' &&
        a.effect?.getComputedTiming().endTime <= 1200).map(a => a.finished.catch(() => {})))
    }
  })
  const panel = page.getByRole('dialog').last()
  if (await panel.count()) await expect.poll(() => panel.evaluate(async n => {
    const rect = () => n.getBoundingClientRect()
    const start = rect()
    for (let i = 0; i < 5; i++) await new Promise(done => requestAnimationFrame(done))
    const end = rect()
    // React Aria can keep a touch modal transparent while waiting for the
    // on-screen keyboard, before its entrance animation or geometry changes.
    const layers = [n.closest('.modal__container'), n.closest('.modal__backdrop')]
    if (layers.some(layer => layer && getComputedStyle(layer).opacity !== '1')) return false
    return Math.abs(start.left - end.left) < .55 && Math.abs(start.top - end.top) < .55 &&
      end.right <= innerWidth + 1 && end.left >= -1 && end.top < innerHeight && end.bottom > 0
  })).toBe(true)
}
