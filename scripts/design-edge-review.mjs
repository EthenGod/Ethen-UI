import { gallerySize } from './gallery-inventory.mjs'
import assert from 'node:assert/strict'
import { mkdirSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { chromium, expect } from '@playwright/test'
import { captureOptions, settledFrame } from './design-screenshot.mjs'
import { captureBuild } from './design-capture-build.mjs'

const [base = 'http://127.0.0.1:4184/', phase = 'after', output = 'artifacts/scrollbar-review', checkout = '.'] = process.argv.slice(2)
assert(['before','after'].includes(phase))
const dir = resolve(output, phase)
mkdirSync(dir, {recursive:true})
const result = { phase, edges:[], contrast:[], scroll:[], modes:[], shots:[], errors:[] }
const scenes = { ribbon:'蓝灰', blue:'海蓝', neutral:'银灰' }
const executablePath = process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH || undefined

async function screenshot(page, name) {
  await settledFrame(page)
  const file = name && name + '.png'
  const png = await page.screenshot({path:file && join(dir,file),caret:'hide'})
  if (file) result.shots.push(file)
  return png.toString('base64')
}

async function edge(page, name) {
  const png = await screenshot(page,name)
  // Compare unoccupied pixels with the same frame and unchanged gutter geometry.
  const bare = await page.screenshot({caret:'hide',style:'.eu-document-scrollbar{visibility:hidden!important}'})
  const row = await page.evaluate(async ({png,bare}) => {
    async function bitmap(data) {
      const image=await createImageBitmap(await (await fetch('data:image/png;base64,'+data)).blob())
      const canvas=document.createElement('canvas')
      canvas.width=image.width;canvas.height=image.height
      const ctx=canvas.getContext('2d',{willReadFrequently:true})
      ctx.drawImage(image,0,0);image.close()
      return ctx
    }
    const [ctx,backdrop]=await Promise.all([bitmap(png),bitmap(bare)])
    const root = document.documentElement, cs = getComputedStyle(root)
    const rgb = (x,y,layer=ctx) => [...layer.getImageData(x,y,1,1).data].slice(0,3)
    const enhanced=root.hasAttribute('data-eu-document-rail')
    const column = document.querySelector('.eu-suite-main')?.getBoundingClientRect()
    const handle=document.querySelector('.eu-document-scrollbar > .eu-scroll-thumb')?.getBoundingClientRect()
    const centerX = Math.floor(enhanced && handle ? handle.left + handle.width/2 : (innerWidth + document.body.clientWidth) / 2)
    const headerBottom=Math.max(0,document.querySelector('.eu-suite-header')?.getBoundingClientRect().bottom ?? 0)
    const thumbY=enhanced && handle ? Math.round(handle.top + handle.height / 2) : 23
    const rail=document.querySelector('.eu-document-scrollbar')
    const railBottom=enhanced && rail ? Math.floor(rail.getBoundingClientRect().bottom)-1 : innerHeight-1
    const railVisible=!enhanced || !rail || Number(getComputedStyle(rail).opacity) === 1
    const pixels=[Math.min(railBottom,Math.ceil(headerBottom)+9),thumbY,349,550,railBottom].map(y => ({
      y,track:rgb(innerWidth-1,y),backing:rgb(innerWidth-1,y,backdrop),middle:rgb(centerX,y),underThumb:rgb(centerX,y,backdrop),adjacent:rgb(document.body.clientWidth-1,y)
    }))
    ctx.clearRect(0,0,1,1); ctx.fillStyle=cs.backgroundColor; ctx.fillRect(0,0,1,1)
    return { viewport:innerWidth, content:root.getBoundingClientRect().width, client:root.clientWidth,
      enhanced, margin:parseFloat(cs.marginInlineEnd), body:document.body.clientWidth, column:column?.width, scheme:cs.colorScheme, gutter:cs.scrollbarGutter, bar:cs.scrollbarColor,
      canvas:cs.backgroundColor, canvasRgb:rgb(0,0), overflow:cs.overflowY, pixels, thumbY, headerBottom, railVisible }
  },{png,bare:bare.toString('base64')})
  result.edges.push({name,...row})
  if (phase === 'after') {
    assert.equal(row.gutter,row.enhanced?'auto':'stable',name)
    assert.equal(row.content,row.body,name)
    const railWidth = name.startsWith('glass-') ? 10 : 12
    // Only the native fallback reserves space by default.
    assert.equal(row.margin,0,name+' keeps the root unshifted')
    assert.equal(row.viewport-row.content,row.enhanced ? 0 : railWidth,name+' native reservation')
    assert(Math.abs(row.content-row.column) <= 1,name+' uses the full available column')
    if (name.includes('-dark-')) assert(row.railVisible,name+' exposes a draggable thumb')
    assert.equal(row.scheme,name.includes('-dark-')?'dark':'light',name)
    if (row.railVisible) {
      for (const {track,backing} of row.pixels) {
        assert.deepEqual(track,row.enhanced && name.startsWith('glass-') ? backing : row.canvasRgb,name+' uncovered track paint')
      }
    } else {
      // When a glass overlay owns the viewport its shade covers the entire scene, including this edge.
      for (const {track,adjacent} of row.pixels) assert(track.some(v=>v<245) || adjacent.every(v=>v>=245), name+' no white gutter beside the shaded scene')
    }
    assert(Math.min(...row.canvasRgb)<245,name+' unthemed canvas')
    if (row.railVisible && name.includes('-dark-')) {
      const thumb=row.pixels[1]
      if (row.enhanced) assert.notDeepEqual(thumb.middle,thumb.underThumb,name+' painted thumb')
      const luminance=rgb=>rgb.reduce((sum,v,i)=>{
        const n=v/255
        return sum+[.2126,.7152,.0722][i]*(n<=.04045?n/12.92:((n+.055)/1.055)**2.4)
      },0)
      const [low,high]=[luminance(thumb.middle),luminance(thumb.track)].sort((a,b)=>a-b)
      assert((high+.05)/(low+.05)>=3,name+' thumb contrast')
    }
  }
}

async function enter(page,lib,mode) {
  await page.goto(base+'?mode='+mode+'#'+lib)
  // Both galleries have the same size. On hash navigation the previous
  // rail stays live until the new library and its material have mounted.
  await expect(page.locator('.eu-suite-root')).toHaveAttribute('data-library',lib)
  // The historical before build predates the two skeleton cards.
  await page.locator('[data-component]').first().waitFor({ state: 'attached' })
  const skeleton = page.locator('[data-component$="skeleton"]')
  const legacy = phase === 'before' && !await skeleton.count()
  if (!legacy) await expect(skeleton).toHaveCount(1)
  const count = gallerySize(lib)
  await expect(page.locator('[data-component]')).toHaveCount(legacy ? count - 1 : count)
  await expect(page.locator('.eu-suite-root')).toHaveAttribute('data-eu-mode',mode)
}

// A current build can also be the "before" side of a comparison.
const hasAdaptiveRail = page => phase === 'after' || page.evaluate(() =>
  getComputedStyle(document.documentElement).getPropertyValue('--eu-doc-reveal').trim() !== '')

async function revealRail(page) {
  // Moving a real pointer activates the rail on mixed touch/mouse devices.
  await page.mouse.move(4, 4)
  await page.mouse.move(6, 4)
  await expect(page.locator('html')).toHaveAttribute('data-eu-document-gap', '')
  await expect(page.locator('.eu-document-scrollbar')).toHaveCSS('opacity', '1')
}

async function scrollbar(page, native) {
  const kind = native?'native':'gutter'
  for (const lib of ['default','glass']) {
    await enter(page,lib,'dark')
    // Horizontal overflow legitimately restores the browser's two native axes.
    // Test that path in the browser profile which actually paints OS scrollbars.
    const adaptive = await hasAdaptiveRail(page)
    const overflow = adaptive && native ? await page.evaluateHandle(() => {
      const spacer=document.createElement('div')
      spacer.style.cssText='width:calc(100vw + 64px);height:1px'
      document.body.append(spacer);window.dispatchEvent(new Event('resize'))
      return spacer
    }) : null
    if (adaptive) {
      await expect.poll(()=>page.locator('html').evaluate(el=>el.hasAttribute('data-eu-document-rail'))).toBe(!native)
      if (!native) await revealRail(page)
    }
    await edge(page,lib+'-dark-'+kind)
    if (native || adaptive) {
      const grip = await page.evaluate(() => {
        const box=document.querySelector('.eu-document-scrollbar > .eu-scroll-thumb')?.getBoundingClientRect()
        return box?.height ? { x: box.left+box.width/2, y: box.top+box.height/2 } :
          { x: Math.floor((innerWidth + document.body.clientWidth)/2), y: 23 }
      })
      await page.mouse.move(grip.x,grip.y); await page.mouse.down()
      await page.mouse.move(grip.x,grip.y+190,{steps:12}); await page.mouse.up()
      await expect.poll(()=>page.evaluate(()=>scrollY)).toBeGreaterThan(80)
      const dragged = await page.evaluate(()=>scrollY)
      await page.keyboard.press('Control+Home')
      await expect.poll(()=>page.evaluate(()=>scrollY)).toBe(0)
      result.edges.at(-1).dragged=dragged
      if (native) result.scroll.push({lib,dragged})
    }
    if (overflow) {
      await overflow.evaluate(el=>{el.remove();window.dispatchEvent(new Event('resize'))})
      await overflow.dispose()
    }
  }
  await enter(page,'glass','light')
  if (await hasAdaptiveRail(page)) await revealRail(page)
  const trigger = page.getByRole('button',{name:'版面设置',exact:true})
  const width = await page.locator('.eu-suite-root').evaluate(el=>el.clientWidth)
  await trigger.click()
  await expect(page.getByRole('dialog')).toBeVisible()
  await edge(page,'glass-light-drawer-'+kind)
  assert.equal(await page.locator('.eu-suite-root').evaluate(el=>el.clientWidth),width)
  await page.keyboard.press('Escape')
  await expect(trigger).toBeFocused()
  assert.equal(await page.locator('.eu-suite-root').evaluate(el=>el.clientWidth),width)
  if (native) {
    await page.getByRole('button',{name:'切换深色模式'}).click()
    for (const label of Object.values(scenes)) {
      await page.getByRole('button',{name:label+'背景'}).click()
      const actual=await page.evaluate(()=>({canvas:getComputedStyle(document.documentElement).backgroundColor,
        scene:getComputedStyle(document.querySelector('.eu-suite-glass')).backgroundColor,
        width:document.body.clientWidth,scheme:getComputedStyle(document.documentElement).colorScheme}))
      result.modes.push({label,...actual})
      if(phase==='after'){assert.equal(actual.canvas,actual.scene); assert.equal(actual.scheme,'dark');assert.equal(actual.width,width)}
    }
  }
}

// Use the real material under each glyph, including the scene, lens and overlay.
// A second screenshot suppresses glyph paint only. Geometry, opacity, images and
// material stay in place. Match painted pixels and calculate contrast in sRGB.
async function textContrast(page, target, prefix, selector, { center = true, capture = true, required = {} } = {}) {
  if (center) await target.evaluate(n=>n.scrollIntoView({block:'center',behavior:'instant'}))
  await settledFrame(page)
  const regions = await target.evaluate((root,{selector,required,prefix})=>{
    const c = document.createElement('canvas').getContext('2d',{willReadFrequently:true})
    const rect = r=>({x:r.left,y:r.top,w:r.width,h:r.height})
    const rows=[]
    const measured = new Set()
    for(const el of root.querySelectorAll(selector)) {
      if (!el.checkVisibility({checkOpacity:true}) || el.getBoundingClientRect().height < 4) continue
      const css=getComputedStyle(el)
      const walker=document.createTreeWalker(el,NodeFilter.SHOW_TEXT)
      let node
      while ((node=walker.nextNode())) {
        const text=node.textContent.trim()
        if (!text || node.parentElement!==el || el.closest('option,[hidden]') || (el.closest('svg') && !el.matches('tspan'))) continue
        const range=document.createRange(); range.selectNodeContents(node)
        const boxes=(el.matches('tspan') ? [el.getBoundingClientRect()] : [...range.getClientRects()]).filter(r=>r.width>1 && r.height>3 && r.top>=0 && r.bottom<=innerHeight).map(rect)
        if(!boxes.length) continue
        c.clearRect(0,0,1,1); c.fillStyle=css.color; c.fillRect(0,0,1,1)
        const rgba=[...c.getImageData(0,0,1,1).data]
        let opacity=rgba[3]/255
        for(let a=el;a;a=a.parentElement) opacity*=Number(getComputedStyle(a).opacity)
        rows.push({text,tag:el.tagName,ink:rgba.slice(0,3),opacity,boxes})
        measured.add(el)
      }
    }
    // Card headings and footers must never be the only measured glyphs.
    for (const [part, count] of Object.entries(required)) {
      const matches = [...measured].filter(node => node.matches(part))
      if (matches.length < count) throw Error(prefix + ' missing visible text for ' + part)
    }
    root.setAttribute('data-measure-glyphs','')
    return rows
  },{selector,required,prefix})
  const normal = await screenshot(page,capture ? prefix : undefined)
  let hidden
  const style = await page.addStyleTag({content:'[data-measure-glyphs], [data-measure-glyphs] * { -webkit-text-fill-color:transparent!important; text-shadow:none!important; } [data-measure-glyphs] tspan { fill:transparent!important; }'})
  try { hidden=(await page.screenshot({caret:'hide'})).toString('base64') }
  finally { await style.evaluate(el=>el.remove()); await target.evaluate(el=>el.removeAttribute('data-measure-glyphs')) }
  const scores = await page.evaluate(async ({normal,hidden,regions})=>{
    async function decode(data) {
      const bitmap=await createImageBitmap(await(await fetch('data:image/png;base64,'+data)).blob())
      const can=document.createElement('canvas'); can.width=bitmap.width;can.height=bitmap.height
      const ctx=can.getContext('2d',{willReadFrequently:true});ctx.drawImage(bitmap,0,0);bitmap.close()
      return ctx.getImageData(0,0,can.width,can.height)
    }
    const [paint,bg]=await Promise.all([decode(normal),decode(hidden)])
    const luminance=rgb=>rgb.reduce((s,v,i)=>{const n=v/255;return s+[.2126,.7152,.0722][i]*(n<=.04045?n/12.92:((n+.055)/1.055)**2.4)},0)
    return regions.map(r=>{
      let min=Infinity,count=0
      for(const box of r.boxes) for(let y=Math.max(0,Math.floor(box.y));y<Math.min(bg.height,Math.ceil(box.y+box.h));y++) {
        for(let x=Math.max(0,Math.floor(box.x));x<Math.min(bg.width,Math.ceil(box.x+box.w));x++){
          const i=4*(y*bg.width+x),back=[...bg.data.slice(i,i+3)]
          if(Math.max(...back.map((v,k)=>Math.abs(v-paint.data[i+k])))<24)continue
          const fg=luminance(back.map((v,k)=>v+(r.ink[k]-v)*r.opacity)),ground=luminance(back)
          min=Math.min(min,(Math.max(fg,ground)+.05)/(Math.min(fg,ground)+.05));count++
        }
      }
      return {text:r.text,ink:r.ink,pixels:count,min:count?Number(min.toFixed(3)):null}
    })
  },{normal,hidden,regions})
  assert(scores.length && scores.every(s=>s.pixels>0),prefix+' visible text coverage: '+JSON.stringify(scores.filter(s=>!s.pixels)))
  result.contrast.push({name:prefix,scores})
}

async function glassForms(page) {
  const sel='label,legend,.dk-muted,.dk-error,.eu-glass-required,.eu-lg-state,.dk-dialog-header p,.dk-range output,.dk-range output > span,.dk-range > label,.eu-proof-states > span'
  for(const [scene,title] of Object.entries(scenes)) {
    await enter(page,'glass','dark')
    await page.getByRole('button',{name:title+'背景'}).click()
    const group=page.locator('.eu-reading-controls')
    const prefix='glass-dark-'+scene+'-'
    await page.evaluate(()=>scrollTo({top:0,behavior:'instant'}))
    await textContrast(page,group,prefix+'first-screen',sel,{ center: false })
    await textContrast(page,group,prefix+'reading',sel)
    const field=page.getByRole('textbox',{name:'文档标题'})
    const original=await field.inputValue()
    await field.fill('')
    await textContrast(page,group,prefix+'error',sel)
    await field.fill(original)
    await page.getByRole('button',{name:'版面设置',exact:true}).click()
    const dialog=page.getByRole('dialog')
    await textContrast(page,dialog,prefix+'layout',sel)
    await page.keyboard.press('Escape')
    for(const id of ['fields','select','switch','slider','segmented']) {
      const card=page.locator('[data-component="glass-'+id+'"] .eu-lg-content')
      // The gallery hides its legend. Verify all three painted labels.
      const segments = '.eu-glass-segment-label > span'
      if (id === 'segmented') await textContrast(page,card,prefix+id,segments,{ required: { [segments]: 3 } })
      else await textContrast(page,card,prefix+id,sel)
    }
    for(const [id,button] of [['dialog','新建项目'],['sheet','打开侧边面板']]) {
      const trigger=page.locator('[data-component="glass-'+id+'"]').getByRole('button',{name:button,exact:true})
      await trigger.click()
      await textContrast(page,dialog,prefix+id,sel)
      await page.keyboard.press('Escape');await expect(dialog).toHaveCount(0);await expect(trigger).toBeFocused()
    }
  }
  await page.goto(base+'?sample&mode=dark#glass')
  await textContrast(page,page.locator('.eu-proof-settings'),'glass-dark-cover','label,.dk-muted,.dk-error,.eu-glass-required,.eu-proof-states > span')
}

// Keep the historical screenshot pairs intact. The extra contrasts live in
// measurements.json and cover both the pane and text directly over the scene.
async function glassCaptions(page) {
  const narrow = page.viewportSize()
  const parts = {
    segmented: { '.eu-glass-segment-label > span': 3 },
    tabs: { '.eu-glass-segment-label > span': 3, '.eu-show-tab-file small': 2 },
    notes: { '.dk-field label': 1, '.eu-textarea-meter tspan': 2, '.eu-glass-checkbox > div > span': 1 },
    slider: { '.dk-range output > span': 1 },
    select: { '.dk-muted': 1 },
    buttons: { '.dk-button[data-variant="ghost"]': 1 },
  }
  try {
    for (const mode of ['light','dark']) {
      await page.setViewportSize(mode === 'light' ? { width: 1440, height: 900 } : narrow)
      await enter(page, 'glass', mode)
      for (const [scene, title] of Object.entries(scenes)) {
        const background = page.getByRole('button', { name: title + '背景', exact: true })
        await background.click()
        await expect(background).toHaveAttribute('aria-pressed', 'true')
        for (const [id, required] of Object.entries(parts)) {
          const selector = [...Object.keys(required), '.eu-suite-card-foot code'].join(',')
          const card = page.locator('[data-component="glass-' + id + '"]')
          await textContrast(page, card, 'captions-' + mode + '-' + scene + '-' + id, selector, { capture: false, required })
        }
        // Translucent overlays need actual background pixels, including the underlying cards.
        const prefix = 'feedback-' + mode + '-' + scene
        const archive = page.locator('[data-component="glass-toast"]').getByRole('button', { name: '归档影集' })
        await archive.click()
        const confirm = page.getByRole('alertdialog', { name: '归档「海岸」？' })
        await textContrast(page, confirm, prefix + '-confirm', 'h2,p', {
          center: false, capture: false, required: { h2: 1, p: 1 },
        })
        await confirm.getByRole('button', { name: '归档', exact: true }).click()
        const toast = page.getByRole('dialog', { name: '已归档「海岸」' })
        const measureToast = name => textContrast(page, toast, name, '.eu-toast-title,button', {
          center: false, capture: false, required: { '.eu-toast-title': 1, button: 1 },
        })
        await measureToast(prefix + '-undo')
        // Scene tint affects the foreground even on the same solid backdrop.
        // Hold focus to pause dismissal while measuring the live contact light.
        await toast.focus()
        const undo = toast.getByRole('button', { name: '撤销' })
        const backdrop = mode === 'dark' ? 'white' : 'black'
        const layer = await page.addStyleTag({ content:
          '.eu-toast-region::before { content: ""; position: fixed; inset: 0; z-index: -1; background: ' + backdrop + '; }',
        })
        try {
          const name = prefix + '-' + backdrop
          await measureToast(name)
          await undo.hover()
          await expect(undo).toHaveAttribute('data-hovered', /^(true)?$/)
          await measureToast(name + '-hover')
          await page.mouse.down()
          try {
            await expect(undo).toHaveAttribute('data-pressed', 'true')
            await measureToast(name + '-press')
          } finally { await page.mouse.up() }
        } finally { await layer.evaluate(el => el.remove()) }
        await page.getByRole('dialog', { name: '已恢复「海岸」' }).getByRole('button', { name: '关闭通知' }).click()
        await expect(page.locator('.eu-toast')).toHaveCount(0)
        await expect(archive).toBeVisible()
      }
    }
  } finally { await page.setViewportSize(narrow) }
}

async function fallback(page) {
  await page.emulateMedia({reducedMotion:'reduce'})
  await enter(page,'glass','dark')
  // Exercise CSS feature fallbacks in this isolated document only. Removing
  // the enhancement rules models a parser that skips these @supports blocks.
  const removed=await page.evaluate(()=>{
    let count=0
    function walk(sheet) {
      for(let i=sheet.cssRules.length-1;i>=0;i--) {
        const rule=sheet.cssRules[i]
        if(rule instanceof CSSSupportsRule && /base-select/.test(rule.conditionText)) {
          sheet.deleteRule(i); count++
        } else if(rule.cssRules && rule.deleteRule) walk(rule)
      }
    }
    for(const sheet of document.styleSheets) walk(sheet)
    return count
  })
  assert(removed>0,'Select feature rules exist in this build')
  const select=page.getByRole('combobox',{name:'正文字号'})
  const native=await select.evaluate(el=>({appearance:getComputedStyle(el).appearance,
    decoration:[...el.querySelectorAll('hr')].map(n=>getComputedStyle(n).display),
    filters:document.querySelectorAll('filter[data-profile="convex-squircle"]').length}))
  assert.notEqual(native.appearance,'base-select')
  assert.deepEqual(native.decoration,['none','none'])
  assert.equal(native.filters,0)
  const before=await select.inputValue()
  await select.focus(); await page.keyboard.press('End')
  await expect(select).not.toHaveValue(before)
  await screenshot(page,'glass-fallback-native-select')
  await page.emulateMedia({forcedColors:'active',reducedMotion:'reduce'})
  const trigger=page.getByRole('button',{name:'版面设置',exact:true})
  await trigger.click()
  await expect(page.getByRole('dialog')).toBeVisible()
  await screenshot(page,'glass-fallback-forced-drawer')
  const forced=await page.evaluate(()=>({wallpaper:getComputedStyle(document.querySelector('.eu-suite-wallpaper')).display,
    scrollbar:getComputedStyle(document.documentElement).scrollbarColor,
    filters:document.querySelectorAll('filter[data-profile="convex-squircle"]').length}))
  assert.deepEqual(forced,{wallpaper:'none',scrollbar:'auto',filters:0})
  await page.keyboard.press('Escape'); await expect(trigger).toBeFocused()
  await page.emulateMedia({forcedColors:'none',reducedMotion:'no-preference'})
  const cdp = await page.context().newCDPSession(page)
  await cdp.send('Emulation.setEmulatedMedia', {features:[{name:'prefers-reduced-transparency',value:'reduce'}]})
  const opaque = []
  for (const mode of ['light','dark']) {
    await enter(page,'glass',mode)
    const paint = await page.evaluate(() => ({
      reduced:matchMedia('(prefers-reduced-transparency:reduce)').matches,
      forced:matchMedia('(forced-colors:active)').matches,
      canvas:getComputedStyle(document.documentElement).backgroundColor,
      shell:getComputedStyle(document.querySelector('.eu-suite-glass')).backgroundColor,
      wallpaper:getComputedStyle(document.querySelector('.eu-suite-wallpaper')).display,
    }))
    assert(paint.reduced)
    assert.equal(paint.forced,false,'Measure reduced transparency separately from forced colors')
    assert.equal(paint.wallpaper,'none')
    assert.equal(paint.shell,mode === 'dark' ? 'rgb(17, 17, 19)' : 'rgb(252, 252, 253)')
    if (phase === 'after') assert.equal(paint.canvas,paint.shell,'Opaque glass viewport')
    opaque.push({mode,...paint})
  }
  await cdp.detach()
  result.fallback={simulatedSelectRuleCount:removed,native,forced,opaque}
}

async function usagePanes(page) {
  for (const [library, ids] of [['default',['buttons','modal']], ['glass',['glass-dialog']]]) {
    await enter(page,library,'dark')
    for (const id of ids) {
      const trigger = page.locator('[data-component="'+id+'"] header').getByRole('button')
      await trigger.click()
      const dialog = page.getByRole('dialog')
      await expect(dialog.locator('pre code')).toContainText('@ethengod/ui')
      await screenshot(page,'usage-'+id)
      await page.keyboard.press('Escape')
      await expect(trigger).toBeFocused()
    }
    await page.goto(base+'?sample&mode=dark#'+library)
    const trigger = page.getByRole('button',{name:'查看实现',exact:true})
    await trigger.click()
    const header = page.locator('.eu-proof-code-head')
    await header.scrollIntoViewIfNeeded()
    await screenshot(page,'source-'+library)
    await page.keyboard.press('Escape')
    await expect(trigger).toBeFocused()
  }
}

let build
for (const native of [false,true]) {
  const browser=await chromium.launch({executablePath,ignoreDefaultArgs:native?['--hide-scrollbars']:[]})
  try {
    const verify = () => captureBuild(browser, base, checkout, ['index.html'])
    if (!build) build = await verify()
    else assert.deepEqual(await verify(), build)
    result.browser=browser.version()
    const page=await browser.newPage({ ...captureOptions, viewport:{width:320,height:700},hasTouch:true})
    page.on('pageerror',e=>result.errors.push(e.message))
    await scrollbar(page,native)
    if (native) {
      await glassForms(page)
      if (phase === 'after') await glassCaptions(page)
      await usagePanes(page)
      await fallback(page)
    }
    assert.deepEqual(await verify(), build)
  } finally {
    await browser.close()
  }
}
assert.deepEqual(result.errors,[])
const scores=result.contrast.flatMap(group=>group.scores.map(row=>({group:group.name,...row})))
console.log(result.edges.length,'edge captures;',scores.length,'text measurements; minimum', Math.min(...scores.map(row=>row.min)).toFixed(2))
if(phase==='after')assert.deepEqual(scores.filter(row=>row.min<4.5),[])
writeFileSync(join(dir,'measurements.json'),JSON.stringify({ ...build, ...result },null,2)+'\n')
