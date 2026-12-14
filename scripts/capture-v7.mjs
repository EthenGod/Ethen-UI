// node scripts/capture-v7.mjs before|after URL SOURCE_CHECKOUT FULL_SHA [FOLDER]
// node scripts/capture-v7.mjs report|verify [FOLDER]
import { reportTypography } from './design-typography.mjs'
import assert from 'node:assert/strict'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { chromium, expect } from '@playwright/test'
import { captureBuild, compareBuilds } from './design-capture-build.mjs'
import { captureOptions, settledFrame } from './design-screenshot.mjs'

const [phase, url, source, revision, output] = process.argv.slice(2)
const out = resolve((['report', 'verify'].includes(phase) ? url : output) || 'artifacts/v7-review/pairs')
const baseline = '6ad2f296bd176c69d4cf9d3220460012073397ae'
const desktop = { width: 1027, height: 1180 }
const narrow = { width: 320, height: 560 }
const titles = [
  '玻璃标题岛拖动', '字号菜单的已选项', '字号菜单密度和圆角', '复选框状态圆角',
  '分栏悬停箭头', '主页面和内层滚动条', '版面设置侧栏的四角', '玻璃卡片的最小用法按钮',
]
const round = n => Math.round(n * 100) / 100
const short = n => n.revision.slice(0, 7)
const label = skin => skin === 'glass' ? '玻璃' : '默认'
const waitFrames = (page, count) => page.evaluate(async n => {
  for (let i = 0; i < n; i++) await new Promise(resolve => requestAnimationFrame(resolve))
}, count)
const center = loc => loc.evaluate(el => el.scrollIntoView({ block: 'center', behavior: 'instant' }))
const rect = loc => loc.boundingBox()
function crop(x, y, width, height, label = '') { return { x, y, width, height, label } }
function around(box, width, height, label) {
  return crop(box.x + box.width / 2 - width / 2, box.y + box.height / 2 - height / 2, width, height, label)
}
function fit(c, viewport) {
  const width = Math.min(viewport.width, Math.round(c.width))
  const height = Math.min(viewport.height, Math.round(c.height))
  return { label: c.label, x: Math.max(0, Math.min(viewport.width - width, Math.round(c.x))),
    y: Math.max(0, Math.min(viewport.height - height, Math.round(c.y))), width, height }
}
function delta(start, current) {
  return [round(current[0] - start[0]), round(current[1] - start[1])].join(' / ') + 'px'
}

async function observeMotion(target, selectors) {
  return target.evaluateHandle((el, selectors) => {
    const elements = selectors.map(sel => sel ? el.querySelector(sel) : el)
    if (elements.some(node => !node)) throw new Error('Missing motion witness')
    const events = [], samples = []
    const started = performance.now()
    const ms = () => Math.round(performance.now() - started)
    function position(node) {
      const r = node.getBoundingClientRect()
      return [r.x + r.width / 2, r.y + r.height / 2, r.width, r.height].map(n => Math.round(n * 100) / 100)
    }
    function sample() { return elements.map(position) }
    let raf
    function frame() {
      samples.push([ms(), ...sample()])
      raf = requestAnimationFrame(frame)
    }
    const types = ['pointerdown', 'pointermove', 'pointerup', 'pointercancel', 'gotpointercapture', 'lostpointercapture']
    function event(e) { events.push([ms(), e.type, e.clientX, e.clientY]) }
    for (const t of types) document.addEventListener(t, event, true)
    frame()
    return {
      sample,
      finish() {
        cancelAnimationFrame(raf)
        for (const t of types) document.removeEventListener(t, event, true)
        return { samples, events }
      },
    }
  }, selectors)
}

async function capture() {
  assert(['before', 'after'].includes(phase) && url && source && /^[a-f0-9]{40}$/.test(revision))
  if (phase === 'before') assert.equal(revision, baseline)
  const dir = join(out, phase)
  mkdirSync(dir, { recursive: true })
  const browser = await chromium.launch({ executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH,
    ignoreDefaultArgs: ['--hide-scrollbars'] })
  try {
    const build = await captureBuild(browser, url, source, ['index.html'], revision)
    assert.equal(build.revision, revision, 'Use the clean production receipt')
    const context = await browser.newContext({ ...captureOptions, viewport: desktop, colorScheme: 'dark' })
    const page = await context.newPage()
    const records = [], errors = [], motion = {}
    page.on('pageerror', e => errors.push(e.message))
    page.setDefaultTimeout(9000)
    async function enter(skin, viewport = desktop) {
      await page.setViewportSize(viewport)
      await page.goto('about:blank')
      const target = new URL(url)
      target.search = 'mode=dark&scene=ribbon'
      target.hash = skin
      await page.goto(target.href)
      const root = page.locator('.eu-suite-root')
      await expect(root).toHaveAttribute('data-library', skin)
      await expect(root).toHaveAttribute('data-eu-mode', 'dark')
      await expect(root).toHaveAttribute('data-scene', 'ribbon')
      await expect(page.getByRole('textbox', {name:'文档标题'})).toBeVisible()
      await page.locator('.eu-reading-proof img').evaluate(img => img.decode())
      await page.mouse.move(3, 166)
      await settledFrame(page)
      await expect.poll(() => page.evaluate(() => scrollY)).toBe(0)
    }
    async function shot(id, group, name, clips, note = '', settle = true, extra = {}) {
      if (settle) await settledFrame(page)
      const viewport = page.viewportSize()
      const file = id + '.png'
      const record = { id, group, name, file, viewport, clips: clips.map(c=>fit(c, viewport)), note, ...extra }
      await page.screenshot({ path: join(dir, file), caret:'hide', animations:'allow', scale:'css' })
      records.push(record)
      return record
    }

    await enter('glass')
    const header = page.locator('.eu-suite-header')
    const brand = '.eu-suite-brand', lens = '.eu-suite-material-layer'
    const headerTrace = await observeMotion(header, [null, lens, brand, '.eu-suite-libraries', '.eu-suite-header-actions'])
    const base = await headerTrace.evaluate(trace => trace.sample())
    const headBox = await rect(header)
    const headerCrop = [crop(0, 0, 1027, 290, '原标题栏与拖动范围'), crop(0, 0, 270, 105, '原位标志与左侧边缘')]
    async function headFrame(id, name) {
      const now = await headerTrace.evaluate(trace => trace.sample())
      return shot('01-' + id, 1, name, headerCrop, '镜片中心 ' + delta(base[1], now[1]) +
        '，标志 ' + delta(base[2], now[2]) + '，分段按钮 ' + delta(base[3], now[3]) + '。', false, { geometry: now })
    }
    await headFrame('rest','按下前')
    const startX = headBox.x + headBox.width * .27, startY = headBox.y + headBox.height / 2
    await page.mouse.move(startX, startY)
    await page.mouse.down()
    await page.waitForTimeout(380)
    await page.mouse.move(startX + 105, startY + 125, {steps:8})
    await waitFrames(page, 10)
    await headFrame('drag','长按后离开原标题栏，仍按住')
    await page.mouse.move(-12, startY + 140, {steps:8})
    await waitFrames(page, 8)
    await headFrame('outside','指针移出视口左侧，仍按住')
    await page.mouse.move(startX + 84, startY + 88, {steps:8})
    await waitFrames(page, 8)
    await headFrame('return','移回视口，仍按住')
    await page.mouse.up()
    await waitFrames(page, 50)
    await headFrame('release','松开后')
    motion.header = { columns:['标题岛','镜片','标志','分段按钮','右侧操作'], ...await headerTrace.evaluate(t=>t.finish()) }
    await headerTrace.dispose()
    await enter('glass', narrow)
    await shot('01-narrow', 1, '320×560 · 页首', [crop(0, 0, 320, 188)])

    for (const skin of ['default', 'glass']) {
      await enter(skin)
      const isGlass = skin === 'glass'
      const trigger = page.locator('.eu-reading-controls').getByRole(isGlass ? 'combobox' : 'button', { name: /正文字号/ })
      await trigger.click()
      const options = isGlass ? trigger.locator('option') : page.getByRole('option')
      const first = options.first(), standard = options.nth(1)
      await expect(first).toBeVisible()
      // The native picker animates in the top layer. Aim at the settled item
      // without scrolling the select's document via a locator hover.
      await settledFrame(page)
      const firstBox = await rect(first)
      await page.mouse.move(firstBox.x + firstBox.width / 2, firstBox.y + firstBox.height / 2)
      await settledFrame(page)
      assert.equal(await page.evaluate(() => scrollY), 0, 'Opening the menu scrolled its document')
      const bounds = await rect(standard)
      const menuCrop = [around(bounds, 472, 220)]
      async function menuData() {
        const items = await options.evaluateAll(rows => rows.map(el=>{
          const cs = getComputedStyle(el), b = el.getBoundingClientRect()
          return { name:el.textContent.trim(), selected:el.selected ?? el.getAttribute('aria-selected') === 'true',
            focused:el === document.activeElement || el.hasAttribute('data-focused') || el.hasAttribute('data-focus-visible'),
            width:Math.round(b.width*100)/100,height:Math.round(b.height*100)/100,radius:cs.borderRadius }
        }))
        const shell = isGlass ? await trigger.evaluate(el => {
          const css = getComputedStyle(el, '::picker(select)')
          return { radius: css.borderRadius, padding: css.padding }
        }) : await page.locator('.eu-select-field__popover').evaluate(el => {
          const css = getComputedStyle(el)
          return { radius: css.borderRadius, padding: css.padding }
        })
        return { items, shell }
      }
      const data = await menuData()
      const chosen = data.items.filter(o=>o.selected).map(o=>o.name).join('、')
      const shotMenu = await shot('02-' + skin, 2, label(skin) + ' · 标准已选，指向小号', menuCrop,
        '已选「' + chosen + '」。', false, { menu: data })
      const note = '小号行高 ' + data.items[0].height + 'px，行圆角 ' + data.items[0].radius +
        '，弹层圆角 ' + data.shell.radius + '。'
      records.push({ ...shotMenu, id:'03-' + skin, group:3, name:label(skin) + ' · 三行菜单', note })
      await page.keyboard.press('Home')
      await settledFrame(page)
      const keyMenu = await menuData()
      await shot('02-' + skin + '-keyboard', 2, label(skin) + ' · 键盘 Home', menuCrop,
        '已选「' + keyMenu.items.filter(o=>o.selected).map(o=>o.name).join('、') + '」。', false, {menu:keyMenu})
      await page.keyboard.press('Escape')
    }

    await enter('default')
    const demo = page.locator('[data-component="selection"]')
    const design = demo.getByRole('checkbox',{name:'设计'})
    const dev = demo.getByRole('checkbox',{name:'开发'})
    const row = design.locator('xpath=ancestor::label[1]')
    const indicator = row.locator('.checkbox__control')
    await center(demo)
    const checkClips = [around(await rect(row), 510, 125, '组件行'), around(await rect(indicator), 90, 66, '框与高光')]
    async function checkFrame(id,name) {
      const values = await indicator.evaluate(el=>{
        const cs=getComputedStyle(el), after=getComputedStyle(el,'::after'), before=getComputedStyle(el,'::before')
        return { radius:cs.borderRadius, before:before.borderRadius, after:after.borderRadius, border:cs.borderWidth }
      })
      await shot('04-'+id,4,name,checkClips,'勾选状态 '+(await design.isChecked()?'开':'关')+'。',true,{style:values})
    }
    await checkFrame('selected','已选 · 鼠标移开')
    await indicator.hover()
    await checkFrame('hover','已选 · 悬停方框')
    await indicator.click()
    await expect(design).not.toBeChecked()
    await checkFrame('off-hover','取消选中 · 保持悬停')
    await page.mouse.move(3, 166)
    await dev.focus()
    await page.keyboard.press('Shift+Tab')
    await expect(design).toBeFocused()
    await checkFrame('focus','未选 · 键盘焦点')

    const separator=page.getByRole('separator',{name:'调整演示分栏宽度'})
    await center(separator)
    const splitStart = await rect(separator)
    const splitClips = [around(splitStart, 400, 206), around(splitStart,100,68,'分隔线细节')]
    await shot('05-rest', 5, '鼠标移开', splitClips)
    await separator.hover()
    await shot('05-hover', 5, '指针进入命中区', splitClips)
    await page.mouse.move(3,166)
    await separator.focus()
    await page.keyboard.press('ArrowRight')
    await expect.poll(async () => (await rect(separator)).x).toBeGreaterThan(splitStart.x)
    await separator.evaluate(el => Promise.allSettled(el.previousElementSibling.getAnimations()
      .filter(a => a.transitionProperty === 'flex-grow').map(a => a.finished)))
    const newSplit = await rect(separator)
    await shot('05-key', 5, '键盘向右调节', [around(newSplit,400,206),around(newSplit,100,68,'分隔线细节')],
      '向右移动 '+round(newSplit.x-splitStart.x)+'px。')
    assert(newSplit.x > splitStart.x, 'ArrowRight did not resize the demo')


    async function openSheet() {
      await page.getByRole('button', { name: '版面设置' }).click()
      const sheet = page.getByRole('dialog', { name: '版面设置' })
      await expect(sheet).toBeVisible()
      await settledFrame(page)
      return sheet
    }
    for (const skin of ['default', 'glass']) {
      await enter(skin)
      const rightEdge = [crop(1027 - 238, 0, 238, 520, '页面右缘'), crop(1027 - 38, 0, 38, 425, '滚动槽')]
      const mainOffset = () => page.evaluate(()=>document.scrollingElement.scrollTop)
      await page.mouse.move(750, 546)
      await page.waitForTimeout(1200)
      await shot('06-' + skin + '-page', 6, label(skin) + ' · 页面静止', rightEdge, '滚动位置 '+await mainOffset()+'px。',false)
      await page.mouse.wheel(0, 480)
      await expect.poll(mainOffset).toBeGreaterThan(50)
      await page.waitForTimeout(1200)
      await shot('06-' + skin + '-scrolled', 6, label(skin) + ' · 滚动页面并停住', rightEdge,
        '滚动位置 '+await mainOffset()+'px。',false)

      // A short viewport gives both skins a genuinely scrollable panel.
      await enter(skin, {width: 360, height: 370})
      const sheet = await openSheet()
      const scrollHandle = await sheet.evaluateHandle(el=>{
        const candidates = [el, ...el.querySelectorAll('*')]
        for(let a = el.parentElement; a && a !== document.body; a = a.parentElement) candidates.push(a)
        return candidates.filter(n=>n instanceof HTMLElement && /(auto|scroll)/.test(getComputedStyle(n).overflowY) &&
          n.clientHeight > 40 && n.clientWidth > 100 && n.scrollHeight-n.clientHeight > 12)
          .sort((a,b)=> b.clientWidth*b.clientHeight - a.clientWidth*a.clientHeight)[0] ?? null
      })
      const scroller = scrollHandle.asElement()
      assert(scroller,'No scrollable reading sheet at 360×370 for '+skin)
      const scrollData = () => scroller.evaluate(el=>({ offset:el.scrollTop, client:el.clientHeight, document:el.scrollHeight }))
      const scrollBox = await scroller.boundingBox()
      const scrollClips = [crop(scrollBox.x+scrollBox.width-230, scrollBox.y-12, 245, Math.min(scrollBox.height+25, 325))]
      const scrollPoint = {x:scrollBox.x + scrollBox.width*.55, y:scrollBox.y + scrollBox.height*.52}
      await page.mouse.move(1, 2)
      await page.waitForTimeout(1200)
      const atStart = await scrollData()
      await shot('06-' + skin + '-inner-rest', 6, label(skin) + ' · 内层静止', scrollClips,
        '滚动区 '+atStart.client+'px，内容 '+atStart.document+'px。',false,{scroll:atStart})
      await page.mouse.move(scrollPoint.x,scrollPoint.y)
      await page.mouse.wheel(0, 145)
      await expect.poll(async()=> (await scrollData()).offset).toBeGreaterThan(atStart.offset+4)
      const moved = await scrollData()
      await shot('06-' + skin + '-inner-wheel', 6, label(skin) + ' · 内层滚动中', scrollClips,
        '实际内容偏移 '+moved.offset+'px。',false,{scroll:moved})
      await page.mouse.move(1,2)
      await page.waitForTimeout(1400)
      const stopped = await scrollData()
      await shot('06-' + skin + '-inner-idle', 6, label(skin) + ' · 指针离开并静止 1.4 秒', scrollClips,
        '实际内容偏移 '+stopped.offset+'px。',false,{scroll:stopped})
      await scrollHandle.dispose()
    }

    for (const [skin, viewport, key] of [['default', desktop, 'default'], ['default', narrow, 'narrow'], ['glass', desktop, 'glass']]) {
      await enter(skin, viewport)
      const sheet = await openSheet()
      // Glass places its flat ARIA content inside the painted, rounded modal shell.
      const surface = skin === 'glass' ? sheet.locator('xpath=ancestor::*[contains(concat(" ",normalize-space(@class)," ")," dk-dialog ")][1]') : sheet
      const b = await rect(surface)
      const css = await surface.evaluate(el => {
        const cs = getComputedStyle(el)
        return [cs.borderTopLeftRadius,cs.borderTopRightRadius,cs.borderBottomRightRadius,cs.borderBottomLeftRadius]
      })
      const cs = [crop(b.x+b.width-280,b.y-24,300,134,'右上'), crop(b.x+b.width-280,b.y+b.height-112,300,134,'右下')]
      await shot('07-' + key, 7, label(skin) + ' · '+viewport.width+'×'+viewport.height,cs,
        '右上 '+css[1]+'，右下 '+css[2]+'。',true,{radii:css,panel:b})
      await page.keyboard.press('Escape')
      await expect(sheet).toHaveCount(0)
    }

    await enter('glass')
    const code = page.getByRole('button', { name:'查看 GlassButton 最小用法' })
    await center(code)
    await page.mouse.move(3,166)
    await settledFrame(page)
    const button = await rect(code)
    const buttonTrace = await observeMotion(code,[null,'svg'])
    const bStart = await buttonTrace.evaluate(t=>t.sample())
    const buttonCrop = [around(button, 390, 104), around(button, 155, 70, '按钮表面')]
    async function buttonFrame(id, name) {
      const now = await buttonTrace.evaluate(t=>t.sample())
      await shot('08-'+id,8,name,buttonCrop,'按钮中心 '+delta(bStart[0],now[0])+
        '，宽 '+round(now[0][2])+'px。',false,{geometry:now})
    }
    await buttonFrame('rest','常态')
    await code.hover()
    await waitFrames(page, 17)
    await buttonFrame('hover','悬停')
    await page.mouse.down()
    await waitFrames(page,8)
    await buttonFrame('press','轻按并保持')
    await page.mouse.move(button.x+button.width/2+42,button.y+button.height/2+6,{steps:8})
    await waitFrames(page,9)
    await buttonFrame('drag','按住横移 42px')
    await page.mouse.up()
    await waitFrames(page,40)
    await buttonFrame('release','松开后')
    motion.button = {columns:['按钮','图标'], ...await buttonTrace.evaluate(t=>t.finish())}
    await buttonTrace.dispose()
    const details = page.getByRole('dialog')
    if (await details.count()) { await page.keyboard.press('Escape'); await expect(details).toHaveCount(0) }
    await code.click()
    await expect(details).toBeVisible()
    await settledFrame(page)
    await expect(page.locator('.eu-suite-code')).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(details).toHaveCount(0)
    await expect(code).toBeFocused()
    assert.deepEqual(errors,[])
    writeFileSync(join(dir,'motion.json'),JSON.stringify(motion)+'\n')
    const result = { ...build, browser:browser.version(), platform:process.platform, dpr:1, records,
      interactions:{ glassCodeOpened:true, glassCodeFocusReturned:true }, pageErrors:errors }
    writeFileSync(join(dir,'capture.json'),JSON.stringify(result,null,2)+'\n')
    console.log(phase,short(result),records.length+' states',new Set(records.map(r=>r.file)).size+' PNGs')
    await context.close()
  } finally { await browser.close() }
}

function html(value) {
  return String(value).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
}
function photo(stage, record, box) {
  const file = stage + '/' + record.file
  const w = 100 * record.viewport.width / box.width
  const x = -100 * box.x / box.width, y = -100 * box.y / box.height
  return '<a class="clip" href="'+html(file)+'" target="_blank" rel="noopener" style="width:'+box.width+'px;aspect-ratio:'+box.width+'/'+box.height+'">'+
    '<img loading="lazy" alt="'+html(record.name+' · '+(box.label || '查看完整视口'))+'" src="'+html(file)+'" style="width:'+w+'%;left:'+x+'%;top:'+y+'%"></a>'
}
function figure(stage, label, record) {
  return '<figure><figcaption>'+html(label)+'</figcaption>' + record.clips.map(box=>
    '<div class="photo">'+photo(stage,record,box)+'</div>').join('') +
    (record.note ? '<p>'+html(record.note)+'</p>' : '')+'</figure>'
}
function report() {
  const stages = ['before', 'after']
  const [before,after] = stages.map(s=>JSON.parse(readFileSync(join(out,s,'capture.json'),'utf8')))
  assert.equal(before.revision, baseline)
  compareBuilds(before,after)
  assert.equal(before.browser, after.browser)
  assert.equal(before.dpr, after.dpr)
  assert.deepEqual(before.records.map(r=>[r.id,r.name,r.viewport]),after.records.map(r=>[r.id,r.name,r.viewport]))
  for (const [i,run] of [before,after].entries()) {
    for (const row of run.records) assert(existsSync(join(out,stages[i],row.file)))
    assert(existsSync(join(out,stages[i],'motion.json')))
  }
  const groups = titles.map((title,index)=>{
    const rows = before.records.map((record,i)=>({before:record,after:after.records[i]})).filter(p=>p.before.group===index+1)
    assert(rows.length > 0)
    const states = rows.map(({before:a,after:b},i)=>
      '<details name="group'+index+'"'+(i===0?' open':'')+'><summary>'+html(a.name)+' <small>'+a.viewport.width+'×'+a.viewport.height+'</small></summary><div class="pair">'+
      figure('before','v6 · '+short(before),a)+figure('after','候选 · '+short(after),b)+'</div></details>').join('')
    const gesture = [1,8].includes(index+1)
    const trace = gesture ? '<p class="links"><a href="before/motion.json">v6 逐帧</a><a href="after/motion.json">候选逐帧</a></p>' : ''
    const replay = gesture ? '<button type="button" data-replay>逐步回看手势</button>' : ''
    return '<section id="annotation-'+(index+1)+'"><h2>'+(index+1)+'. '+html(title)+'</h2>'+replay+states+trace+'</section>'
  })
  const page = [
    '<!doctype html><html lang="zh-CN" class="eu-typography"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>展厅 v6 批注对照</title>',
    '<style>' + reportTypography + ':root{color-scheme:light dark;font:var(--eu-type-body)/1.55 var(--eu-font-ui);--line:light-dark(#d3d6dc,#484c55);--panel:light-dark(#fff,#202329);color:light-dark(#232630,#eef0f4);background:light-dark(#f5f6f8,#141619)}*{box-sizing:border-box}body{margin:auto;max-width:1550px;padding:28px clamp(12px,3vw,44px) 64px}h1{font-size:25px;margin:0 0 6px}h2{font-size:18px;margin:0 0 8px}p,figure{margin:0}main{display:grid;grid-template-columns:minmax(0,1fr);gap:16px;margin-top:22px}section{min-width:0;padding:16px;border:1px solid var(--line);background:var(--panel);border-radius:12px}details{border-top:1px solid var(--line)}summary{cursor:pointer;padding:9px 3px}small{font-size:12px;color:light-dark(#53606e,#bdc4ce)}.pair{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px;padding:3px 0 12px}figure{min-width:0}figcaption{font-weight:600}.photo{margin:4px 0 6px}.clip{position:relative;display:block;overflow:hidden;max-width:100%;background:#202328}.clip img{display:block;position:absolute;height:auto;max-width:none}.links{display:flex;gap:12px;flex-wrap:wrap;margin-top:8px}a{color:inherit}summary:focus-visible,a:focus-visible{outline:2px solid currentColor;outline-offset:2px}@media(max-width:680px){section{padding:10px}.pair{grid-template-columns:minmax(0,1fr)}} </style>',
    '<style>button[data-replay]{font:inherit;color:inherit;background:var(--panel);border:1px solid var(--line);border-radius:6px;padding:5px 10px;margin:0 0 10px;cursor:pointer}button:focus-visible{outline:2px solid currentColor;outline-offset:2px}</style>',
    '<header><h1>展厅 v6 批注对照</h1><p>Windows Chrome '+html(before.browser)+'，DPR 1，深色蓝灰背景。按用户标记的控件复现。两侧使用同一操作、尺寸和浏览器。展开状态可对照局部，点图查看完整视口。</p></header>',
    '<main>'+groups.join('\n')+'</main><p class="links"><a href="before/capture.json">v6 采集记录</a><a href="after/capture.json">候选采集记录</a></p>',
    '<script>for (const button of document.querySelectorAll("[data-replay]")) {',
    '  const section = button.closest("section"), states = [...section.querySelectorAll("details")].slice(0, 5);',
    '  let timer; const stop = () => { clearInterval(timer); timer = null; button.textContent = "逐步回看手势" };',
    '  section.addEventListener("click", event => { if (event.target.closest("summary")) stop() });',
    '  button.onclick = () => { if (timer) return stop(); let i = 0; states[i].open = true; button.textContent = "停止回看";',
    '    timer = setInterval(() => { if (++i >= states.length) return stop(); states[i].open = true }, 700) };',
    '} </script></html>',
  ]
  writeFileSync(join(out,'index.html'),page.join('\n'))
}
async function verify() {
  const runs = ['before', 'after'].map(s=>JSON.parse(readFileSync(join(out,s,'capture.json'),'utf8')))
  const browser = await chromium.launch({ executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH })
  try {
    const context = await browser.newContext({ ...captureOptions, offline: true, viewport: desktop })
    const page = await context.newPage()
    const errors = [], network = []
    page.on('pageerror', error => errors.push(error.message))
    page.on('request', req => { if (/^https?:/.test(req.url())) network.push(req.url()) })
    await page.goto(pathToFileURL(join(out,'index.html')).href)
    const sections = page.locator('main > section')
    await expect(sections).toHaveCount(titles.length)
    let decoded = 0, opened = 0, states = 0
    for (const [group,section] of (await sections.all()).entries()) {
      const rows = runs[1].records.filter(r=>r.group===group+1)
      const disclosures = section.locator('details')
      await expect(disclosures).toHaveCount(rows.length)
      for (const [i,box] of (await disclosures.all()).entries()) {
        if (await box.getAttribute('open') === null) await box.locator('summary').click()
        const record = rows[i]
        decoded += await box.locator('img').evaluateAll(async (images, original) => {
          await Promise.all(images.map(image=>image.decode()))
          for (const image of images) {
            const crop = image.parentElement.getBoundingClientRect()
            if (image.naturalWidth !== original.width || image.naturalHeight !== original.height ||
                crop.width < 1 || crop.height < 1) throw Error('Incorrect source dimensions or empty crop')
          }
          return images.length
        }, record.viewport)
        if (i === 0) {
          const link = box.locator('figure').last().locator('a.clip').first()
          const expected = await link.evaluate(a=>a.href)
          const tab = context.waitForEvent('page')
          await link.click()
          const original = await tab
          await original.waitForURL(expected)
          await original.waitForLoadState('load')
          assert.equal(await original.evaluate(()=>document.contentType), 'image/png')
          await original.locator('img').evaluate(el=>el.decode())
          await original.close()
          opened++
        }
        states++
      }
    }
    const links = await page.locator('.links a').evaluateAll(nodes=>nodes.map(el=>el.href))
    for (const link of links) assert(existsSync(fileURLToPath(link)))
    for (const group of [1,8]) {
      const section = sections.nth(group-1)
      await section.getByRole('button',{name:'逐步回看手势'}).click()
      await expect(section.locator('details').nth(4)).toHaveJSProperty('open',true)
      await expect(section.getByRole('button',{name:'逐步回看手势'})).toBeVisible()
    }
    for (const width of [320,1027]) {
      await page.setViewportSize({width, height:700})
      assert(await page.evaluate(()=>document.documentElement.scrollWidth <= innerWidth))
    }
    assert.deepEqual(errors,[])
    assert.deepEqual(network,[])
    const result = { versions:runs.map(run=>run.revision), browser:browser.version(), offline:true, states,
      imageDecodes:decoded, originalsOpened:opened, localDataLinks:links.length, gestureReplays:[1,8],
      widths:[320,1027], remoteRequests:0, pageErrors:0 }
    writeFileSync(join(out,'offline-check.json'),JSON.stringify(result,null,2)+'\n')
    console.log(JSON.stringify(result))
    await context.close()
  } finally { await browser.close() }
}

if (phase === 'report') report()
else if (phase === 'verify') await verify()
else await capture()
