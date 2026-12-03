import assert from 'node:assert/strict'
import { expect } from '@playwright/test'

// Supply ordinary unequal captions to the same production control the gallery
// displays as equal time ranges. Drive both directions with native arrow keys.
export async function checkGlassSelectionTravel(group) {
  await group.evaluate(el => {
    el.closest('.eu-lg-segmented-demo').classList.remove('eu-lg-segmented-demo')
    el.querySelectorAll('button').forEach((button, index) => {
      button.textContent = ['Overview', 'Workspace preferences', 'Me'][index]
    })
  })
  const radios = group.getByRole('radio'), long = radios.nth(1), short = radios.nth(2)
  const pane = group.locator('.dk-selection-pane')
  const result = {}
  for (const dir of ['ltr', 'rtl']) {
    await group.evaluate((el, direction) => { el.dir = direction }, dir)
    await short.click()
    await long.click()
    await expect.poll(async () => {
      const a = await pane.boundingBox(), b = await long.boundingBox()
      return a && b ? Math.abs(a.x - b.x) + Math.abs(a.width - b.width) : Infinity
    }).toBeLessThanOrEqual(2)
    const trace = await group.evaluateHandle(el => {
      const surface = el.querySelector('.dk-selection-pane')
      const edges = node => {
        const r = node.getBoundingClientRect(), left = el.getBoundingClientRect().left
        return [r.left - left, r.right - left]
      }
      const samples = [], origin = edges(surface)[0]
      const observer = new MutationObserver(() => {
        const animations = surface.getAnimations().filter(a => ['left', 'transform', 'width'].includes(a.transitionProperty))
        if (!animations.length) return
        const at = ms => {
          animations.forEach(a => { a.pause(); a.currentTime = Math.min(ms, Number(a.effect.getTiming().duration)) })
          return edges(surface)
        }
        samples.push({ target: edges(el.querySelector('[aria-checked="true"]'))[0], track: el.getBoundingClientRect().width,
          start: at(0), halfway: at(125), interrupted: at(95) })
      })
      observer.observe(el, { subtree: true, attributes: true, attributeFilter: ['aria-checked'] })
      return { origin, samples, observer }
    })
    try {
      await long.press(dir === 'ltr' ? 'ArrowRight' : 'ArrowLeft')
      await expect(short).toBeChecked()
      await short.press(dir === 'ltr' ? 'ArrowLeft' : 'ArrowRight')
      await expect(long).toBeChecked()
      const { origin, samples } = await trace.evaluate(({ origin, samples }) => ({ origin, samples }))
      assert.equal(samples.length, 2, 'Both selections must animate')
      const [out, back] = samples
      assert(out.halfway[0] >= Math.min(origin, out.target) - 2 && out.halfway[0] <= Math.max(origin, out.target) + 2
        && out.halfway[0] >= -2 && out.halfway[1] <= out.track + 2, 'Unequal options sent the pane past its destination: ' + JSON.stringify(out))
      assert(back.start.every((n,i) => Math.abs(n - out.interrupted[i]) <= 1),
        'Reversing the selection jumped on its first frame: ' + JSON.stringify(samples))
      result[dir] = samples
    } finally {
      await trace.evaluate(({ observer }) => observer.disconnect())
      await trace.dispose()
      await pane.evaluate(el => el.getAnimations().forEach(a => a.finish()))
    }
  }
  return result
}
