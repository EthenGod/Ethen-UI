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
    const lens = input.locator('..').locator('.dk-slider-thumb')
    const plane = lens.locator('.eu-slider-optical-plane')
    const softness = () => plane.evaluate(el => parseFloat(getComputedStyle(el).getPropertyValue('--eu-glass-slider-softness')))
    const restingSoftness = await softness()
    const filter = () => plane.evaluate(el => getComputedStyle(el).backdropFilter)
    await expect.poll(filter).toMatch(/blur\([\d.]+px\).*url\(.*saturate/)
    const originalFilter = await filter()
    const tint = () => lens.evaluate(el => getComputedStyle(el).getPropertyValue('--dk-glass-tint').trim())
    const idleTint = await tint()
    assert.equal(idleTint, '31%')
    const coating = () => lens.evaluate(el => getComputedStyle(el, '::after').boxShadow)
    await expect.poll(coating).toMatch(/0\.31\).*14px inset/)
    // Inspect an actual intermediate CSS frame, including the capped distance on a large jump.
    const clock = await page.context().newCDPSession(page)
    let follow, opticalFrame
    try {
      await clock.send('Animation.enable')
      await clock.send('Animation.setPlaybackRate', { playbackRate: .05 })
      const rail = await input.locator('..').locator('.dk-slider-rail').boundingBox()
      const y = rail.y + rail.height / 2
      await page.mouse.move(rail.x + rail.width, y)
      await page.mouse.down()
      await expect.poll(tint).toBe('4%')
      assert.deepEqual(await lens.evaluate(el => {
        const style = getComputedStyle(el)
        return { border: style.borderColor, outline: style.outlineStyle }
      }), { border: 'rgba(0, 0, 0, 0)', outline: 'none' })
      opticalFrame = await plane.evaluate(async el => {
        let transition
        const deadline = performance.now() + 2000
        do {
          await new Promise(requestAnimationFrame)
          transition = el.getAnimations().find(a => a.transitionProperty === '--eu-glass-slider-softness')
        } while (!transition && performance.now() < deadline)
        if (!transition) throw Error('No optical transition on pointer hold')
        transition.pause()
        const duration = Number(transition.effect.getTiming().duration)
        const originalTime = transition.currentTime
        transition.currentTime = duration / 2
        const halfway = parseFloat(getComputedStyle(el).getPropertyValue('--eu-glass-slider-softness'))
        const target = parseFloat(transition.effect.getKeyframes().at(-1)['--eu-glass-slider-softness'])
        transition.currentTime = originalTime
        transition.play()
        return { halfway,target,duration }
      })
      assert(opticalFrame.target < opticalFrame.halfway && opticalFrame.halfway < restingSoftness,
        'The pressed lens should narrow, and smoothly approach, its sampled blur')
      await page.mouse.move(rail.x + rail.width * .4, y)
      await expect(input).toHaveValue('40')
      assert.equal(await tint(), '4%')
      await expect(input.locator('../..').locator('output')).toHaveText('40 %')
      const movingTarget = await plane.evaluate(el => {
        const fade = el.getAnimations().find(a => a.transitionProperty === '--eu-glass-slider-softness')
        return parseFloat(fade?.effect.getKeyframes().at(-1)['--eu-glass-slider-softness'] ??
          getComputedStyle(el).getPropertyValue('--eu-glass-slider-softness'))
      })
      assert.equal(movingTarget, opticalFrame.target, 'Motion should keep the same pressed softness target')
      const rec = await plane.evaluate(el => {
        const cs = getComputedStyle(el)
        const lens = el.parentElement
        return {
          filter: cs.backdropFilter.match(/#[^"')]+/)?.[0],
          size: [el.offsetWidth, el.offsetHeight],
          transform: [cs.scale, cs.rotate],
          tint: getComputedStyle(lens).getPropertyValue('--dk-glass-tint').trim(),
        }
      })
      assert.equal(rec.filter, originalFilter.match(/#[^"')]+/)?.[0])
      assert.deepEqual(rec.size, [56, 36], 'The optical sampling plane keeps its dimensions')
      assert.deepEqual(rec.transform, ['none', 'none'], 'Stretch the aperture without transforming the sampled backdrop')
      assert.equal(rec.tint, '4%')
      const sampleFollow = (target) => input.evaluate((node, target) => {
        const rail = node.parentElement.querySelector('.dk-slider-rail')
        const fill = rail.querySelector('.dk-slider-fill')
        const animation = fill.getAnimations().find(a => a.transitionProperty === '--eu-glass-slider-follow')
        if (!animation) return null
        const duration = Number(animation.effect.getTiming().duration)
        const thumb = parseFloat(getComputedStyle(rail.lastElementChild).translate)
        const capOffset = () => fill.getBoundingClientRect().right - rail.getBoundingClientRect().x - thumb
        animation.pause()
        const gaps = [.2, .55, .85, .985].map(phase => {
          animation.currentTime = duration * phase
          return capOffset()
        })
        animation.finish()
        return { duration, gaps, settled: capOffset(), thumbError: Math.abs(thumb / rail.clientWidth - target) }
      }, target)
      const down = await sampleFollow(.4)
      await page.mouse.move(rail.x + rail.width * .7, y)
      await expect(input).toHaveValue('70')
      await expect(input.locator('../..').locator('output')).toHaveText('70 %')
      const up = await sampleFollow(.7)
      for (const [direction, signed] of [[down, 1], [up, -1]]) {
        assert(direction && direction.duration <= 110 && direction.thumbError < .01)
        const gaps = direction.gaps.map(gap => gap * signed)
        assert(gaps[0] > 2.5 && gaps[0] < 4.7 && gaps[3] < .8 && Math.abs(direction.settled) < .2,
          'The illuminated end should visibly trail in either direction and then converge')
        assert(gaps.every((gap, i) => gap >= -.05 && (i === 0 || gap <= gaps[i - 1] + .05)),
          'The trailing cap should never move past the thumb during settling')
      }
      follow = { down, up }
    } finally {
      await page.mouse.up()
      await clock.send('Animation.setPlaybackRate', { playbackRate: 1 })
      await clock.detach()
    }
    await expect.poll(async () => (await geometry()).endError).toBeLessThan(.6)
    await expect.poll(softness).toBeCloseTo(restingSoftness,2)
    assert.equal(await tint(),idleTint)
    await expect.poll(coating).toMatch(/0\.31\).*14px inset/)
    assert.equal(await filter(),originalFilter,'Release should restore the same underlying lens filter')
    assert.equal(await lens.evaluate(el => getComputedStyle(el).outlineStyle), 'none')
    await input.press('ArrowRight')
    await expect.poll(() => lens.evaluate(el => getComputedStyle(el).outlineStyle)).toBe('solid')
    await page.emulateMedia({ reducedMotion: 'reduce' })
    const rail = await input.locator('..').locator('.dk-slider-rail').boundingBox()
    await page.mouse.move(rail.x + rail.width * .7, rail.y + rail.height / 2)
    await page.mouse.down()
    await page.mouse.move(rail.x + rail.width * .3, rail.y + rail.height / 2)
    await expect.poll(async () => (await geometry()).endError).toBeLessThan(.6)
    await page.mouse.up()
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
    assert.equal(await filter(),'none','Forced colors should disable the optical filter')
    return { readings, follow, opticalFrame, colors }
  } finally {
    await page.close()
  }
}
