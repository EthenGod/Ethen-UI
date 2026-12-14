import assert from 'node:assert/strict'
import { expect } from '@playwright/test'
import { checkLoadingVisibility } from './check-loading-visibility.mjs'

export async function checkProgressMotion(page, origin) {
  const url = new URL('./review/?case=controls&progress', origin).href
  const bar = page.getByRole('progressbar')
  const fill = bar.locator('.progress-bar__fill')
  const read = () => fill.evaluate(el => {
    const track = el.parentElement.getBoundingClientRect()
    const rect = el.getBoundingClientRect()
    return {
      width: rect.width / track.width,
      center: (rect.left + rect.width / 2 - track.left) / track.width,
      color: getComputedStyle(el).backgroundColor,
      background: getComputedStyle(el.parentElement).backgroundColor,
      moving: el.getAnimations().length,
    }
  })
  async function expectCenteredWait() {
    await expect(bar).toHaveAccessibleName(/Album_Export/)
    await expect.poll(async () => (await read()).moving).toBe(0)
    const still = await read()
    assert(Math.abs(still.center - .5) < .01 && Math.abs(still.width - .4) < .01, JSON.stringify(still))
    assert.notEqual(still.color, still.background)
  }
  try {
    await page.emulateMedia({ reducedMotion: 'no-preference' })
    await page.goto(url)
    await expect(bar).toHaveAccessibleName(/Album_Export/)
    assert(await bar.evaluate(el => el.scrollWidth <= el.parentElement.clientWidth + 1))
    await checkLoadingVisibility(page, fill, bar.locator('.progress-bar__track'))
    // The document stays Chinese while the nearest explicit direction changes.
    for (const dir of ['ltr', 'rtl']) {
      await bar.evaluate((el, value) => { el.dir = value }, dir)
      const positions = await fill.evaluate(el => {
        const sweep = el.getAnimations().find(a => a.effect.getTiming().iterations === Infinity)
        const track = el.parentElement.getBoundingClientRect()
        sweep.pause()
        return [.25, .5, .75].map(phase => {
          sweep.currentTime = sweep.effect.getTiming().duration * phase
          const r = el.getBoundingClientRect()
          return (r.left + r.width / 2 - track.left) / track.width
        })
      })
      const [start, center, end] = dir === 'ltr' ? positions : positions.reverse()
      assert(start < center && center < end && Math.abs(center - .5) < .01, dir + ' ' + positions)
    }

    await page.getByRole('button', { name: '继续导出' }).click()
    await expect(bar).toHaveAttribute('aria-valuenow', '89')
    await expect.poll(async () => (await read()).width).toBeCloseTo(.89, 2)
    await page.getByRole('button', { name: '重新准备' }).click()
    await expect(bar).not.toHaveAttribute('aria-valuenow')
    assert(!await fill.evaluate(el => el.getAnimations().some(a => a.transitionProperty === 'width')))
    await page.emulateMedia({ reducedMotion: 'reduce', forcedColors: 'active' })
    await expectCenteredWait()
    await page.emulateMedia({ reducedMotion: 'no-preference', forcedColors: 'none' })
    // Respect either the inner or the outer theme's app preference.
    for (const preference of ['quiet', 'reduced']) {
      await page.goto(url + '&' + preference)
      await expectCenteredWait()
    }
  } finally {
    await page.emulateMedia({ reducedMotion: null, forcedColors: null })
  }
}
