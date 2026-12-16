import { gallerySize } from './gallery-inventory.mjs'
import assert from 'node:assert/strict'
import { expect } from '@playwright/test'

export async function checkGuideTextBoundary(browser, base) {
  const rows = []
  for (const [library,width,mode] of [['default',1226,'light'],['glass',1226,'dark'],['default',320,'dark'],['glass',320,'light']]) {
    const p = await browser.newPage({viewport:{width,height:width===320?700:1200},reducedMotion:'no-preference'})
    try {
      await p.addInitScript(() => Object.defineProperty(navigator,'clipboard',{
        configurable:true,value:{writeText:async value => { window.copiedGuide = value }}
      }))
      await p.goto(base + '?mode=' + mode + '#' + library)
      const intro = p.locator('.eu-suite-intro')
      const link = intro.getByRole('link',{name:'交互样板',exact:true})
      const search = intro.getByRole('button',{name:'全局搜索',exact:true})
      for(const el of [link,search]) {
        await expect(el).toBeVisible()
        const b=await el.boundingBox()
        assert(b && b.width>=70 && b.height>=34)
      }
      const metrics = await intro.evaluate(node => {
        const [a,b] = node.querySelectorAll('.eu-suite-examples > a, .eu-suite-examples > button')
        const snap = el => { const css=getComputedStyle(el),box=el.getBoundingClientRect(),icon=el.querySelector('svg').getBoundingClientRect()
          return {size:css.fontSize,weight:css.fontWeight,y:box.y,height:box.height,iconWidth:icon.width,iconLeading:icon.left-box.left,padding:css.padding,justify:css.justifyContent,markup:el.className,style:el.getAttribute("style"),iconMargin:getComputedStyle(el.querySelector("svg")).margin} }
        return [snap(a),snap(b)]
      })
      assert.deepEqual(metrics.map(m=>[m.size,m.weight,m.iconWidth]),[metrics[0],metrics[0]].map(m=>[m.size,m.weight,m.iconWidth]))
      assert(Math.abs(metrics[0].y-metrics[1].y)<1 && Math.abs(metrics[0].iconLeading-metrics[1].iconLeading)<1, JSON.stringify({library,width,metrics}))
      const toolbar = p.locator('.eu-suite-toolbar')
      await expect(toolbar.getByRole('status')).toHaveText(gallerySize(library) + ' 个组件')
      assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth-innerWidth),0)
      await p.getByRole('button',{name:'接入项目',exact:true}).click()
      const d = p.getByRole('dialog')
      const surface = library === 'glass' ? p.locator('.dk-dialog').filter({ has: d }) : d
      const pre = d.getByRole('region',{name:'接入项目最小用法'})
      await expect(pre).toBeVisible()
      await pre.scrollIntoViewIfNeeded()
      const box=await pre.boundingBox()
      assert(box)
      const x=box.x+27,y=box.y+25
      await p.mouse.move(x,y);await p.mouse.down();await p.mouse.move(x+66,y+19,{steps:8})
      await expect.poll(() => p.evaluate(()=>getSelection().toString().length)).toBeGreaterThan(3)
      if(library==='glass'){
        await expect(surface).not.toHaveAttribute('data-dk-glass-contact','')
        await expect(surface).not.toHaveAttribute('data-dk-glass-dragging','')
        await expect(p.locator('.dk-light-clip[data-on]')).toHaveCount(0)
      }
      await p.mouse.up()
      if(width===320) {
        await p.mouse.wheel(170,0)
        await expect.poll(() => pre.evaluate(el=>el.scrollLeft)).toBeGreaterThan(0)
      }
      await d.getByRole('button',{name:'复制代码',exact:true}).click()
      await expect.poll(()=>p.evaluate(()=>window.copiedGuide)).toContain(library==='glass'?'GlassTheme':'Theme')
      if(library==='glass'&&width===1226){
        const title=d.getByRole('heading',{name:'液态玻璃组件库',exact:true})
        const b=await title.boundingBox()
        assert(b)
        await p.mouse.move(b.x+b.width/2,b.y+b.height/2);await p.mouse.down()
        await p.mouse.move(b.x+b.width/2+23,b.y+b.height/2,{steps:6})
        await expect(surface).toHaveAttribute('data-dk-glass-dragging','')
        await p.mouse.up()
        await expect(surface).not.toHaveAttribute('data-dk-glass-contact','')
      }
      await p.keyboard.press('Escape')
      await expect(d).not.toBeVisible()
      rows.push({library,mode,width,metrics,selectable:true,copy:true})
    }finally{await p.close()}
  }
  return rows
}
