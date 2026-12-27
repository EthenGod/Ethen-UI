import assert from 'node:assert/strict'
import { chromium } from '@playwright/test'
import { comparisonArgs } from './performance/benchmark-args.mjs'
import { median } from './performance/renderer-metrics.mjs'

// Compare two production previews: node scripts/check-glass-optics-performance.mjs BASELINE CANDIDATE [REPEATS] [--collections]
const { baseline, candidate, count: repeats, values: { collections } } = comparisonArgs({
  options: { collections: { type: 'boolean', default: false } },
})
const launch = process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH
const browser = await chromium.launch(launch ? { executablePath: launch } : {})
const sum = rows => rows.reduce((n, r) => n + r.ms, 0)
const raster = work => sum(work.render) + sum(work.encode)

// Keep the values behind each median without retaining the texture bytes.
function metrics({ startup, warm }) {
  return {
    startupMaps: startup.render.length,
    startupRasterMs: raster(startup),
    warmRasterMs: warm.map(row => raster(row.work)),
    warmVisibleMs: warm.map(row => row.visibleMs),
    warmEncodes: warm.map(row => row.work.encode.length),
  }
}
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
        state.render.push({stage,width,height,ms:performance.now()-start,pointer:!!this.canvas.closest('.dk-light-overlay')})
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
// Compare the actual encoded maps and optical parameters installed by the
// runtime. Different surfaces may share a map but keep independent filters.
async function normalMaps(page, selectors) {
  await page.waitForFunction(selectors => Object.values(selectors).every(selector =>
    [...document.querySelectorAll(selector)].some(el => el.style.getPropertyValue('--dk-glass-optics'))), selectors)
  return page.evaluate(async selectors => {
    const output = {}
    for (const [name, selector] of Object.entries(selectors)) {
      const surface = [...document.querySelectorAll(selector)].find(el => el.style.getPropertyValue('--dk-glass-optics'))
      const id = surface.style.getPropertyValue('--dk-glass-optics').match(/#([^)]*)/)?.[1]
      const filter = document.getElementById(id)
      const images = [...filter.querySelectorAll('feImage')].map(el => el.getAttribute('href'))
      if (!images.length || images.some(image => !image)) throw Error('Missing map for ' + name)
      const bytes = new TextEncoder().encode(images.join('\n'))
      const digest = await crypto.subtle.digest('SHA-256', bytes)
      const { profile, bezel, refraction } = filter.dataset
      output[name] = { profile, bezel, refraction, tiles: images.length, digest: Array.from(new Uint8Array(digest)) }
    }
    return output
  }, selectors)
}

// Read the mounted canvases too. A copied texture doesn't pass through
// putImageData, and the rendered pixels can differ from raw source data.
async function collectionTextures(page) {
  await page.setViewportSize({ width: 1143, height: 1261 })
  await page.mouse.move(2, 2)
  await page.evaluate(() => window.scrollTo({ top: document.documentElement.scrollHeight, behavior: 'instant' }))
  await setStage(page, 'collections')
  const hashes = {}
  // The notes card also uses .eu-row-check. Its offscreen theme has
  // no light yet and must not stand in for a table selection.
  for (const selector of ['.eu-photo-more', '.eu-table-frame .eu-row-check', '.eu-date-open']) {
    const control = page.locator(selector).first()
    await control.scrollIntoViewIfNeeded()
    // Effects are attached by IntersectionObserver. The very first hover
    // must arrive after this particular card has mounted its light overlay.
    await page.waitForFunction(selector =>
      document.querySelector(selector)?.closest('.eu-lg-theme')?.querySelector(':scope > .dk-light-overlay'), selector)
    await control.hover()
    await page.waitForFunction(selector =>
      document.querySelector(selector)?.closest('.eu-lg-theme')
        ?.querySelector(':scope > .dk-light-overlay[data-on] .dk-light-sheen')?.width >= 400, selector)
    hashes[selector] = await control.evaluate(async element => {
      const overlay = element.closest('.eu-lg-theme').querySelector(':scope > .dk-light-overlay')
      return Promise.all(Array.from(overlay.querySelectorAll('canvas'), async canvas => {
        const data = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height).data
        const bytes = new Uint8Array(await crypto.subtle.digest('SHA-256', data))
        return [canvas.width, canvas.height, Array.from(bytes, b => b.toString(16).padStart(2, '0')).join('')]
      }))
    })
    assert.equal(hashes[selector].length, 3)
  }
  const work = await take(page, 'collections')
  const maps = await normalMaps(page, { table: '.eu-table-frame', field: '.eu-date-control' })
  for (const [name, trigger] of [['menu', '.eu-photo-more'], ['calendar', '.eu-date-open']]) {
    await page.locator(trigger).first().click()
    Object.assign(maps, await normalMaps(page, { [name]: '.eu-collection-popup' }))
    await page.keyboard.press('Escape')
    await page.locator('.eu-collection-popup').waitFor({ state: 'detached' })
  }
  return { hashes, maps, rasters: work.render.filter(entry => entry.pointer).length }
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
    const controls = await normalMaps(p, {
      slider: '.eu-slider-optical-plane',
      switch: '.dk-switch .dk-thumb',
      navigation: '.eu-suite-glass .dk-glass-surface',
    })
    const out={startup,light,textures,lightDelay,controls}
    if (collections && !includeDialog) out.collections = await collectionTextures(p)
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
    if (collections) {
      assert.deepEqual(b.collections.hashes, a.collections.hashes, 'Copied light pixels changed at ' + key(color, dpr))
      assert.deepEqual(b.collections.maps, a.collections.maps, 'Table, date field, menu or calendar optics changed at ' + key(color, dpr))
      lightResults[key(color, dpr)].collectionMaps = Object.keys(a.collections.maps)
      lightResults[key(color, dpr)].collectionRasters = { before: a.collections.rasters, after: b.collections.rasters }
    }
  }
  const samples = []
  for(let i=0;i<repeats;i++){
    const first=i%2===0?baseline:candidate,second=i%2===0?candidate:baseline
    const a=await run(first,'dark',1,true),b=await run(second,'dark',1,true)
    const [before,after]=i%2===0?[a,b]:[b,a]
    assert.equal(after.cold.uri,before.cold.uri,'Dialog normal-map pixels or encoding changed')
    assert(after.warm.every(w=>w.work.encode.length===0),'Reopening the dialog should not re-encode a normal map')
    samples.push({ before: metrics(before), after: metrics(after) })
  }
  const summary = side => Object.fromEntries(Object.keys(samples[0][side]).map(name => [
    name, median(samples.flatMap(sample => sample[side][name])),
  ]))
  console.log(JSON.stringify({ browser: browser.version(), collections, lightResults,
    before: summary('before'), after: summary('after'), pairs: repeats, samples }, null, 2))
} finally { await browser.close() }
