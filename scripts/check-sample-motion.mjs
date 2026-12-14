import assert from 'node:assert/strict'
import { expect } from '@playwright/test'
import { sampleAnimation } from './browser-animation-sampling.mjs'

const samples = [
  ['default', '.eu-show-palette-sample span', 'background-color', 4],
  ['glass', '.eu-lg-bars > span', 'height', 7],
]

// Changing the duration to zero alone leaves an in-flight CSS transition
// running. Hold the browser clock so even a busy frame tests interruption.
export async function checkSampleMotion(browser, baseUrl) {
  const evidence = {}
  for (const [skin, selector, property, count] of samples) {
    const page = await browser.newPage({ viewport: { width: 1280, height: 850 }, reducedMotion: 'no-preference' })
    try {
      await page.goto(baseUrl + '?mode=light#' + skin)
      const spans = page.locator(selector)
      // The glass gallery loads its component tree in a separate chunk.
      await spans.first().waitFor({ state: 'attached' })
      await expect(spans).toHaveCount(count)
      const read = () => spans.evaluateAll((nodes, name) => nodes.map(node => ({
        value: getComputedStyle(node).getPropertyValue(name),
        running: node.getAnimations().some(animation => animation.transitionProperty === name),
      })), property)
      const center = node => node.scrollIntoView({ behavior: 'instant', block: 'center' })
      await spans.first().evaluate(center)
      await expect(spans.first()).toBeVisible()
      const before = await read()
      let choose
      if (skin === 'default') {
        const select = page.locator('[role=article][data-component=select]').getByRole('button', { name: /强调色/ })
        await select.evaluate(center)
        await select.click()
        const option = page.getByRole('option', { name: /松石绿/ })
        await expect(option).toBeVisible()
        await option.focus()
        choose = () => page.keyboard.press('Enter')
      } else {
        const week = page.getByRole('radiogroup', { name: '时间范围' }).getByRole('radio', { name: '周', exact: true })
        await expect(week).toBeChecked()
        await week.evaluate(center)
        await week.focus()
        choose = () => page.keyboard.press('ArrowRight')
      }
      await sampleAnimation(page, async () => {
        await choose()
        await expect.poll(async () => (await read()).filter(item => item.running).length).toBe(count)
        await page.emulateMedia({ reducedMotion: 'reduce' })
        await expect.poll(async () => (await read()).some(item => item.running)).toBe(false)
        const settled = await read()
        assert.equal(settled.length, count)
        assert(settled.every((item, i) => item.value !== before[i].value), skin + ' reaches the new choice')
        evidence[skin] = settled.map(item => item.value)
      }, 0)
    } finally {
      await page.close()
    }
  }
  return evidence
}
