import assert from 'node:assert/strict'
import { expect } from '@playwright/test'

export function checkDeviceLayout(page, sample) {
  return checkStableGeometry(page, sample
    ? '.eu-proof-header, .eu-proof-heading, .eu-proof-settings, .eu-proof-catalog, .eu-proof-footer'
    : '.eu-suite-header-actions > *, .eu-suite-card, .eu-suite-search-wrap, .eu-show-selection-demo, .eu-glass-switch')
}

export async function checkAdaptiveSuggestions(page) {
  const wrap = page.locator('.eu-suite-search-wrap')
  const field = wrap.getByRole('combobox', { name: '搜索组件', exact: true })
  const viewport = wrap.locator('.eu-scroll-viewport')
  const rail = wrap.locator('.eu-scrollbar[data-orientation="vertical"]')
  await wrap.evaluate(el => el.dataset.euDeviceLayout = 'adaptive')
  try {
    await field.click()
    for (let i = 0; i < 9; i++) await field.press('ArrowDown')
    await expect(wrap).toHaveCSS('--eu-device-target', '32px')
    await expect(rail.locator('.eu-scroll-thumb')).toBeAttached()
    // A keyboard scroll can cross the rail's reveal threshold. Wait for
    // the scroll event and its normal gutter animation before sampling.
    await viewport.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done))))
    await expect(rail).not.toHaveAttribute('data-scroll-travel', '')
    await expect(rail).toHaveCSS('opacity', '0')
    // The final gutter resize can start a second thumb-length transition
    // after the rail is transparent. Let that keyboard scroll finish before
    // changing input devices. The geometry probe still samples every frame.
    await expect.poll(() => rail.evaluate(async el => {
      const idle = () => !el.getAnimations({ subtree: true }).some(a =>
        a.transitionProperty === '--eu-thumb-length')
      if (!idle()) return false
      await new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done)))
      return idle()
    })).toBe(true)
    const active = await field.getAttribute('aria-activedescendant')
    assert(active)
    const offset = await viewport.evaluate(el => el.scrollTop)
    assert(offset > 0)
    const geometry = await checkStableGeometry(page,
      '.eu-suite-suggestion-scroll :is(.eu-scroll-viewport, [role="option"], .eu-scrollbar[data-orientation="vertical"], .eu-scrollbar[data-orientation="vertical"] .eu-scroll-thumb)')
    await expect(field).toHaveAttribute('aria-activedescendant', active)
    await expect(field).toBeFocused()
    assert.equal(await viewport.evaluate(el => el.scrollTop), offset)
    const selected = wrap.locator('[aria-selected="true"]')
    await expect(selected).toHaveAttribute('id', active)
    assert((await selected.boundingBox()).height >= 44)
    await field.press('ArrowUp')
    await expect(field).not.toHaveAttribute('aria-activedescendant', active)
    return { ...geometry, offset }
  } finally {
    await field.press('Escape')
    await wrap.evaluate(el => delete el.dataset.euDeviceLayout)
  }
}

// Change actual media capabilities without navigating or changing the viewport.
// Sample every rendered frame so a transient jump cannot hide at the endpoints.
async function checkStableGeometry(page, selector) {
  const client = await page.context().newCDPSession(page)
  const touch = enabled => client.send('Emulation.setTouchEmulationEnabled', { enabled })
  try {
    await page.evaluate(async () => {
      await document.fonts.ready
      await Promise.allSettled(document.getAnimations().filter(a =>
        a.effect?.getComputedTiming().endTime < 1000).map(a => a.finished))
    })
    const count = await page.evaluate(selector => {
      const nodes = [...document.querySelectorAll(selector)].filter(n => n.offsetHeight)
      const geometry = () => nodes.flatMap(n => {
        const r = n.getBoundingClientRect()
        return [r.x, r.y, r.width, r.height]
      })
      const initial = geometry()
      window.layoutProbe = { frames: 0, max: 0 }
      const sample = () => {
        if (!window.layoutProbe) return
        window.layoutProbe.frames++
        window.layoutProbe.max = Math.max(window.layoutProbe.max, ...geometry().map((v, i) => Math.abs(v - initial[i])))
        requestAnimationFrame(sample)
      }
      sample()
      return nodes.length
    }, selector)
    assert(count >= 4)
    for (const enabled of [true, false]) {
      await touch(enabled)
      await page.waitForFunction(value => matchMedia('(any-pointer: coarse)').matches === value, enabled)
      await page.evaluate(() => new Promise(resolve => {
        const start = performance.now()
        const frame = t => t - start >= 240 ? resolve() : requestAnimationFrame(frame)
        requestAnimationFrame(frame)
      }))
    }
    const result = await page.evaluate(() => {
      const probe = window.layoutProbe
      delete window.layoutProbe
      return probe
    })
    assert.equal(result.max, 0, page.url() + ' moved during a device change')
    return { count, ...result }
  } finally { await client.detach() }
}

// Exercise the opt-in primitive in isolation. Freeze the animation clock to
// inspect the real transition at the same points on fast and slow runners.
export async function checkAdaptiveLayout(page) {
  const group = page.locator('.eu-show-selection-demo')
  const client = await page.context().newCDPSession(page)
  const frames = []
  try {
    await group.evaluate(async el => {
      el.dataset.euDeviceLayout = 'adaptive'
      await Promise.all(el.getAnimations().map(a => a.finished))
    })
    await client.send('Animation.enable')
    await client.send('Animation.setPlaybackRate', { playbackRate: 0 })
    for (const reduce of [false, true]) {
      await page.emulateMedia({ reducedMotion: reduce ? 'reduce' : 'no-preference' })
      for (const enabled of [true, false]) {
        await client.send('Emulation.setTouchEmulationEnabled', { enabled })
        const trace = await group.evaluate(el => {
          const rows = el.querySelectorAll('.eu-toggle-field,.checkbox')
          const span = () => rows[4].getBoundingClientRect().top - rows[0].getBoundingClientRect().top
          const motion = el.getAnimations().find(a => a.transitionProperty === '--eu-device-target')
          if (!motion) return [span()]
          const duration = motion.effect.getTiming().duration
          const values = [0, 90, 180].map(t => {
            motion.currentTime = t
            return span()
          })
          motion.finish()
          return [...values, duration]
        })
        const [start, end] = enabled ? [145, 193] : [193, 145]
        if (reduce) assert.deepEqual(trace, [end])
        else {
          assert.deepEqual([trace[0], trace[2], trace[3]], [start, end, 180])
          assert(trace[1] > 145 && trace[1] < 193)
        }
        frames.push(trace)
      }
    }
    return frames
  } finally {
    await client.send('Animation.setPlaybackRate', { playbackRate: 1 })
    await client.detach()
    await group.evaluate(el => delete el.dataset.euDeviceLayout)
    await page.emulateMedia({ reducedMotion: 'no-preference' })
  }
}
