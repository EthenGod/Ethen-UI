import assert from 'node:assert/strict'
import { expect } from '@playwright/test'
import { pauseBeforeInput } from './browser-animation-sampling.mjs'

function captureRailReversal(thumb) {
  return thumb.evaluate(async node => {
    const rail = node.parentElement
    const seen = new WeakSet()

    async function sample(destination) {
      // The outgoing transition can remain enumerable during reversal. Only
      // inspect a new transition headed toward the expected opacity.
      const deadline = performance.now()+7000
      let animation
      while (performance.now()<deadline) {
        await new Promise(requestAnimationFrame)
        getComputedStyle(node, '::after').opacity
        animation = node.getAnimations({ subtree:true }).find(a =>
          a.transitionProperty === 'opacity' && !seen.has(a) &&
          Number(a.effect.getKeyframes().at(-1)?.opacity) === destination)
        if (animation) break
      }
      if (!animation) throw Error('Scrollbar has no transition toward opacity '+destination)
      seen.add(animation)
      animation.pause()
      await animation.ready
      const timing = animation.effect.getTiming()
      animation.currentTime = timing.duration/2
      const painted = getComputedStyle(node, '::after')
      const box = node.getBoundingClientRect(), track = rail.getBoundingClientRect()
      const range = document.documentElement.scrollHeight-document.documentElement.clientHeight
      return {
        animation,
        frame:{
          opacity:Number(painted.opacity),from:Number(animation.effect.getKeyframes()[0].opacity),
          properties:getComputedStyle(node).transitionProperty,duration:timing.duration,
          positionError:Math.abs((track.height-box.height)*scrollY/range-(box.top-track.top)),
        },
      }
    }
    scrollTo({top:400,behavior:'instant'})
    const enter = await sample(1)
    enter.animation.finish()
    const exit = await sample(0)
    scrollTo({top:520,behavior:'instant'})
    const again = await sample(1)
    again.animation.finish()
    return [enter.frame,exit.frame,again.frame]
  })
}

export async function checkRailBrightness(browser, base) {
  const rows = []
  for (const skin of ['default','glass']) {
    const p = await browser.newPage({ viewport:{width:1019,height:1200} })
    try {
      await p.goto(base + '?mode=light#' + skin)
      await p.mouse.move(150, 145)
      const track = p.getByRole('scrollbar', {name:'页面滚动'})
      const thumb = track.locator('.eu-scroll-thumb')
      await expect(track).toBeVisible()
      assert.equal(await thumb.evaluate(e => Number(getComputedStyle(e,'::after').opacity)),0)
      const cdp = await p.context().newCDPSession(p)
      // Freeze the CSS timeline without changing scroll dispatch or the
      // actual idle timer. Seek the real transitions through Web Animations.
      await cdp.send('Animation.enable')
      await cdp.send('Animation.setPlaybackRate', {playbackRate:0})
      const [enter,exit,again] = await captureRailReversal(thumb)
      assert(enter.opacity>0&&enter.opacity<1)
      assert.equal(enter.from,0)
      assert.equal(enter.duration,140)
      assert(enter.positionError<10.5)
      assert(exit.opacity>0&&exit.opacity<1)
      assert.equal(exit.from,1)
      assert.equal(exit.duration,200)
      assert(Math.abs(again.from-exit.opacity)<.03,
        'Scroll reentry starts from painted opacity: '+JSON.stringify({skin,exit,again}))
      assert(again.positionError<10.5)
      assert.equal(again.properties,'--eu-thumb-length','Size may animate independently of live thumb position')
      await cdp.send('Animation.setPlaybackRate', {playbackRate:1})
      await track.evaluate(() => {
        const root = document.documentElement
        const bodyHeight = document.body.offsetHeight
        const spacer = document.createElement('div')
        spacer.dataset.railOverflowFixture = ''
        spacer.style.cssText = 'position:absolute;width:1px;height:2px;top:' + (root.scrollHeight+500) + 'px'
        document.body.append(spacer)
        if (document.body.offsetHeight !== bodyHeight) throw Error('Fixture changed body size')
        scrollTo({top:700,behavior:'instant'})
      })
      await expect.poll(() => track.evaluate(rail => {
        const root = document.documentElement, r = rail.getBoundingClientRect()
        const t = rail.firstElementChild.getBoundingClientRect()
        return Math.abs((r.height-t.height)*scrollY/(root.scrollHeight-root.clientHeight)-(t.top-r.top))
      })).toBeLessThan(1)
      await p.locator('[data-rail-overflow-fixture]').evaluate(e=>e.remove())
      await p.emulateMedia({reducedMotion:'reduce'})
      assert.equal(await thumb.evaluate(e=>getComputedStyle(e,'::after').transitionDuration),'0s')
      if (skin === 'glass') {
        const readPaint = () => thumb.evaluate(e => {
          const fill = getComputedStyle(e, '::before')
          const context = document.createElement('canvas').getContext('2d')
          context.fillStyle = fill.backgroundColor
          context.fillRect(0, 0, 1, 1)
          return { alpha: context.getImageData(0, 0, 1, 1).data[3],
            filter: fill.backdropFilter, gradient: fill.backgroundImage }
        })
        const translucent = await readPaint()
        assert(translucent.alpha > 0 && translucent.alpha < 255)
        assert.equal(translucent.filter, 'none')
        assert.equal(translucent.gradient, 'none')
        await cdp.send('Emulation.setEmulatedMedia', {
          features: [{ name:'prefers-reduced-transparency', value:'reduce' }],
        })
        assert.equal((await readPaint()).alpha, 255)
      }
      rows.push({skin,enter,exit,again})
    }finally{await p.close()}
  }
  return rows
}

export async function checkGlassSwitchLens(browser, base) {
  const out=[]
  for(const reduce of [false,true]) {
    const p=await browser.newPage({ viewport:{width:1019,height:1200},reducedMotion:reduce?'reduce':'no-preference' })
    try{
      await p.clock.install()
      await p.goto(base+'?mode=light&scene=blue#glass')
      const card=p.locator('[data-component=glass-switch]')
      const control=card.getByRole('switch',{name:'自动同步',exact:true})
      const label=control.locator('xpath=ancestor::label')
      const track=label.locator('.dk-switch')
      const lens=track.locator('.dk-thumb')
      const pigment=track.locator('.eu-switch-track-pigment')
      await label.hover()
      assert.deepEqual(await pigment.evaluate(node => {
        const paint = getComputedStyle(node), frost = getComputedStyle(node.parentElement, '::after')
        return {
          mask: paint.maskComposite.split(',')[0],
          inFront: Number(paint.zIndex) > Number(getComputedStyle(node.previousElementSibling).zIndex),
          interactive: paint.pointerEvents !== 'none',
          frostColor: frost.backgroundColor,
          pigmentFilter: paint.backdropFilter,
        }
      }), {
        mask: 'exclude', inFront: true, interactive: false, frostColor: 'rgba(0, 0, 0, 0)', pigmentFilter: 'none',
      })
      await expect(pigment).toHaveAttribute('aria-hidden', 'true')
      // Hover reveals the page scrollbar.
      // Wait for that unrelated transition before reading fixed track bounds.
      await expect.poll(() => p.locator('.eu-document-scrollbar').evaluate(el =>
        Number(getComputedStyle(el).getPropertyValue('--eu-doc-reveal')))).toBe(1)
      const handle=await lens.elementHandle()
      const bounds=await track.boundingBox()
      const box=await lens.boundingBox()
      assert(bounds&&box)
      if (!reduce) {
        const wash = label.locator('xpath=ancestor::*[@data-dk-theme][1]')
          .locator(':scope > .dk-light-overlay > .dk-light-wash')
        await p.mouse.move(bounds.x - 24, bounds.y + bounds.height / 2)
        await expect(wash).toHaveCSS('mask-image', /data:image\/svg\+xml/)
        await p.mouse.move(bounds.x + bounds.width / 2, bounds.y + bounds.height / 2)
      }
      const paint=()=>lens.evaluate(node=>{
        const css=getComputedStyle(node), box=node.getBoundingClientRect()
        return { fill:css.backgroundColor, width:box.width, height:box.height,
          opticalDelay:css.transitionDelay, filter:css.backdropFilter, offset:parseFloat(css.translate),
          baseOffset: parseFloat(getComputedStyle(node.parentElement).getPropertyValue('--eu-switch-offset')),
          strain: Number(css.getPropertyValue('--eu-switch-pose')),
          pull:Number(css.getPropertyValue('--eu-switch-pull-force')) }
      })
      const washError=()=>lens.evaluate(el=>{
        const wash=el.closest('[data-dk-theme]').querySelector(':scope > .dk-light-overlay > .dk-light-wash')
        const wr=wash.getBoundingClientRect(), lens=el.getBoundingClientRect()
        const list=value=>value.split(',').slice(1).map(pair=>pair.trim().split(/\s+/).map(parseFloat))
        const positions=list(wash.style.maskPosition)
        const sizes=list(wash.style.maskSize)
        return Math.min(...positions.map(([x,y],i)=>Math.max(
          Math.abs(wr.left+x-lens.left), Math.abs(wr.top+y-lens.top),
          Math.abs(sizes[i][0]-lens.width), Math.abs(sizes[i][1]-lens.height))))
      })
      if (!reduce) {
        await expect.poll(washError).toBeLessThan(.25)
        // A stationary pointer still needs a new opening if the switch mirrors.
        for (const dir of ['rtl', 'ltr']) {
          await label.evaluate((el, dir) => { el.dir = dir }, dir)
          await expect.poll(async () => (await paint()).offset).toBeCloseTo(dir === 'rtl' ? 16 : 0, 1)
          await expect.poll(washError).toBeLessThan(.25)
        }
        await label.evaluate(el => el.removeAttribute('dir'))
      }
      const before=await paint()
      assert(before.width>before.height,'The resting thumb should already be a short capsule')
      assert(bounds.width>36)
      assert.match(before.filter,/blur\(2\.2px\)/)
      await p.mouse.down()
      await expect(label).toHaveAttribute('data-pressed','true')
      if (!reduce) {
        await expect.poll(async()=> (await paint()).width).toBeGreaterThan(before.width+1)
        await expect.poll(async()=> (await paint()).filter).toMatch(/blur\(0\.42px\)/)
      }
      const held=await paint()
      if(reduce) {
        assert.equal(held.width,before.width)
        assert.equal(held.fill,before.fill)
      } else {
        await expect.poll(washError).toBeLessThan(.25)
        assert.notEqual(held.fill,before.fill)
        assert(held.width > before.width * 1.3, 'the visible enlargement begins while held still')
        assert(Math.abs(held.width/held.height-before.width/before.height)<.01,
          'Press feedback must not stretch the resting capsule')
      }
      await expect(p.locator('[data-dk-glass-contact]')).toHaveCount(0)
      assert.deepEqual(await track.boundingBox(),bounds)
      await expect.poll(() => pigment.evaluate(node => {
        const width = parseFloat(getComputedStyle(node).maskSize.split(',').at(-1))
        return width - node.previousElementSibling.getBoundingClientRect().width
      })).toBeCloseTo(.5, 1)
      await p.mouse.up()
      await expect(control).toBeChecked()
      await expect(label).not.toHaveAttribute('data-pressed','true')
      assert.equal(await lens.evaluate((node,prior)=>node===prior,handle),true)
      await control.press('Space')
      await expect(control).not.toBeChecked()
      await label.hover()
      await p.mouse.down()
      await p.mouse.move(bounds.x-36,bounds.y-25)
      await p.mouse.up()
      await expect(control).not.toBeChecked()
      await expect(label).not.toHaveAttribute('data-pressed','true')
      await track.evaluate(element => {
        element.dataset.changes = '0'
        const selection = new MutationObserver(records => {
          element.dataset.changes = String(Number(element.dataset.changes)+records.filter(r=>r.attributeName==='data-checked').length)
          if (element.hasAttribute('data-eu-switch-moving')) {
            const lens = element.querySelector('.dk-thumb')
            element.dataset.movingTint = getComputedStyle(lens).getPropertyValue('--eu-switch-thumb-tint').trim()
          }
        })
        selection.observe(element, {attributes:true,attributeFilter:['data-checked','data-eu-switch-moving']})
      })
      for (const interruption of ['viewport','blur']) {
        await label.hover()
        const hit = await track.boundingBox()
        const x = hit.x+hit.width/2, y = hit.y+hit.height/2
        await p.mouse.move(x,y)
        await p.mouse.down()
        await expect(label).toHaveAttribute('data-pressed','true')
        if (interruption === 'viewport') await p.mouse.move(-10,y)
        else await p.evaluate(() => window.dispatchEvent(new Event('blur')))
        await expect(label).not.toHaveAttribute('data-pressed','true')
        await p.mouse.move(x,y)
        await p.mouse.up()
        await expect(control).not.toBeChecked()
        await expect(track).toHaveAttribute('data-changes','0')
      }
      const hit = await track.boundingBox()
      if (!reduce) await track.evaluate(el => {
        el.earlyLens = null
        const watch = new MutationObserver(() => {
          if (!el.hasAttribute('data-eu-switch-moving')) return
          watch.disconnect()
          const animations = el.querySelector('.dk-thumb').getAnimations()
          const filter = animations.find(a => a.transitionProperty === '--eu-switch-thumb-blur')
          const size = el.getAnimations().find(a => a.transitionProperty === '--eu-switch-lift')
          el.earlyLens = {
            filterTiming: filter?.effect.getTiming(),
            targetFilter: filter?.effect.getKeyframes().at(-1)['--eu-switch-thumb-blur'],
            targetScale: size?.effect.getKeyframes().at(-1)['--eu-switch-lift'],
          }
        })
        watch.observe(el, { attributes:true, attributeFilter:['data-eu-switch-moving'] })
      })
      await p.mouse.click(hit.x+hit.width/2,hit.y+hit.height/2)
      await expect(control).toBeChecked()
      if (!reduce) {
        const read = () => track.evaluate(el => el.earlyLens)
        await expect.poll(read).not.toBeNull()
        const optical = await read()
        assert.equal(optical.filterTiming?.delay,0,'A short click must start clearing without a dwell')
        assert(Number(optical.filterTiming?.duration)<=110,'The optics should settle during the slide')
        assert.equal(parseFloat(optical.targetFilter), .42)
        assert(Number(optical.targetScale) >= 1.3, 'the travelling lens keeps the enlarged resting aspect ratio')
      }
      await control.press('Space')
      await expect(control).not.toBeChecked()
      await expect(track).toHaveAttribute('data-changes','2')
      // Moving focus from the checkbox to its hit surface during the next
      // mouse press must not be treated as the window losing focus.
      for (let click = 0; click < 2; click++) {
        await p.mouse.click(hit.x+hit.width/2,hit.y+hit.height/2)
        await expect(track).toHaveAttribute('data-changes',String(3+click))
      }
      await expect(control).not.toBeChecked()
      await expect(track).toHaveAttribute('data-moving-tint',reduce?'':'8%')
      const lensPhases = []
      const drag = async (dx, { reverse = false, cancel = false } = {}) => {
        const box = await track.boundingBox()
        const x = box.x+box.width/2, y = box.y+box.height/2
        await p.mouse.move(x,y)
        await p.mouse.down()
        let heldStill
        if (reverse && !reduce) {
          await expect.poll(async () => (await paint()).width).toBeGreaterThan(before.width * 1.3)
          await expect.poll(async () => (await paint()).filter).toMatch(/blur\(0\.42px\)/)
          heldStill = await paint()
        }
        await p.mouse.move(x+dx,y,{steps:3})
        await expect(track).toHaveAttribute('data-eu-switch-dragging','')
        const limit = await track.evaluate(el => el.clientWidth - 4 - el.firstElementChild.clientWidth)
        const displacement = async () => {
          const offset = (await paint()).baseOffset
          return Math.max(0, -offset, offset - limit)
        }
        if (!reduce) await expect.poll(displacement).toBeGreaterThan(.5)
        const overpull = await displacement()
        if (reduce) assert(overpull < .01 && (await paint()).pull === 0)
        else assert(overpull <= 2.4, 'Endpoint pressure is visible and bounded')
        if (heldStill) {
          const moving = await paint()
          await p.waitForTimeout(150)
          const paused = await paint()
          assert(moving.pull > 0 && moving.width > heldStill.width && moving.width < heldStill.width * 1.18)
          assert(paused.pull > 0 && paused.width > heldStill.width + .05 && paused.width <= heldStill.width * 1.046 + .2)
          assert(Math.abs(paused.width/paused.height-before.width/before.height)<.025)
          assert.equal(moving.filter,heldStill.filter)
          assert.equal(paused.filter,heldStill.filter)
          await expect.poll(washError).toBeLessThan(.25)
          lensPhases.push({heldStill,moving,paused,overpull})
        }
        if (reverse) {
          await p.mouse.move(x,y)
          if (!reduce) await expect.poll(async () => (await paint()).pull).toBeLessThan(.035)
        }
        if (cancel) await p.evaluate(() => window.dispatchEvent(new Event('blur')))
        await p.mouse.up()
        await expect(track).not.toHaveAttribute('data-eu-switch-dragging','')
        assert.deepEqual(await track.evaluate(el =>
          ['--eu-switch-drag-overpull', '--eu-switch-pull-force', '--eu-switch-strain'].map(key => el.style.getPropertyValue(key))), ['', '', ''])
      }
      await drag(23,{ reverse:true })
      await drag(23,{ cancel:true })
      await expect(control).not.toBeChecked()
      await expect(track).toHaveAttribute('data-changes','4')
      await drag(23)
      await expect(control).toBeChecked()
      await expect(track).toHaveAttribute('data-changes','5')
      await drag(-23)
      await expect(control).not.toBeChecked()
      await expect(track).toHaveAttribute('data-changes','6')
      let caught
      if (!reduce) {
        await expect.poll(async () => (await paint()).offset).toBeCloseTo(0, 1)
        await pauseBeforeInput(p)
        const clock = await p.context().newCDPSession(p)
        await clock.send('Animation.enable')
        await clock.send('Animation.setPlaybackRate', { playbackRate: .04 })
        try {
          await control.press('Space')
          await expect(control).toBeChecked()
          const position = await lens.evaluate(el => {
            const travel = el.parentElement.getAnimations().find(a => a.transitionProperty === '--eu-switch-offset')
            if (!travel) throw Error('No switch travel to interrupt')
            travel.pause()
            travel.currentTime = Number(travel.effect.getTiming().duration) * .31
            const position = parseFloat(getComputedStyle(el).translate)
            const ink = el.nextElementSibling
            const current = getComputedStyle(ink)
            const width = parseFloat(current.maskSize.split(',').at(-1))
            const [, sign, value] = current.maskPosition.match(/calc\(50% ([+-]) ([\d.]+)px\)/) ?? []
            const center = value ? Number(value) * (sign === '-' ? -1 : 1) : 0
            const painted = el.getBoundingClientRect()
            const frame = ink.getBoundingClientRect()
            return { position, gap: width - painted.width,
              centerError: frame.left + frame.width / 2 + center - painted.left - painted.width / 2 }
          })
          assert(position.position > 1 && position.position < 13)
          assert(Math.abs(position.gap - .5) < .1 && Math.abs(position.centerError) < .1,
            'The track pigment opening follows the same painted lens during the transition')
          await track.evaluate(el => {
            const changes = new MutationObserver(() => {
              if (!el.hasAttribute('data-eu-switch-dragging')) return
              el.dataset.firstCatch = el.style.getPropertyValue('--eu-switch-drag-x')
              changes.disconnect()
            })
            changes.observe(el, { attributes: true, attributeFilter: ['style'] })
          })
          const cx = hit.x + hit.width / 2, cy = hit.y + hit.height / 2
          await p.mouse.move(cx, cy)
          await p.mouse.down()
          await p.mouse.move(cx + 8, cy)
          await expect(track).toHaveAttribute('data-eu-switch-dragging', '')
          const painted = await track.evaluate(el => parseFloat(el.dataset.firstCatch))
          assert(Math.abs(painted - position.position) < .7, 'A new drag starts at the painted capsule')
          await p.clock.runFor(120)
          const heldOffset = (await paint()).offset
          assert(heldOffset > 16 && heldOffset < 18.4)
          await p.mouse.move(cx, cy)
          await p.mouse.up()
          await expect(control).toBeChecked()
          await expect(track).toHaveAttribute('data-changes', '7')
          caught = { position, painted, heldOffset }
        } finally {
          await clock.send('Animation.setPlaybackRate', { playbackRate: 1 })
          await clock.detach()
          await p.clock.resume()
        }
      }
      const tintDuringDrag = []
      const dragStart = await track.boundingBox()
      const centerX = dragStart.x + dragStart.width / 2
      const centerY = dragStart.y + dragStart.height / 2
      const paintInk = () => pigment.evaluate(el => {
        const style = getComputedStyle(el)
        const canvas = document.createElement('canvas')
        canvas.width = canvas.height = 1
        const ctx = canvas.getContext('2d')
        ctx.fillStyle = style.backgroundColor
        ctx.fillRect(0, 0, 1, 1)
        const maskWidth = Number.parseFloat(style.maskSize.split(',').at(-1))
        return { pixel: [...ctx.getImageData(0, 0, 1, 1).data],
          reveal: style.getPropertyValue('--eu-switch-reveal').trim(),
          hole: maskWidth - el.previousElementSibling.getBoundingClientRect().width }
      })
      // Exercise the same painted midpoint from either committed endpoint.
      for (const target of [.5, .875, 0, 1]) {
        const checked = await control.isChecked()
        const from = checked ? 1 : 0
        const offset = (target - from) * 16
        if (Math.abs(offset) < 6) continue
        await p.mouse.move(centerX, centerY)
        await p.mouse.down()
        await p.mouse.move(centerX + offset, centerY)
        await expect(track).toHaveAttribute('data-eu-switch-dragging', '')
        await expect.poll(async () => (await paint()).baseOffset).toBeCloseTo(target * 16, 0)
        const ink = await paintInk()
        assert.equal(await control.isChecked(), checked, 'Track hue must preview without committing selection')
        assert(ink.reveal)
        assert(Math.abs(ink.hole - .5) < .15, 'State pigment stays outside the lens at intermediate progress')
        if (reduce) assert.equal((await paint()).strain, 0)
        tintDuringDrag.push({ target, from, ...ink })
        await p.mouse.up()
        await expect(control).toHaveJSProperty('checked', target > .5)
      }
      // Return from the opposite committed side and compare the color at 50%.
      if (!await control.isChecked()) {
        await control.press('Space')
        await expect(control).toBeChecked()
      }
      await expect.poll(async () => (await paint()).baseOffset).toBeCloseTo(16, 0)
      await p.mouse.move(centerX, centerY)
      await p.mouse.down()
      await p.mouse.move(centerX - 8, centerY)
      await expect.poll(async () => (await paint()).baseOffset).toBeCloseTo(8, 0)
      const middle = await paintInk()
      const prior = tintDuringDrag.find(sample => sample.target === .5)
      assert(prior)
      assert.deepEqual(middle.pixel, prior.pixel, 'The painted midpoint should have the same color in both directions')
      assert(tintDuringDrag.some(sample => sample.target > .5 && sample.pixel[2] - sample.pixel[0] > middle.pixel[2] - middle.pixel[0]),
        'The rail should become bluer toward the selected endpoint before release')
      await p.mouse.up()
      const disabled=card.getByRole('switch',{name:'锁定设置'})
      await expect(disabled).toBeDisabled()
      const locked=await disabled.locator('xpath=ancestor::label').locator('.dk-thumb').boundingBox()
      assert(locked && locked.width>locked.height,'The disabled thumb should also be a resting capsule')
      await p.emulateMedia({forcedColors:'active'})
      await expect(lens).toHaveCSS('backdrop-filter','none')
      await expect(pigment).toHaveCSS('display','none')
      await handle?.dispose()
      out.push({reduce,before,held,lensPhases,caught,tintDuringDrag,trackFixed:true,keyboardAndCancel:true})
    }finally{await p.close()}
  }
  return out
}
