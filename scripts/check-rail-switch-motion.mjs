import assert from 'node:assert/strict'
import { expect } from '@playwright/test'

function prime(thumb) {
  return thumb.evaluate(node => {
    node.railFade = undefined
    node.addEventListener('transitionrun', function seek(event) {
      if (event.pseudoElement !== '::after' || event.propertyName !== 'opacity') return
      node.removeEventListener('transitionrun', seek)
      const animation = node.getAnimations({ subtree:true }).find(a => a.transitionProperty === 'opacity')
      if (!animation) return
      animation.pause()
      animation.currentTime = animation.effect.getTiming().duration / 2
      node.railFade = animation
    })
  })
}
async function readFade(thumb) {
  await expect.poll(() => thumb.evaluate(node => Boolean(node.railFade))).toBe(true)
  return thumb.evaluate(node => {
    const opacity = Number(getComputedStyle(node, '::after').opacity)
    const handle = getComputedStyle(node)
    return { opacity, from:Number(node.railFade.effect.getKeyframes()[0].opacity),
      properties:handle.transitionProperty, offset:handle.transform }
  })
}
const finishFade = thumb => thumb.evaluate(node => node.railFade.finish())

export async function checkRailBrightness(browser, base) {
  const rows = []
  for (const skin of ['default','glass']) {
    const p = await browser.newPage({ viewport:{width:1019,height:1200} })
    try {
      await p.goto(base + '?mode=light#' + skin)
      const track = p.getByRole('scrollbar', {name:'页面滚动'})
      const thumb = track.locator('.eu-scroll-thumb')
      await expect(track).toBeVisible()
      const to = value => p.evaluate(scroll => scrollTo({top:scroll,behavior:'instant'}),value)
      const alpha = () => thumb.evaluate(e => Number(getComputedStyle(e,'::after').opacity))
      const position = async () => track.evaluate(e => {
        const r=e.getBoundingClientRect(), b=e.firstElementChild.getBoundingClientRect(), doc=document.documentElement
        return Math.abs((r.height-b.height)*scrollY/(doc.scrollHeight-doc.clientHeight)-(b.top-r.top))
      })
      assert.equal(await alpha(),0)
      await prime(thumb);await to(400)
      const enter=await readFade(thumb)
      assert(enter.opacity>0&&enter.opacity<1)
      assert.equal(enter.from,0)
      assert(await position()<1)
      await finishFade(thumb)
      await prime(thumb)
      const exit=await readFade(thumb)
      assert(exit.opacity>0&&exit.opacity<1)
      assert.equal(exit.from,1)
      await prime(thumb);await to(520)
      const again=await readFade(thumb)
      assert(Math.abs(again.from-exit.opacity)<.03,'Scroll reentry starts from painted opacity')
      assert(await position()<1)
      assert.equal(again.properties,'all','No inline transform transition should delay actual scroll geometry')
      await finishFade(thumb)
      await p.emulateMedia({reducedMotion:'reduce'})
      assert.equal(await thumb.evaluate(e=>getComputedStyle(e,'::after').transitionDuration),'0s')
      if (skin === 'glass') {
        const readOptics = () => thumb.evaluate(e => getComputedStyle(e, '::before').backdropFilter)
        assert.notEqual(await readOptics(), 'none')
        const cdp = await p.context().newCDPSession(p)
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
