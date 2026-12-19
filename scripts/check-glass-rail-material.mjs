import assert from 'node:assert/strict'
import { expect } from '@playwright/test'
import { pauseBeforeInput } from './browser-animation-sampling.mjs'
const geometry = rail => rail.evaluate(r => {
  const thumb = r.firstElementChild
  const style = getComputedStyle(thumb, '::before'), layer=getComputedStyle(r)
  const paint = document.createElement('canvas').getContext('2d')
  paint.fillStyle = style.backgroundColor
  paint.fillRect(0, 0, 1, 1)
  return {filter:style.backdropFilter,gradient:style.backgroundImage,fill:style.backgroundColor,
    width:parseFloat(style.width),track:layer.backgroundColor,opacity:Number(layer.opacity),
    alpha:paint.getImageData(0, 0, 1, 1).data[3],level:r.getAttribute('data-orientation')}
})

export async function checkGlassRailMaterial(browser, base) {
  const rows = []
  for (const mode of ['light','dark']) for (const scene of ['ribbon','blue','neutral']) {
    for (const width of [320,1226]) {
      const p=await browser.newPage({viewport:{width,height:width===320?700:1200},reducedMotion:'reduce'})
      try{
        await p.clock.install()
        await p.goto(base+'?mode='+mode+'&scene='+scene+'#glass')
        await p.mouse.move(150, 145)
        const root=p.getByRole('scrollbar',{name:'页面滚动'})
        await expect(root).toBeVisible()
        await expect(root).toHaveAttribute('data-eu-glass-rail','')
        const documentThumb=await geometry(root)
        assert.equal(documentThumb.track,'rgba(0, 0, 0, 0)')
        assert.equal(documentThumb.opacity,1)
        assert.equal(documentThumb.width,6)
        assert.equal(documentThumb.filter,'none')
        assert.equal(documentThumb.gradient,'none')
        assert(documentThumb.alpha>0 && documentThumb.alpha<255,'page handle uses one translucent color')
        const trigger=p.getByRole('button',{name:'全局搜索',exact:true})
        await trigger.click()
        const d=p.getByRole('dialog',{name:'全局搜索'})
        const view=d.locator('.eu-spot-scroll > .eu-scroll-viewport')
        const rail=d.locator('.eu-spot-scroll > .eu-scrollbar[data-orientation="vertical"]')
        const b=await view.boundingBox()
        assert(b)
        await p.mouse.move(b.x+b.width*.24,b.y+Math.min(48,b.height/2))
        // Keep both native wheel events in one gesture even when the runner
        // spends a long time reading the first position and style.
        await pauseBeforeInput(p)
        await p.mouse.wheel(0,120)
        await expect.poll(()=>view.evaluate(el=>el.scrollTop)).toBe(120)
        assert.equal((await geometry(rail)).opacity,0)
        await p.clock.runFor(499)
        await p.mouse.wheel(0,8)
        await expect.poll(()=>view.evaluate(el=>el.scrollTop)).toBe(128)
        await expect(rail).toHaveAttribute('data-scroll-travel','')
        await expect(rail).toHaveCSS('opacity','1')
        const current=await geometry(rail)
        assert.equal(current.track,'rgba(0, 0, 0, 0)')
        assert.equal(current.width,6)
        const supports=await p.evaluate(()=>CSS.supports('backdrop-filter','blur(1px)'))
        if(supports){
          assert(current.gradient.includes('linear-gradient'))
          assert.equal(current.filter,'blur(1px)')
        }
        await p.clock.runFor(500)
        await expect(rail).not.toHaveAttribute('data-scroll-travel','')
        await expect(rail).toHaveCSS('opacity','0')
        await p.clock.resume()
        if (scene==='ribbon'&&width===1226){
          await p.emulateMedia({forcedColors:'active'})
          await expect.poll(async ()=> (await geometry(rail)).filter).toBe('none')
          assert.equal((await geometry(rail)).gradient,'none')
        }
        rows.push({mode,scene,width,documentThumb,secondaryThumb:current})
      }finally{await p.close()}
    }
  }
  for(const mode of ['light','dark']){
    assert.equal(new Set(rows.filter(r=>r.mode===mode&&r.width===1226).map(r=>r.secondaryThumb.fill)).size,3)
  }
  return rows
}
