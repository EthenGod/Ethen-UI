import assert from 'node:assert/strict'
import { chromium } from '@playwright/test'

// Compare two production previews: node scripts/check-glass-optics-performance.mjs BASELINE CANDIDATE [REPEATS]
const [baseline, candidate, repeatArg = '3'] = process.argv.slice(2)
const repeats = Number(repeatArg)
assert(baseline && candidate && Number.isInteger(repeats) && repeats > 0, 'Supply both preview URLs and a positive repeat count.')
const launch = process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH
const browser = await chromium.launch(launch ? { executablePath: launch } : {})
const median = rows => [...rows].sort((a,b)=>a-b)[Math.floor(rows.length/2)]
const sum = rows => rows.reduce((n, r) => n + r.ms, 0)
const key = (color, dpr) => color + '/' + dpr
function url(root,color,style) {
  const next = new URL(root)
  next.hash=style
  next.searchParams.set('mode',color)
  return next.href
}
async function init(page) {
  await page.addInitScript(() => {
    const state = window.__opticsProbe = { stage:'load', render: [], encode: [], hashes: [], capture: false }
    const times=new WeakMap()
    const create=CanvasRenderingContext2D.prototype.createImageData
    CanvasRenderingContext2D.prototype.createImageData=function(...args){
      times.set(this,performance.now())
      return create.apply(this,args)
    }
    const put=CanvasRenderingContext2D.prototype.putImageData
    CanvasRenderingContext2D.prototype.putImageData=function(image,...args){
      const result=put.call(this,image,...args)
      const start=times.get(this)
      if(start!==undefined){
        times.delete(this)
        const {width,height}=image, stage=state.stage
        state.render.push({stage,width,height,ms:performance.now()-start})
        if(state.capture) state.hashes.push(crypto.subtle.digest('SHA-256',image.data).then(bytes=>({
          stage,width,height,hash:Array.from(new Uint8Array(bytes),b=>b.toString(16).padStart(2,'0')).join('')
        })))
      }
      return result
    }
    const encode=HTMLCanvasElement.prototype.toDataURL
    HTMLCanvasElement.prototype.toDataURL=function(...args){
      const start=performance.now(),result=encode.apply(this,args)
      state.encode.push({stage:state.stage,ms:performance.now()-start})
      return result
    }
  })
}
async function setStage(p, stage, capture=false) {
  await p.evaluate(({stage,capture})=>Object.assign(window.__opticsProbe,{stage,capture}),{stage,capture})
}
async function take(p, stage) {
  return p.evaluate(async s=>{
    const state=window.__opticsProbe
    return {render:state.render.filter(row=>row.stage===s),encode:state.encode.filter(row=>row.stage===s),hashes:(await Promise.all(state.hashes)).filter(row=>row.stage===s)}
  },stage)
}
async function openDialog(p) {
  const trigger=p.getByRole('button',{name:'新建项目',exact:true})
  await trigger.scrollIntoViewIfNeeded()
  const start=Date.now()
  await trigger.press('Enter')
  const dialog=p.getByRole('dialog',{name:'新建项目',exact:true})
  await dialog.waitFor({state:'visible'})
  const visibleMs=Date.now()-start
  const uri=await dialog.evaluate(async el=>{
    const panel=el.closest('.dk-dialog')
    const end=performance.now()+3500
    while(performance.now()<end) {
      const id=panel?.style.getPropertyValue('--dk-glass-optics').match(/#([^)]*)/)?.[1]
      const uri=id&&document.getElementById(id)?.querySelector('feImage')?.getAttribute('href')
      if(uri)return uri
      await new Promise(requestAnimationFrame)
    }
    return null
  })
  assert(uri,'Actual glass dialog must have an optical map')
  await p.waitForTimeout(330)
  await p.keyboard.press('Escape')
  await p.locator('.dk-dialog').waitFor({state:'detached'})
  await p.waitForTimeout(160)
  return {uri,visibleMs}
}
async function run(root,color,dpr,includeDialog) {
  const context=await browser.newContext({viewport:{width:1221,height:1000},deviceScaleFactor:dpr,colorScheme:color,reducedMotion:'no-preference'})
  try {
    const p=await context.newPage()
    await init(p)
    await p.goto(url(root,color,'glass'))
    await p.waitForFunction(()=>document.querySelectorAll('filter[data-profile] feImage[href]').length>5)
    await p.waitForTimeout(350)
    const startup=await take(p,'load')
    await setStage(p,'light',true)
    const start=Date.now()
    await p.mouse.move(850,245)
    await p.waitForFunction(dpr=>[...document.querySelectorAll('.dk-light-wash canvas')].some(c=>c.width===Math.round(640*dpr)),dpr)
    const lightDelay=Date.now()-start
    await p.waitForTimeout(170)
    const light=await take(p,'light')
    const expected=[640,400].map(n=>Math.round(n*dpr))
    const textures=expected.map(w=>light.hashes.find(x=>x.width===w&&x.height===w)?.hash)
    assert(textures.every(Boolean),'Actual pointer textures must be drawn')
    // Offscreen gallery cards defer their optical surfaces until visible.
    await setStage(p,'controls')
    await p.locator('[data-component="glass-slider"]').scrollIntoViewIfNeeded()
    await p.waitForFunction(() => document.querySelector('.eu-slider-optical-plane')?.style.getPropertyValue('--dk-glass-optics'))
    const controls = await p.evaluate(async () => {
      const output = {}
      for (const [name,selector] of [
        ['slider','.eu-slider-optical-plane'],
        ['switch','.dk-switch .dk-thumb'],
        ['navigation','.eu-suite-glass .dk-glass-surface'],
      ]) {
        const surface = [...document.querySelectorAll(selector)].find(el=>el.style.getPropertyValue('--dk-glass-optics'))
        const id = surface?.style.getPropertyValue('--dk-glass-optics').match(/#([^)]*)/)?.[1]
        const maps = id && [...document.getElementById(id).querySelectorAll('feImage')]
        const data = maps && maps.map(el=>el.getAttribute('href')).join('\n')
        output[name] = data && Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(data))))
      }
      return output
    })
    assert(Object.values(controls).every(Boolean), 'Slider, switch and navigation must expose their real normal maps')
    const out={startup,light,textures,lightDelay,controls}
    if(includeDialog){
      await setStage(p,'cold')
      out.cold=await openDialog(p)
      out.coldWork=await take(p,'cold')
      out.warm=[]
      for(let i=0;i<3;i++){
        const stage='warm-'+i
        await setStage(p,stage)
        const state=await openDialog(p)
        assert.equal(state.uri,out.cold.uri,'Repeated dialog must use the same normal-map bytes')
        out.warm.push({...state,work:await take(p,stage)})
      }
    }
    return out
  } finally {await context.close()}
}
try {
  const lightResults={}
  for(const color of ['dark','light']) for(const dpr of [1,1.25,2]){
    const a=await run(baseline,color,dpr,false)
    const b=await run(candidate,color,dpr,false)
    assert.deepEqual(b.textures,a.textures,'Pointer pixels changed at '+key(color,dpr))
    assert.deepEqual(b.controls,a.controls,'Slider, switch or navigation maps changed at '+key(color,dpr))
    lightResults[key(color,dpr)]={before:sum(a.light.render),after:sum(b.light.render),beforeDelay:a.lightDelay,afterDelay:b.lightDelay,pixelEqual:true}
  }
  const pairs=[]
  for(let i=0;i<repeats;i++){
    const first=i%2===0?baseline:candidate,second=i%2===0?candidate:baseline
    const a=await run(first,'dark',1,true),b=await run(second,'dark',1,true)
    const [before,after]=i%2===0?[a,b]:[b,a]
    assert.equal(after.cold.uri,before.cold.uri,'Dialog normal-map pixels or encoding changed')
    assert(after.warm.every(w=>w.work.encode.length===0),'Reopening the dialog should not re-encode a normal map')
    pairs.push({before,after})
  }
  const summary=(side)=>{
    const rows=pairs.map(o=>o[side])
    const warm=rows.flatMap(row=>row.warm)
    return {startupMaps:median(rows.map(r=>r.startup.render.length)),
      startupRasterMs:median(rows.map(r=>sum(r.startup.render)+sum(r.startup.encode))),
      warmRasterMs:median(warm.map(r=>sum(r.work.render)+sum(r.work.encode))),
      warmVisibleMs:median(warm.map(r=>r.visibleMs)),
      warmEncodes:median(warm.map(r=>r.work.encode.length))}
  }
  console.log(JSON.stringify({lightResults,before:summary('before'),after:summary('after'),pairs:repeats},null,2))
} finally { await browser.close() }
