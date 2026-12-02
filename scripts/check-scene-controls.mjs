import assert from 'node:assert/strict'
import { chromium, expect } from '@playwright/test'

const [baseUrl] = process.argv.slice(2)
assert(baseUrl, 'Pass the gallery URL or the absolute file URL of its offline preview')
const browser = await chromium.launch({ executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH })
const labels = [['蓝灰', 'ribbon'], ['海蓝', 'blue'], ['银灰', 'neutral']]

function locationFor(mode, reduced = false) {
  const url = new URL(baseUrl)
  url.hash = 'glass'
  url.searchParams.set('mode', mode)
  if (reduced) url.searchParams.set('motion', 'reduced')
  return url.href
}

// Take over the real CSS transition at a reproducible time. A fixed delay between
// clicks can miss every intermediate frame on a software renderer.
async function changeColor(button, stop, pause) {
  const sample = await stop.evaluateHandle((element, pause) => {
    const result = new Promise(resolve => {
      const observer = new MutationObserver(() => {
        getComputedStyle(element).stopColor
        const animation = element.getAnimations().find(a => a.transitionProperty === 'stop-color')
        observer.disconnect()
        clearTimeout(timer)
        if (!animation) { resolve(null); return }
        if (pause) {
          animation.pause()
          animation.currentTime = animation.effect.getTiming().duration / 2
        }
        const frames = animation.effect.getKeyframes()
        resolve({ from: frames[0].stopColor, current: getComputedStyle(element).stopColor, to: frames.at(-1).stopColor })
      })
      const timer = setTimeout(() => { observer.disconnect(); resolve(null) }, 5000)
      observer.observe(element.closest('.eu-suite-root'), { attributes: true, attributeFilter: ['data-scene'] })
    })
    return { result }
  }, pause)
  try {
    await button.click()
    const colors = await sample.evaluate(handle => handle.result)
    assert(colors, 'Changing the scene must transition the wallpaper color')
    return colors
  } finally { await sample.dispose() }
}

async function desktop(mode) {
  const page = await browser.newPage({ viewport: { width: 1027, height: 1180 } })
  try {
    await page.goto(locationFor(mode))
    const group = page.getByRole('group', { name: '玻璃背景' })
    const buttons = group.getByRole('button')
    const stop = page.locator('#suite-glass-ground stop').first()
    const palette = []
    for (const [name, id] of labels) {
      const button = group.getByRole('button', { name: name + '背景' })
      await button.click()
      await expect(page.locator('.eu-suite-root')).toHaveAttribute('data-scene', id)
      await expect(group.locator('[aria-pressed="true"]')).toHaveCount(1)
      await expect(button).toHaveAttribute('aria-pressed', 'true')
      await expect(button.locator('svg')).toHaveCSS('opacity', '1')
      await expect(button).toHaveCSS('outline-style', 'none')
      assert.notEqual(await button.evaluate(node => getComputedStyle(node).backdropFilter), 'none')
      palette.push(await stop.evaluate(async node => {
        getComputedStyle(node).stopColor
        await Promise.allSettled(node.getAnimations().map(a => a.finished))
        return getComputedStyle(node).stopColor
      }))
    }
    assert.equal(new Set(palette).size, 3)
    await buttons.first().focus()
    await page.keyboard.press('Tab')
    await expect(buttons.nth(1)).toBeFocused()
    await expect(buttons.nth(1)).toHaveAttribute('data-focus-visible', /^(true)?$/)
    assert.notEqual(await buttons.nth(1).evaluate(node => getComputedStyle(node).outlineStyle), 'none')
    await page.keyboard.press('Space')
    await expect(buttons.nth(1)).toHaveAttribute('aria-pressed', 'true')

    await buttons.first().hover()
    await expect(buttons.first()).toHaveAttribute('data-hovered', /^(true)?$/)
    await page.mouse.down()
    await expect.poll(() => buttons.first().evaluate(node => parseFloat(getComputedStyle(node).scale) || 1)).toBeGreaterThan(1)
    await page.mouse.up()
    await expect(stop).toHaveCSS('stop-color', palette[0])
    const forward = await changeColor(buttons.nth(1), stop, true)
    assert.notEqual(forward.current, forward.from)
    assert.notEqual(forward.current, forward.to)
    const reverse = await changeColor(buttons.first(), stop, false)
    assert.equal(reverse.from, forward.current)
    await expect(stop).toHaveCSS('stop-color', palette[0])
  } finally { await page.close() }
}

async function touchAndReduced() {
  const page = await browser.newPage({ viewport: { width: 320, height: 568 }, hasTouch: true })
  try {
    for (const system of [false, true]) {
      await page.emulateMedia({ reducedMotion: system ? 'reduce' : 'no-preference' })
      await page.goto(locationFor('dark', !system))
      const button = page.getByRole('group', { name: '玻璃背景' }).getByRole('button', { name: '海蓝背景' })
      const box = await button.boundingBox()
      assert(box.width >= 44 && box.height >= 44)
      const stop = page.locator('#suite-glass-ground stop').first()
      const initial = await stop.evaluate(node => getComputedStyle(node).stopColor)
      await button.tap({ position: { x: 4, y: box.height / 2 } })
      await expect(button).toHaveAttribute('aria-pressed', 'true')
      const final = await stop.evaluate(async node => {
        await new Promise(requestAnimationFrame)
        return { running: node.getAnimations().length, color: getComputedStyle(node).stopColor }
      })
      assert.equal(final.running, 0)
      assert.notEqual(final.color, initial)
    }
  } finally { await page.close() }
}

try {
  await desktop('light')
  await desktop('dark')
  await touchAndReduced()
  console.log('PASS glass scene colors, material, reversals, pointer, keyboard and reduced motion')
} finally { await browser.close() }
