import assert from 'node:assert/strict'
import { expect } from '@playwright/test'

function captureRailReversal(thumb) {
  return thumb.evaluate(node => new Promise((resolve, reject) => {
    const samples = []
    const rail = node.parentElement
    const alpha = () => Number(getComputedStyle(node, '::after').opacity)
    const timer = setTimeout(() => {
      node.removeEventListener('transitionrun', sample)
      reject(Error('Scrollbar transition timed out after ' + samples.length + ' phases'))
    }, 7000)

    function sample(event) {
      if (event.pseudoElement !== '::after' || event.propertyName !== 'opacity') return
      const animation = node.getAnimations({ subtree:true }).find(a => a.transitionProperty === 'opacity')
      if (!animation) return
      animation.pause()
      const timing = animation.effect.getTiming()
      animation.currentTime = timing.duration / 2
      const box = node.getBoundingClientRect(), track = rail.getBoundingClientRect()
      const range = document.documentElement.scrollHeight - document.documentElement.clientHeight
      samples.push({
        opacity:alpha(), from:Number(animation.effect.getKeyframes()[0].opacity),
        properties:getComputedStyle(node).transitionProperty, duration:timing.duration,
        positionError:Math.abs((track.height-box.height)*scrollY/range-(box.top-track.top)),
      })
      if (samples.length === 1) {
        // Finish the entry in this frame so a slow test runner does not miss
        // the idle timer's exit while returning from a Playwright round trip.
        animation.finish()
      } else if (samples.length === 2) {
        scrollTo({top:520,behavior:'instant'})
      } else {
        animation.finish()
        clearTimeout(timer)
        node.removeEventListener('transitionrun', sample)
        resolve(samples)
      }
    }
    node.addEventListener('transitionrun', sample)
    scrollTo({top:400,behavior:'instant'})
  }))
}

export async function checkRailBrightness(browser, base) {
  const rows = []
  for (const skin of ['default','glass']) {
    const p = await browser.newPage({ viewport:{width:1019,height:1200} })
    try {
      await p.goto(base + '?mode=light#' + skin)
      const track = p.getByRole('scrollbar', {name:'页面滚动'})
      const thumb = track.locator('.eu-scroll-thumb')
      await expect(track).toBeVisible()
      assert.equal(await thumb.evaluate(e => Number(getComputedStyle(e,'::after').opacity)),0)
      const cdp = await p.context().newCDPSession(p)
      // Keep animations available through slow software-rendered paints. The
      // original duration and halfway alpha are read off the CSS transition.
      await cdp.send('Animation.enable')
      await cdp.send('Animation.setPlaybackRate', {playbackRate:.25})
      const [enter,exit,again] = await captureRailReversal(thumb)
      assert(enter.opacity>0&&enter.opacity<1)
      assert.equal(enter.from,0)
      assert.equal(enter.duration,140)
      assert(enter.positionError<1)
      assert(exit.opacity>0&&exit.opacity<1)
      assert.equal(exit.from,1)
      assert.equal(exit.duration,200)
      assert(Math.abs(again.from-exit.opacity)<.03,'Scroll reentry starts from painted opacity')
      assert(again.positionError<1)
      assert.equal(again.properties,'all','No inline transform transition should delay actual scroll geometry')
      await cdp.send('Animation.setPlaybackRate', {playbackRate:1})
      await p.emulateMedia({reducedMotion:'reduce'})
      assert.equal(await thumb.evaluate(e=>getComputedStyle(e,'::after').transitionDuration),'0s')
      if (skin === 'glass') {
        const readOptics = () => thumb.evaluate(e => getComputedStyle(e, '::before').backdropFilter)
        assert.notEqual(await readOptics(), 'none')
        await cdp.send('Emulation.setEmulatedMedia', {
          features: [{ name:'prefers-reduced-transparency', value:'reduce' }],
        })
        assert.equal(await readOptics(), 'none')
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
      await p.goto(base+'?mode=light&scene=blue#glass')
      const card=p.locator('[data-component=glass-switch]')
      const control=card.getByRole('switch',{name:'自动同步',exact:true})
      const label=control.locator('xpath=ancestor::label')
      const track=label.locator('.dk-switch')
      const lens=track.locator('.dk-thumb')
      await label.hover()
      const handle=await lens.elementHandle()
      const bounds=await track.boundingBox()
      const box=await lens.boundingBox()
      assert(bounds&&box)
      const paint=()=>lens.evaluate(node=>({fill:getComputedStyle(node).backgroundColor,
        width:node.getBoundingClientRect().width,transform:getComputedStyle(node).transform}))
      const before=await paint()
      await p.mouse.down()
      await expect(label).toHaveAttribute('data-pressed','true')
      await expect.poll(async()=> (await paint()).fill).not.toBe(before.fill)
      if(!reduce)await expect.poll(async()=> (await paint()).width).toBeGreaterThan(before.width+1)
      const held=await paint()
      if(reduce)assert.equal(held.width,before.width)
      await expect(p.locator('[data-dk-glass-contact]')).toHaveCount(0)
      assert.deepEqual(await track.boundingBox(),bounds)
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
      await label.hover()
      await p.mouse.down()
      await expect(label).toHaveAttribute('data-pressed','true')
      await p.evaluate(() => window.dispatchEvent(new Event('blur')))
      await expect(label).not.toHaveAttribute('data-pressed','true')
      await p.mouse.up()
      await expect(control).not.toBeChecked()
      await expect(card.getByRole('switch',{name:'锁定设置'})).toBeDisabled()
      await p.emulateMedia({forcedColors:'active'})
      await expect(lens).toHaveCSS('backdrop-filter','none')
      await handle?.dispose()
      out.push({reduce,before,held,trackFixed:true,keyboardAndCancel:true})
    }finally{await p.close()}
  }
  return out
}
