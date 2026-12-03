import assert from 'node:assert/strict'
import { expect } from '@playwright/test'
import { sampleAnimation } from './browser-animation-sampling.mjs'

/** A readable inspector should still frost the gallery behind its fading contents. */
export async function checkGlassInspectorLayers(page) {
  const trigger = page.getByRole('button', { name: '放大 GlassTooltip 预览', exact: true })
  const panel = page.locator('.dk-dialog.eu-suite-inspector')
  await trigger.click()
  await expect(panel.getByRole('heading', { name: '提示', exact: true })).toBeVisible()
  await expect(panel.getByRole('dialog')).toHaveCSS('opacity', '1')

  const openTint = await panel.evaluate(node => getComputedStyle(node).backgroundColor)

  // Sample the actual exit transition. Seeking its own currentTime avoids
  // assuming that the software renderer delivers a frame every 16ms.
  return sampleAnimation(page, async () => {
    const sample = await panel.evaluateHandle(node => {
      const events = new AbortController()
      let timeout, frame, paused
      const stop = () => {
        events.abort()
        clearTimeout(timeout)
        cancelAnimationFrame(frame)
        if (paused?.playState === 'paused') paused.play()
      }
      const samples = new Promise(resolve => {
        function capture(event) {
          if (event.target !== node || event.propertyName !== '--eu-glass-dialog-strength' || !node.hasAttribute('data-exiting')) return
          const fade = node.getAnimations().find(a => a.transitionProperty === event.propertyName)
          if (!fade) return
          events.abort()
          paused = fade
          fade.pause()
          fade.currentTime = fade.effect.getTiming().duration / 2
          frame = requestAnimationFrame(() => {
            clearTimeout(timeout)
            const material = getComputedStyle(node)
            const filter = material.backdropFilter
            const id = filter.match(/url\(["']?[^)]*?#([^)"']+)/)?.[1]
            resolve({
              host: Number(material.opacity),
              content: Number(getComputedStyle(node.querySelector('[role="dialog"]')).opacity),
              tint: material.backgroundColor,
              backing: Number(/opacity\(([\d.e+-]+)\)/.exec(filter)?.[1]),
              liveFilter: !!id && !!document.getElementById(id),
            })
            fade.play()
          })
        }
        timeout = setTimeout(() => {
          stop()
          resolve(null)
        }, 8000)
        node.addEventListener('transitionrun', capture, { signal: events.signal })
      })
      return { samples, stop }
    })
    try {
      await page.keyboard.press('Escape')
      const frame = await sample.evaluate(state => state.samples)
      assert(frame, 'The native inspector exit transition must be observed')
      assert(frame.liveFilter && frame.host === 1, 'Keep the original live glass surface')
      assert.equal(frame.tint, openTint, 'Keep the fill behind the visible text through the middle of dismissal')
      assert(frame.content > .1 && frame.content < .8 && frame.backing > frame.content + .2,
        'While inspector text is visible, the underlying gallery should still be frosted')
      await expect(panel).toHaveCount(0)
      await expect(trigger).toBeFocused()
      return frame
    } finally {
      await sample.evaluate(state => state.stop()).catch(() => {})
      await sample.dispose()
    }
  }, .1)
}
