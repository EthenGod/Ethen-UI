import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { chromium, expect } from '@playwright/test'
import { settledFrame } from './design-screenshot.mjs'

const baseline = '7a90699c062d2113bfe0d4714431c788de72d099'
const root = resolve('artifacts/component-polish')
const windows = { wide: { width:1280, height:900 }, narrow: { width:320, height:700 } }
const scenes = {
  'default-selection':'默认 · 开关与复选框',
  'default-success':'默认 · 成功反馈', 'default-warning':'默认 · 提醒反馈', 'default-danger':'默认 · 错误反馈',
  'default-slider':'默认 · 水平滑块',
  'default-modal':'默认 · 弹窗入口', 'default-popover':'默认 · 提示与浮层入口',
  'default-sheet':'默认 · 版面设置抽屉',
  'glass-fields':'玻璃 · 编辑与只读', 'glass-error':'玻璃 · 空标题与错误提示',
  'glass-select':'玻璃 · 下拉选择与辅助说明',
  'glass-dialog':'玻璃 · 新建项目弹窗', 'glass-dialog-trigger':'玻璃 · 关闭弹窗后回焦',
  'glass-sheet':'玻璃 · 偏好设置抽屉', 'glass-sheet-trigger':'玻璃 · 关闭抽屉后回焦',
  'glass-review':'玻璃 · 独立表单示例',
}
const modes = ['light','dark']
const hash = bytes => createHash('sha256').update(bytes).digest('hex')
const fileName = (id, size, mode) => id + '-' + size + '-' + mode + '.png'
const [action, url, expectedRevision, sourceRoot = '.'] = process.argv.slice(2)

async function checkBuild(origin, source, browser) {
  const options = ['-c', 'safe.directory=' + source.replaceAll('\\','/'), '-C', source, 'rev-parse', '--verify']
  const revision = ref => execFileSync('git', [...options, ref + '^{commit}'], { encoding:'utf8' }).trim()
  assert.equal(revision(expectedRevision), revision('HEAD'), 'The checked-out build must match the requested revision')
  const entries = {}
  const probe = await browser.newPage()
  try {
    for (const file of ['index.html','review/index.html']) {
      const response = await probe.goto(new URL(file, origin).href)
      assert.equal(response.status(), 200)
      entries[file] = hash(await response.body())
      assert.equal(entries[file], hash(readFileSync(join(source,'out',file))), 'The served build differs from out/' + file)
    }
  } finally { await probe.close() }
  return { revision:revision('HEAD'), entries }
}

async function capture(phase) {
  assert(url && expectedRevision, 'Usage: node scripts/design-component-polish.mjs before|after URL COMMIT [BUILD_CHECKOUT]')
  const origin = new URL(url)
  const source = resolve(sourceRoot)
  const dir = join(root, phase)
  mkdirSync(dir, { recursive:true })
  const browser = await chromium.launch({ executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH,
    ignoreDefaultArgs:['--hide-scrollbars'] })
  const shots = {}, errors = []
  try {
    const build = await checkBuild(origin, source, browser)
    if (phase === 'before') assert.equal(build.revision, baseline)
    else assert.notEqual(build.revision, baseline)
    for (const [size, viewport] of Object.entries(windows)) for (const mode of modes) {
      const context = await browser.newContext({ viewport, deviceScaleFactor:1, colorScheme:mode, hasTouch:size === 'narrow' })
      try {
        const page = await context.newPage()
        page.on('pageerror', error => errors.push(error.message))
        const card = id => page.locator('[data-component="' + id + '"]')
        const stage = id => card(id).locator('.eu-suite-stage')
        const sheetCrop = () => size === 'narrow' ? { x:0, y:0, ...viewport }
          : { x:viewport.width-560, y:0, width:560, height:viewport.height }
        async function shot(id, element, crop) {
          await page.mouse.move(1, 1)
          if (!crop) await element.evaluate(node => node.scrollIntoView({ block:'center', behavior:'instant' }))
          await settledFrame(page)
          const clip = crop && await crop()
          if (clip) {
            const box = await element.boundingBox()
            assert(box && box.x >= clip.x-1 && box.y >= clip.y-1 &&
              box.x+box.width <= clip.x+clip.width+1 && box.y+box.height <= clip.y+clip.height+1, id + ' is clipped')
          }
          const bytes = clip ? await page.screenshot({ clip, caret:'hide' })
            : await element.screenshot({ caret:'hide' })
          const file = fileName(id, size, mode)
          writeFileSync(join(dir, file), bytes)
          shots[file] = { width:bytes.readUInt32BE(16), height:bytes.readUInt32BE(20), sha256:hash(bytes) }
        }
        async function gallery(library) {
          await page.goto(new URL('?mode=' + mode + '#' + library, origin).href)
          await expect(card(library === 'default' ? 'selection' : 'glass-fields')).toBeAttached()
          await expect(page.locator('.eu-suite-root')).toHaveAttribute('data-eu-mode', mode)
        }
        await gallery('default')
        await expect(card('selection').getByRole('switch', { name:'自动同步' })).toBeDisabled()
        await shot('default-selection', stage('selection'))
        for (const [tone, label] of [['success','成功'],['warning','提醒'],['danger','错误']]) {
          await card('feedback').getByRole('button', { name:label, exact:true }).click()
          await expect(card('feedback').locator('.eu-notice')).toHaveAttribute('data-tone', tone)
          await shot('default-' + tone, stage('feedback'))
        }
        for (const id of ['slider','modal','popover']) await shot('default-' + id, stage(id))
        const layoutTrigger = page.getByRole('button', { name:'版面设置', exact:true })
        await layoutTrigger.click()
        const layoutSheet = page.getByRole('dialog', { name:'版面设置' })
        await expect(layoutSheet).toBeVisible()
        await shot('default-sheet', layoutSheet, sheetCrop)
        await page.keyboard.press('Escape')
        await expect(layoutSheet).toHaveCount(0)
        await expect(layoutTrigger).toBeFocused()
        await gallery('glass')
        const field = card('glass-fields').getByRole('textbox', { name:'项目名称' })
        await expect(card('glass-fields').getByRole('textbox', { name:'工作空间' })).toHaveAttribute('readonly', '')
        await shot('glass-fields', stage('glass-fields'))
        await field.fill('')
        await expect(field).toHaveAttribute('aria-invalid', 'true')
        await shot('glass-error', stage('glass-fields'))
        await shot('glass-select', stage('glass-select'))
        for (const [id, label] of [['glass-dialog','新建项目'],['glass-sheet','打开侧边面板']]) {
          const trigger = stage(id).getByRole('button', { name:label, exact:true })
          await stage(id).evaluate(node => node.scrollIntoView({ block:'center', behavior:'instant' }))
          await trigger.click()
          const panel = page.getByRole('dialog')
          await expect(panel).toBeVisible()
          // Fixed viewport crops include the header, close target and all four sheet edges.
          const crop = () => {
            if (size === 'narrow') return { x:0, y:0, ...viewport }
            if (id === 'glass-sheet') return sheetCrop()
            return { x:Math.floor((viewport.width-560)/2), y:Math.floor((viewport.height-440)/2), width:560, height:440 }
          }
          await shot(id, panel, crop)
          await page.keyboard.press('Escape')
          await expect(panel).toHaveCount(0)
          await expect(trigger).toBeFocused()
          await shot(id + '-trigger', stage(id))
        }
        await page.goto(new URL('review/?case=glass&mode=' + mode, origin).href)
        const form = page.locator('.eu-review-glass .eu-review-frame')
        await expect(form.getByRole('textbox', { name:'锁定字段' })).toBeDisabled()
        await form.evaluate(node => node.scrollIntoView({ block:'start', behavior:'instant' }))
        await shot('glass-review', form, async () => {
          const box = await form.boundingBox()
          return { x:Math.floor(box.x-12), y:Math.floor(Math.max(0, box.y-12)), width:Math.floor(box.width)+24, height:640 }
        })
      } finally { await context.close() }
      console.log(phase, size, mode, Object.keys(shots).length)
    }
    assert.deepEqual(errors, [])
    assert.deepEqual(await checkBuild(origin, source, browser), build, 'The preview changed during capture')
    assert.equal(Object.keys(shots).length, Object.keys(scenes).length * 4)
    writeFileSync(join(dir, 'capture.json'), JSON.stringify({ ...build, browser:browser.version(), windows, shots }, null, 2) + '\n')
  } finally { await browser.close() }
}

function report() {
  const out = resolve('out/component-polish')
  const read = phase => JSON.parse(readFileSync(join(root, phase, 'capture.json'), 'utf8'))
  const records = { before:read('before'), after:read('after') }
  assert.equal(records.before.revision, baseline)
  assert.match(records.after.revision, /^[a-f0-9]{40}$/)
  assert.notEqual(records.after.revision, baseline)
  assert.equal(records.before.browser, records.after.browser, 'Use the same browser for both captures')
  for (const [phase, record] of Object.entries(records)) {
    assert.deepEqual(record.windows, windows)
    assert.equal(Object.keys(record.shots).length, Object.keys(scenes).length * 4)
    mkdirSync(join(out,phase), { recursive:true })
    for (const scene of Object.keys(scenes)) for (const size of Object.keys(windows)) for (const mode of modes) {
      const file = fileName(scene, size, mode)
      const png = readFileSync(join(root,phase,file))
      const { width, height, sha256 } = record.shots[file]
      assert.deepEqual([png.readUInt32BE(16),png.readUInt32BE(20),hash(png)], [width,height,sha256], file)
      assert.equal(width, records.before.shots[file].width, file)
      assert.equal(height, records.before.shots[file].height, file)
      writeFileSync(join(out,phase,file), png)
    }
  }
  const options = Object.entries(scenes).map(([id, name]) => '<option value="' + id + '">' + name + '</option>').join('')
  const views = Object.entries(windows).flatMap(([size, v]) => modes.map(mode =>
    '<option value="' + size + '-' + mode + '">' + v.width + ' × ' + v.height + ' · ' + (mode === 'dark' ? '深色' : '浅色') + '</option>')).join('')
  const captions = Object.entries(records).map(([phase,r]) => '<figure><figcaption>' + (phase === 'before' ? '修改前' : '修改后') +
    ' · ' + r.revision.slice(0,7) + '</figcaption><a id="' + phase + '"><img alt=""></a></figure>').join('')
  const html = `<!doctype html><html lang="zh-Hans"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>组件细节对照 · Ethen UI</title><style>
*{box-sizing:border-box}html{color-scheme:light dark}body{margin:0;background:Canvas;color:CanvasText;font:14px/1.55 "Segoe UI","Microsoft YaHei UI",sans-serif}
main{max-width:1360px;padding:18px clamp(12px,3vw,38px) 40px;margin:auto}h1{font-size:28px;margin:10px 0}a{color:LinkText;text-underline-offset:3px}
nav,.filters{display:flex;gap:8px 18px;flex-wrap:wrap}label{min-width:0;max-width:100%;font-weight:600}select{display:block;font:inherit;padding:5px;max-width:100%}
.pair{display:flex;align-items:flex-start;gap:16px}figure{margin:16px 0;min-width:0;max-width:calc(50% - 8px)}
figcaption{font-weight:600;margin-bottom:4px}img{display:block;max-width:100%;height:auto;outline:1px solid color-mix(in srgb,CanvasText 22%,Canvas)}
@media(max-width:640px){.pair{display:block}figure{max-width:100%}.filters{display:grid;grid-template-columns:minmax(0,1fr)}select{width:100%}}
</style><main><nav><a id="gallery">试用当前风格</a></nav><h1>组件细节对照</h1>
<div class="filters"><label>组件和状态<select id="scene">${options}</select></label><label>拍摄窗口<select id="view">${views}</select></label></div>
<div class="pair">${captions}</div></main><script>
const scene=document.getElementById('scene'), view=document.getElementById('view')
function render(){
 const [id,mode]=location.hash.slice(1).split('/')
 scene.value=Array.from(scene.options).some(o=>o.value===id)?id:scene.options[0].value
 view.value=Array.from(view.options).some(o=>o.value===mode)?mode:view.options[0].value
 const file=scene.value+'-'+view.value+'.png'
 for(const phase of ['before','after']){
  const a=document.getElementById(phase)
  a.href=phase+'/'+file; a.firstElementChild.src=a.href
  a.firstElementChild.alt=scene.selectedOptions[0].textContent+' · '+view.selectedOptions[0].textContent+(phase==='before'?' · 修改前':' · 修改后')
 }
 const library=scene.value.startsWith('glass-')?'glass':'default', color=view.value.split('-')[1]
 const gallery=document.getElementById('gallery'), online=location.protocol!=='file:'
 const review=online&&scene.value==='glass-review'
 gallery.textContent=review?'试用独立表单':'试用当前风格'
 gallery.href=review?'../review/?case=glass&mode='+color:(online?'../':'../../out/Ethen-UI-Preview.html')+'?mode='+color+'#'+library
}
for(const select of [scene,view])select.addEventListener('change',()=>{location.hash=scene.value+'/'+view.value})
addEventListener('hashchange',render);render()
</script></html>`
  for (const directory of [root,out]) writeFileSync(join(directory,'index.html'), html)
  console.log(Object.keys(records.after.shots).length, 'verified pairs')
}

if (action === 'before' || action === 'after') await capture(action)
else if (action === 'report') report()
else throw new Error('Expected before, after, or report')
