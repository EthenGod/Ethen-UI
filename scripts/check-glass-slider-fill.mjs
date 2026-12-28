import assert from 'node:assert/strict'
import { expect } from '@playwright/test'
import { pauseBeforeInput } from './browser-animation-sampling.mjs'

async function checkSliderTravel(page, input, lens, plane) {
  // Pin the gallery to its visible-gutter width for the coordinate replay.
  // The document-rail checks cover focus, reveal, and recentering separately.
  await page.addStyleTag({ content: 'html[data-eu-document-rail] { --eu-doc-reserved: var(--eu-doc-rail); }' })
  await input.press('Home')
  const rail = await input.locator('..').locator('.dk-slider-rail').boundingBox()
  const y = rail.y + rail.height / 2
  const x = progress => rail.x + rail.width * progress
  const frame = () => lens.evaluate(el => {
    const r = el.getBoundingClientRect(), cs = getComputedStyle(el)
    const filter = getComputedStyle(el.firstElementChild).backdropFilter
    const track = el.parentElement
    const fill = track.querySelector('.dk-slider-fill').getBoundingClientRect()
    const id = filter.match(/#([^"')]+)/)?.[1]
    const optics = document.getElementById(id)
    const red = optics?.querySelector('[data-dk-red-wave]')
    const mean = optics?.querySelector('feDisplacementMap')
    return {
      x: r.x + r.width / 2, y: r.y + r.height / 2, w: r.width, h: r.height,
      offset: parseFloat(cs.translate), fill: fill.right - track.getBoundingClientRect().left, shapeX: parseFloat(cs.getPropertyValue('--eu-slider-strain-x')) || 0,
      filter, id, shift: red && Number(mean.getAttribute('scale')) - Number(red.getAttribute('scale')),
    }
  })
  await pauseBeforeInput(page)
  const start = await frame()
  await page.mouse.click(x(.68), y)
  await expect(input).toHaveValue('68')
  const first = await frame()
  assert(Math.abs(first.offset - start.offset) < 1, 'The click should start at the painted position')
  // Start the reversal once the next click is outside the painted lens.
  await page.clock.runFor(96)
  // Retarget on a simulated paint boundary. Advancing 48 ms afterwards then
  // observes the 48 ms animation frame rather than an earlier painted frame.
  const boundary = await page.evaluateHandle(() => {
    const marker = { at: null }
    requestAnimationFrame(at => { marker.at = at })
    return marker
  })
  try {
    let aligned = false
    for (let step = 0; step < 16 && !aligned; step++) {
      await page.clock.runFor(1)
      aligned = await boundary.evaluate(marker => marker.at === performance.now())
    }
    assert(aligned, 'The slider reversal must begin on a simulated paint boundary')
  } finally { await boundary.dispose() }
  const forward = await frame()
  assert(forward.offset > first.offset + 4 && forward.offset < rail.width * .68 - 4)
  await page.mouse.click(x(.12), y)
  await expect(input).toHaveValue('12')
  const reversedStart = await frame()
  assert(Math.abs(reversedStart.offset - forward.offset) < 1, 'Retarget from the frame already on screen')
  await page.clock.runFor(48)
  const reversed = await frame()
  assert(reversed.offset < reversedStart.offset - 4 && reversed.offset > rail.width * .12 + 2,
    'The reversed lens should move between the painted and destination frames: ' +
      JSON.stringify({ from: reversedStart.offset, sampled: reversed.offset, width: rail.width }))
  await page.clock.runFor(210)
  assert(Math.abs((await frame()).offset - rail.width * .12) < .6)

  await page.mouse.move(x(.67), y)
  await page.mouse.down()
  await page.clock.runFor(48)
  const heldTrack = await frame()
  assert(heldTrack.offset > rail.width * .12 + 5 && heldTrack.offset < rail.width * .67 - 5,
    'An empty-track press must move before pointerup')
  assert(Math.abs(heldTrack.fill - heldTrack.offset) < 1, 'The fill should follow the held preview')
  await expect(input).toHaveValue('12')
  await page.mouse.move(x(.78), y)
  await page.clock.runFor(16)
  const takeover = await frame()
  await expect(input).toHaveValue('78')
  assert(takeover.offset >= heldTrack.offset - 1 && takeover.offset < rail.width * .78 - 8,
    'Early motion must take over from the painted frame')
  await page.clock.runFor(165)
  const tracked = await frame()
  assert(Math.abs(tracked.offset - rail.width * .78) < .7)
  await page.mouse.up()

  await page.mouse.move(x(.25), y)
  await page.mouse.down()
  await page.clock.runFor(245)
  const arrivedHeld = await frame()
  assert(Math.abs(arrivedHeld.offset - rail.width * .25) < .7)
  await expect(input).toHaveValue('78')
  await page.mouse.move(x(.29), y)
  await page.clock.runFor(16)
  const lateDrag = await frame()
  assert(Math.abs(lateDrag.offset - rail.width * .29) < .7, 'After arrival the thumb should directly follow the pointer')
  await page.mouse.up()
  await expect(input).toHaveValue('29')

  // Release before the next animation frame, slightly off the lens centre.
  await page.mouse.move(x(.29) + 8, y)
  await page.mouse.down()
  await page.mouse.move(x(.12) + 8, y)
  await page.mouse.up()
  await expect(input).toHaveValue('12')
  await page.clock.runFor(240)
  await page.mouse.click(x(.6), y)
  await expect(input).toHaveValue('60')
  await page.clock.runFor(240)
  await page.clock.resume()
  await page.mouse.move(x(.6), y)
  await page.mouse.down()
  await expect.poll(() => plane.evaluate(e => getComputedStyle(e).backdropFilter)).toMatch(/blur\(0\.62px\)/)
  await expect.poll(async () => (await frame()).shift ?? 0).toBeGreaterThan(1)
  const held = await frame()
  await pauseBeforeInput(page)
  await page.mouse.move(x(.6), y - 44)
  await page.clock.runFor(160)
  const raised = await frame()
  await page.mouse.move(x(.6), y + 43)
  await page.clock.runFor(160)
  const lowered = await frame()
  await expect(input).toHaveValue('60')
  for (const vertical of [raised, lowered]) {
    assert(vertical.h > held.h + 1)
    assert.equal(vertical.id, held.id)
    assert.equal(vertical.filter, held.filter)
  }
  assert(raised.y < held.y - 2 && lowered.y > held.y + 2, 'Vertical pull should follow its direction')
  await page.mouse.move(x(1) + 46, y)
  await page.clock.runFor(160)
  await expect(input).toHaveValue('100')
  const high = await frame()
  await page.mouse.move(x(0) - 43, y)
  await page.clock.runFor(32)
  const turning = await frame()
  await page.clock.runFor(160)
  await expect(input).toHaveValue('0')
  const low = await frame()
  assert(high.x > x(1) + .6 && low.x < x(0) - .6)
  assert(high.w > held.w + 2 && low.w > held.w + 2)
  assert(turning.shapeX < high.shapeX && turning.shapeX > low.shapeX, 'The spring should reverse through an intermediate deformation')
  await page.mouse.up()
  await page.clock.runFor(350)
  await page.clock.resume()
  await expect.poll(async () => (await frame()).w).toBeCloseTo(42, 1)
  return { start, first, forward, reversedStart, reversed, heldTrack, takeover, tracked, arrivedHeld, lateDrag,
    held, raised, lowered, high, turning, low }
}

async function checkTouchTrack(browser, baseUrl) {
  const p = await browser.newPage({ viewport: { width: 390, height: 780 }, hasTouch: true, isMobile: true })
  try {
    await p.clock.install()
    await p.goto(baseUrl + '?mode=dark#glass')
    const input = p.locator('[data-component="glass-slider"]').getByRole('slider', { name: '音量' })
    const rail = input.locator('..').locator('.dk-slider-rail')
    await rail.evaluate(el => el.scrollIntoView({ block: 'center', behavior: 'instant' }))
    const box = await rail.boundingBox(), x = box.x + box.width * .24, y = box.y + box.height / 2
    const read = () => rail.locator('.dk-slider-thumb').evaluate(el => parseFloat(el.style.translate))
    const cdp = await p.context().newCDPSession(p)
    await pauseBeforeInput(p)
    const initial = await read()
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] })
    await p.clock.runFor(48)
    assert((await read()) < initial - 4, 'A touch hold can preview the track position')
    await expect(input).toHaveValue('64')
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchCancel', touchPoints: [] })
    await p.clock.runFor(145)
    await expect(input).toHaveValue('64')
    assert(Math.abs((await read()) - initial) < 1, 'A cancelled preview must restore the painted value')

    const start = await read()
    await p.touchscreen.tap(x, y)
    await expect(input).toHaveValue('24')
    assert(Math.abs((await read()) - start) < 1, 'A touch tap should also use the track motion')
    await p.clock.runFor(64)
    const middle = await read()
    assert(middle < start - 4 && middle > box.width * .24 + 4)
    await p.clock.runFor(220)
    const end = await read()
    assert(Math.abs(end - box.width * .24) < 1)
    await p.clock.resume()

    // A mostly horizontal drag must not start a native touch scroll that
    // consumes the next unrelated tap, even when scrollY never changed.
    const startX = box.x + box.width * .24
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: startX, y }] })
    for (const [dx, dy] of [[8, 1], [17, 3], [28, 4], [40, 6], [55, 7]]) {
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: startX + dx, y: y + dy }] })
    }
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
    await expect.poll(async () => Number(await input.inputValue())).toBeGreaterThan(39)
    const switches = p.locator('[data-component="glass-switch"]')
    const sync = switches.getByRole('switch', { name: '自动同步', exact: true })
    await expect(sync).not.toBeChecked()
    await switches.locator('label[for]').filter({ hasText: '自动同步' }).tap()
    await expect(sync).toBeChecked()
    return { start, middle, end, cancelled: true, nextLabelTap: true }
  } finally {
    await p.close()
  }
}

export async function checkGlassSliderFill(browser, baseUrl) {
  const page = await browser.newPage({ viewport: { width: 1063, height: 1200 } })
  try {
    await page.clock.install()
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
        railWidth: r.width,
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
      if (readings.length) assert.equal(details.railWidth, readings[0].railWidth, 'The readout must never resize the track')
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
    const profile = await plane.evaluate(async el => {
      const id = getComputedStyle(el).backdropFilter.match(/#([^"')]+)/)?.[1]
      const filter = document.getElementById(id)
      const texture = new Image()
      texture.src = filter.querySelector('feImage').getAttribute('href')
      await texture.decode()
      const canvas = document.createElement('canvas')
      const { width, height } = texture
      canvas.width = width
      canvas.height = height
      const context = canvas.getContext('2d')
      context.drawImage(texture, 0, 0)
      const { data } = context.getImageData(0, 0, width, height)
      const scale = Number(filter.querySelector('feDisplacementMap').getAttribute('scale'))
      const field = (x, y) => (data[(y * width + x) * 4 + 1] - 128) * scale / 255
      const cx = width / 2, cy = height / 2
      const side = cx - Math.floor(el.offsetWidth * .39)
      const samples = Array.from({ length: el.offsetHeight }, (_, i) => i + cy - el.offsetHeight / 2)
      const ordered = x => samples.every((y, i) => i === 0 || y + field(x, y) > y - 1 + field(x, y - 1))
      const rim = (x, y) => data[(y * width + x) * 4 + 2]
      return {
        name: filter.dataset.profile,
        center: Math.max(...samples.filter(y => Math.abs(y - cy) <= 5).map(y => Math.abs(field(cx + 8, y)))),
        bend: Math.abs(field(side, cy + 8)),
        shoulder: Math.abs(field(cx + 8, cy + 13)),
        ordered: ordered(side) && ordered(cx + 8),
        rim: [rim(cx, cy - 13), rim(cx, cy), rim(cx, cy + 13)],
        restReflection: Number(filter.querySelector('[data-dk-volume-rim]').getAttribute('slope')),
      }
    })
    assert.equal(profile.name, 'volume-capsule')
    assert(profile.center < .2 && profile.bend > 2 && profile.shoulder > 2 && profile.ordered,
      'Keep the rail straight in the middle and bend the surrounding backdrop without folding')
    assert(profile.rim[0] > profile.rim[2] && profile.rim[2] > profile.rim[1],
      'The broad reflection follows the edge normal and leaves the center clear')
    const reflectedLight = () => plane.evaluate(el => {
      const id = getComputedStyle(el).backdropFilter.match(/#([^"')]+)/)?.[1]
      return Number(document.getElementById(id).querySelector('[data-dk-volume-rim]').getAttribute('slope'))
    })
    const tint = () => lens.evaluate(el => getComputedStyle(el).getPropertyValue('--dk-glass-tint').trim())
    const idleTint = await tint()
    assert.equal(idleTint, '31%')
    const coating = () => lens.evaluate(el => getComputedStyle(el, '::after').backgroundColor)
    await expect.poll(coating).toMatch(/[,/] 0\.31\)$/)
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
      await expect.poll(reflectedLight).toBeGreaterThan(profile.restReflection + .3)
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
      await expect.poll(reflectedLight).toBeCloseTo(.51, 2)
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
    await expect.poll(coating).toMatch(/[,/] 0\.31\)$/)
    assert.equal(await filter(),originalFilter,'Release should restore the same underlying lens filter')
    assert.equal(await lens.evaluate(el => getComputedStyle(el).outlineStyle), 'none')
    await input.press('ArrowRight')
    await expect.poll(() => lens.evaluate(el => getComputedStyle(el).outlineStyle)).toBe('solid')
    const travel = await checkSliderTravel(page, input, lens, plane)
    await page.emulateMedia({ reducedMotion: 'reduce' })
    const rail = await input.locator('..').locator('.dk-slider-rail').boundingBox()
    await page.mouse.click(rail.x + rail.width * .7, rail.y + rail.height / 2)
    await expect(input).toHaveValue('70')
    const instant = await geometry()
    assert(instant.endError < .6 && instant.widthError < .6)
    await page.mouse.down()
    await page.mouse.move(rail.x + rail.width * .3, rail.y + rail.height / 2)
    await expect.poll(async () => (await geometry()).endError).toBeLessThan(.6)
    await page.mouse.up()
    await page.emulateMedia({ contrast: 'more' })
    const highContrast = await lens.evaluate(el => {
      const rail = el.closest('.dk-slider-rail')
      const { width, height } = el.getBoundingClientRect()
      return { width, height, edge: getComputedStyle(el).borderWidth, track: getComputedStyle(rail).backgroundSize }
    })
    assert.deepEqual(highContrast, { width: 42, height: 28, edge: '2px', track: '100% 2px' })
    assert((await geometry()).endError < .6)
    await page.emulateMedia({ contrast: 'no-preference', forcedColors: 'active' })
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
    return { readings, follow, opticalFrame, travel, highContrast, colors, touchTrack: await checkTouchTrack(browser, baseUrl) }
  } finally {
    await page.close()
  }
}
