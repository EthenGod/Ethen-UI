import assert from 'node:assert/strict'
import { expect } from '@playwright/test'

export async function checkGlassSliderFill(browser, baseUrl) {
  const page = await browser.newPage({ viewport: { width: 1063, height: 1200 } })
  try {
    await page.goto(baseUrl + '?mode=light#glass')
    const input = page.locator('[data-component="glass-slider"]').getByRole('slider', { name: '音量' })
    await input.scrollIntoViewIfNeeded()
    const geometry = () => input.evaluate(node => {
      const rail = node.parentElement.querySelector('.dk-slider-rail')
      const fill = rail.querySelector('.dk-slider-fill')
      const r = rail.getBoundingClientRect(), f = fill.getBoundingClientRect()
      const thumb = rail.querySelector('.dk-slider-thumb').getBoundingClientRect()
      const end = getComputedStyle(node).direction === 'rtl' ? f.left : f.right
      const progress = (node.valueAsNumber - Number(node.min)) / (Number(node.max) - Number(node.min))
      const visibleWidth = Math.max(0, Math.min(r.right, f.right) - Math.max(r.left, f.left))
      return {
        endError: Math.abs(end - thumb.x - thumb.width / 2),
        widthError: Math.abs(visibleWidth - r.width * progress),
        // Scaling a full-width bar would also squeeze the moving end's horizontal radius.
        capRadius: parseFloat(getComputedStyle(fill).borderTopRightRadius) * f.width / fill.offsetWidth,
        railRadius: r.height / 2,
      }
    })
    const readings = []
    for (const [key, value] of [[null, '64'], ['Home', '0'], ['ArrowRight', '1'], ['End', '100']]) {
      if (key) await input.press(key)
      await expect(input).toHaveValue(value)
      const details = await geometry()
      assert(details.widthError < .6 && details.endError < .6, 'Keyboard and initial values must paint immediately')
      if (value === '64') assert(details.capRadius >= details.railRadius - .1, 'The moving cap lost its curvature')
      readings.push({ value, ...details })
    }
    // Inspect an actual intermediate CSS frame, including the capped distance on a large jump.
    const clock = await page.context().newCDPSession(page)
    let follow
    try {
      await clock.send('Animation.enable')
      await clock.send('Animation.setPlaybackRate', { playbackRate: .05 })
      const rail = await input.locator('..').locator('.dk-slider-rail').boundingBox()
      const y = rail.y + rail.height / 2
      await page.mouse.move(rail.x + rail.width, y)
      await page.mouse.down()
      await page.mouse.move(rail.x + rail.width * .4, y)
      await expect(input).toHaveValue('40')
      follow = await input.evaluate(node => {
        const rail = node.parentElement.querySelector('.dk-slider-rail')
        const fill = rail.querySelector('.dk-slider-fill')
        const animation = fill.getAnimations().find(a => a.transitionProperty === '--eu-glass-slider-follow')
        if (!animation) return null
        const duration = Number(animation.effect.getTiming().duration)
        animation.pause()
        animation.currentTime = duration / 2
        const end = fill.getBoundingClientRect().right - rail.getBoundingClientRect().x
        const thumb = parseFloat(getComputedStyle(rail.lastElementChild).translate)
        animation.play()
        return { duration, gap: end - thumb, thumbError: Math.abs(thumb / rail.clientWidth - .4) }
      })
      assert(follow && follow.duration < 100 && follow.gap > .25 && follow.gap < 6.6 && follow.thumbError < .01,
        'Only the fill should trail the pointer, within the refracting thumb')
    } finally {
      await page.mouse.up()
      await clock.send('Animation.setPlaybackRate', { playbackRate: 1 })
      await clock.detach()
    }
    await expect.poll(async () => (await geometry()).endError).toBeLessThan(.6)
    await page.emulateMedia({ forcedColors: 'active' })
    const colors = await input.evaluate(node => {
      const rail = node.parentElement.querySelector('.dk-slider-rail')
      const clip = rail.querySelector('.dk-slider-fill-clip'), fill = clip.firstElementChild
      const clipColor = getComputedStyle(clip).backgroundColor
      return {
        track: clipColor === 'rgba(0, 0, 0, 0)' ? getComputedStyle(rail).backgroundColor : clipColor,
        fill: getComputedStyle(fill).backgroundColor,
      }
    })
    assert.notEqual(colors.track, colors.fill, 'Forced colors hid the fill against its track')
    return { readings, follow, colors }
  } finally {
    await page.close()
  }
}
