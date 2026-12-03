import assert from 'node:assert/strict'
import { expect } from '@playwright/test'

// The gallery uses equal-width time ranges. Exercise the same control with
// ordinary unequal labels, including a reversal while its pane is still moving.
export async function checkGlassSelectionTravel(group) {
  const radios = group.getByRole('radio')
  await group.evaluate(el => {
    el.closest('.eu-lg-segmented-demo').classList.remove('eu-lg-segmented-demo')
    el.querySelectorAll('button').forEach((button, index) => {
      button.textContent = ['Overview', 'Workspace preferences', 'Me'][index]
    })
  })
  const long = radios.nth(1), short = radios.nth(2)
  await long.click()
  const pane = group.locator('.dk-selection-pane')
  await expect.poll(async () => {
    const a = await pane.boundingBox(), b = await long.boundingBox()
    return a && b ? Math.abs(a.x - b.x) + Math.abs(a.width - b.width) : Infinity
  }).toBeLessThanOrEqual(2)
  const trace = await group.evaluateHandle(el => {
    const surface = el.querySelector('.dk-selection-pane')
    const x = node => node.getBoundingClientRect().left - el.getBoundingClientRect().left
    const samples = [], from = x(surface)
    const observe = new MutationObserver(() => {
      const animations = surface.getAnimations().filter(a => ['left', 'transform', 'width'].includes(a.transitionProperty))
      const target = el.querySelector('[aria-checked="true"]')
      if (!animations.some(a => ['left', 'transform'].includes(a.transitionProperty)) || !target) return
      for (const a of animations) {
        a.pause()
        a.currentTime = Number(a.effect.getTiming().duration) / 2
      }
      const left = x(surface)
      samples.push({ left, right: left + surface.getBoundingClientRect().width, target: x(target), track: el.getBoundingClientRect().width })
    })
    observe.observe(el, { subtree: true, attributes: true, attributeFilter: ['aria-checked'] })
    return { from, samples, observe }
  })
  try {
    await long.press('ArrowRight')
    await expect(short).toBeChecked()
    await short.press('ArrowLeft')
    await expect(long).toBeChecked()
    const { from, samples } = await trace.evaluate(({ from, samples }) => ({ from, samples }))
    assert.equal(samples.length, 2, 'Both keyboard selections must run a shared-pane transition')
    let start = from
    for (const sample of samples) {
      assert(sample.left >= Math.min(start, sample.target) - 2 && sample.left <= Math.max(start, sample.target) + 2
        && sample.right <= sample.track + 2, 'Unequal options sent the selection beyond the track: ' + JSON.stringify(sample))
      start = sample.left
    }
    return samples
  } finally {
    await trace.evaluate(({ observe }) => observe.disconnect())
    await trace.dispose()
    await pane.evaluate(el => el.getAnimations().forEach(a => a.finish()))
  }
}
