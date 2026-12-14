import assert from 'node:assert/strict'
import { expect } from '@playwright/test'

function position() {
  const rail = document.querySelector('.eu-document-scrollbar')
  const r = rail.getBoundingClientRect()
  const thumb = rail.firstElementChild.getBoundingClientRect()
  const extent = document.documentElement.scrollHeight - document.documentElement.clientHeight
  const value = thumb.top - r.top
  const goal = (r.height - thumb.height) * scrollY / extent
  return { y: scrollY, extent, value, goal, travel: r.height - thumb.height, width: r.width, top: r.top, bottom: r.bottom,
    thumbSize: thumb.height, aria: Number(rail.getAttribute('aria-valuenow')),
    ink: rail.style.getPropertyValue('--eu-doc-live-ink') }
}

export async function checkDocumentRailMotion(browser, base) {
  const rows = []
  for (const skin of ['default', 'glass']) {
    const p = await browser.newPage({ viewport: { width: 1019, height: 1200 } })
    try {
      await p.clock.install()
      await p.goto(base + '?mode=light&scene=blue#' + skin)
      await p.mouse.move(150, 145)
      const rail = p.getByRole('scrollbar', { name: '页面滚动' })
      await expect(rail).toHaveCSS('opacity', '1')
      const state = () => p.evaluate(position)
      await expect.poll(async () => (await state()).ink).not.toBe('')
      const start = await state()
      const x = 1019 - start.width / 2
      const low = start.bottom - start.thumbSize / 2 - 12
      const high = start.top + start.thumbSize / 2 + 16
      // Trusted track click, then collect frames from the original pointer event.
      await rail.evaluate(node => {
        node.addEventListener('pointerdown', () => {
          const track = node.getBoundingClientRect()
          const offset = performance.now()
          window.railSeekFrames = []
          let first
          const record = () => {
            const now = performance.now()
            // The seek starts on its first rAF. Retain input latency in the
            // trace without spending the sampling window before that frame.
            first ??= now
            const thumb = node.firstElementChild.getBoundingClientRect()
            window.railSeekFrames.push([now - offset, scrollY, thumb.top - track.top])
            if (now - first < 380) requestAnimationFrame(record)
          }
          requestAnimationFrame(record)
        }, { once: true })
      })
      await p.mouse.click(x, low)
      const destination = (low - start.top - start.thumbSize / 2) / start.travel * start.extent
      await expect.poll(async () => Math.abs((await state()).y - destination)).toBeLessThan(2)
      const frames = await p.evaluate(() => window.railSeekFrames)
      assert(frames.some(([, y, offset]) => y > 0 && y < destination - 1 && offset > .1), 'track click intermediate frames '+JSON.stringify({skin,frames,destination}))
      assert.equal((await state()).aria, Math.round(destination / start.extent * 100))
      if (skin === 'glass') await expect.poll(async () => (await state()).ink).not.toBe(start.ink)
      const lowInk = (await state()).ink

      await p.mouse.click(x, high)
      await expect.poll(async () => (await state()).y, { intervals: [16, 20] }).toBeLessThan(destination * .65)
      await p.mouse.click(x, low)
      await expect.poll(async () => Math.abs((await state()).y - destination)).toBeLessThan(2)
      // Set the scripted seek clock between real input events. This avoids
      // testing a wheel fired after seek completion on constrained runners.
      await p.clock.pauseAt(await p.evaluate(() => Date.now() + 1500))
      await p.evaluate(() => document.addEventListener('wheel', () => { window.railWheelStart = scrollY }, { once: true, capture: true }))
      await p.mouse.move(x, high)
      await p.mouse.down()
      await p.clock.runFor(80)
      const beforeWheel = await state()
      const delta = 210
      await p.mouse.wheel(0, delta)
      await p.mouse.up()
      await expect.poll(() => p.evaluate(() => window.railWheelStart)).not.toBeUndefined()
      const wheelStart = await p.evaluate(() => window.railWheelStart)
      await p.clock.runFor(400)
      await p.clock.resume()
      // runFor advances script time, not the compositor's native wheel scroll.
      // Require the actual delta before starting the independent thumb test.
      const wheelGoal = Math.min(beforeWheel.y + delta, beforeWheel.extent)
      await expect.poll(async () => (await state()).y).toBe(wheelGoal)
      const interrupted = await state()
      const highGoal = (high - start.top - start.thumbSize / 2) / start.travel * start.extent
      assert(wheelStart > highGoal + 8 && interrupted.y >= wheelStart - 4,
        'a wheel gesture interrupts the outgoing seek '+JSON.stringify({skin,wheelStart,highGoal,interrupted}))

      // Native positioning can change earlier than the painted thumb, then
      // the small lag converges. Reduced motion and the scrollbar value are direct.
      // Native scroll events run independently of Playwright's frame clock.
      // Wait for delivery, then sample the first frame and the same 195ms tail
      // even if the renderer stalls between two driver calls.
      await p.clock.pauseAt(await p.evaluate(() => Date.now() + 1000))
      const y = await p.evaluate(() => {
        const extent = document.documentElement.scrollHeight - document.documentElement.clientHeight
        const y = Math.round(extent * .35)
        window.addEventListener('scroll', () => { window.railNativeTop = scrollY }, { once: true })
        scrollTo({ top: y, behavior: 'instant' })
        return y
      })
      await expect.poll(() => p.evaluate(() => window.railNativeTop)).toBe(y)
      await p.clock.runFor(16)
      const first = await state()
      await p.clock.runFor(195)
      const end = await state()
      await p.clock.resume()
      const timing = { y, real: first.y, initial: Math.abs(first.value - first.goal), last: Math.abs(end.value - end.goal) }
      assert.equal(timing.y, timing.real)
      assert.equal(end.y, y)
      assert(timing.initial > .3 && timing.last < .6, 'the visual thumb catches the already-scrolled page ' + JSON.stringify({ skin, timing }))
      await p.emulateMedia({ reducedMotion: 'reduce' })
      await p.mouse.click(x, high)
      const reduced = await state()
      assert(reduced.y < destination * .15 && Math.abs(reduced.value - reduced.goal) < .5, 'reduced motion seeks and paints directly')
      rows.push({ skin, start, frames, destination, lowInk, wheelStart, wheelGoal, interrupted, timing, reduced })
    } finally {
      await p.close()
    }
  }
  return rows
}
