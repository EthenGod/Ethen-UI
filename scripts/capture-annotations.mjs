// node scripts/capture-annotations.mjs before|after URL SOURCE_CHECKOUT REVISION [EVIDENCE]
// node scripts/capture-annotations.mjs report [EVIDENCE]
// SOURCE_CHECKOUT must contain the recorded production build. Never modify the photographed page.
import { reportTypography } from './design-typography.mjs'
import assert from 'node:assert/strict'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { chromium, expect } from '@playwright/test'
import { captureBuild, captureLabel, compareBuilds } from './design-capture-build.mjs'
import { captureOptions, settledFrame } from './design-screenshot.mjs'

const [phase, url, source, revision, folder] = process.argv.slice(2)
const evidence = resolve((phase === 'report' ? url : folder) || 'artifacts/annotations/pairs')
const desktop = { width: 1027, height: 1180 }
const narrow = { width: 320, height: 700 }
const groups = [
  '默认风格选择器', '正文字号菜单', '设计、开发与只读复选框', '文档标题输入框', '可调整分栏',
  '阅读区说明与反馈', '玻璃输入框的按压与拖动', '玻璃标题栏', '玻璃表面边缘',
]
const round = n => Math.round(n * 100) / 100

function cropAround(box, width, height, viewport, center) {
  const clip = { width: Math.min(width, viewport.width), height: Math.min(height, viewport.height) }
  const cx = center?.x ?? box.x + box.width / 2
  const cy = center?.y ?? box.y + box.height / 2
  clip.x = Math.max(0, Math.min(Math.round(cx - clip.width / 2), viewport.width - clip.width))
  clip.y = Math.max(0, Math.min(Math.round(cy - clip.height / 2), viewport.height - clip.height))
  return clip
}

async function frames(page, count) {
  await page.evaluate(async count => {
    for (let i = 0; i < count; i++) await new Promise(resolve => requestAnimationFrame(resolve))
  }, count)
}

async function centered(locator) {
  await locator.evaluate(node => node.scrollIntoView({ behavior: 'instant', block: 'center' }))
}

async function tabTo(page, locator) {
  for (let i = 0; i < 12; i++) {
    if (await locator.evaluate(node => node === document.activeElement)) return
    await page.keyboard.press('Tab')
  }
  throw Error('Tab did not reach the intended control')
}

async function capture() {
  assert(['before','after'].includes(phase) && url && source && revision, 'Specify before|after URL SOURCE_CHECKOUT REVISION')
  const dir = join(evidence, phase)
  mkdirSync(dir, { recursive: true })
  const browser = await chromium.launch({ executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH || undefined })
  try {
    const build = await captureBuild(browser, url, source, ['index.html'], revision)
    assert.equal(build.revision, revision, 'Use the full commit ID of a recorded production build')
    if (phase === 'before') assert.equal(build.revision, '1323bb5279e89bb7fca123611d937f641de873f2', 'Expected the deployed v5 build')
    const context = await browser.newContext({ ...captureOptions, viewport: desktop, colorScheme: 'dark' })
    const page = await context.newPage()
    const errors = []
    page.on('pageerror', e => errors.push(e.message))
    page.setDefaultTimeout(9000)
    const records = []
    async function enter(library, mode = 'dark', scene = 'ribbon') {
      const href = new URL(url)
      href.search = new URLSearchParams({ mode, scene })
      href.hash = library
      // A same-document navigation can retain selection, focus and gallery settings.
      await page.goto('about:blank')
      await page.goto(href.href)
      const root = page.locator('.eu-suite-root')
      await expect(root).toHaveAttribute('data-library', library)
      await expect(root).toHaveAttribute('data-eu-mode', mode)
      await expect(root).toHaveAttribute('data-scene', scene)
      await expect(page.getByRole('textbox', { name: '文档标题' })).toBeVisible()
      await page.locator('.eu-reading-proof img').evaluate(img => img.decode())
      await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }))
      await expect.poll(() => page.evaluate(() => scrollY)).toBe(0)
      await page.mouse.move(3, 140)
      await settledFrame(page)
    }
    async function shot(key, state, anchor, width, height, { center, note = '', optics = false, moving = false } = {}) {
      if (!moving) await settledFrame(page)
      const viewport = page.viewportSize()
      const b = await anchor.boundingBox()
      assert(b && b.width > 0 && b.height > 0, 'Missing target: ' + key)
      assert(b.y >= -1 && b.y + b.height <= viewport.height + 1, 'Target outside the viewport: ' + key)
      const box = Object.fromEntries(Object.entries(b).map(([k,v]) => [k,round(v)]))
      const clip = cropAround(box, width, height, viewport, center?.(box))
      const file = key + '.png'
      await page.screenshot({ path: join(dir,file), scale:'css', caret:'hide', animations:'allow' })
      const detail = optics ? cropAround(box, 320, 116, viewport, { x: box.x + 116, y: box.y + 28 }) : undefined
      records.push({ key, group: Number(key.slice(0,2)), state, file, viewport, box, clip, detail, note, scrollY: Math.round(await page.evaluate(()=>scrollY)) })
    }

    const reading = page.locator('.eu-reading-controls')
    const title = page.getByRole('textbox', { name: '文档标题' })
    const styles = page.getByRole('navigation',{ name:'组件库风格' })
    const selected = styles.getByRole('radio',{ name:'默认风格' })
    const picker = reading.getByRole('button',{ name:/正文字号/ })
    const selection = page.locator('[data-component="selection"]')
    const split = page.getByRole('separator', { name:'调整演示分栏宽度' })
    const readingActions = reading.locator('.eu-reading-actions')
    const spread = page.locator('.eu-reading-spread')
    const header = page.locator('.eu-suite-header')
    const readingNote = () => reading.evaluate(root => {
      const status = root.querySelector('[role="status"]')
      if (!status) return '无状态文案'
      const rect = status.getBoundingClientRect()
      const cs = getComputedStyle(status)
      const message = status.textContent.trim()
      if (!message) return '无常驻可见说明。'
      if (rect.width <= 2 || rect.height <= 2 || cs.clipPath !== 'none') return '无障碍状态消息「' + message + '」。'
      return '可见状态文案「' + message + '」。'
    })

    await enter('default')
    await shot('01-rest','常态 · 默认已选',styles,430,90)
    await tabTo(page,selected)
    await shot('01-focus','键盘 Tab 聚焦',styles,430,90)
    await picker.click()
    const list = page.getByRole('listbox')
    const firstOption = page.getByRole('option',{name:/小号/})
    await firstOption.hover()
    await settledFrame(page)
    const menu = list.locator('xpath=ancestor-or-self::*[contains(@class,"popover")][1]')
    const panel = await menu.count() ? menu : list
    const popup = await panel.boundingBox()
    const row = await firstOption.boundingBox()
    const chosen = await list.getByRole('option',{selected:true}).innerText()
    await shot('02-list','菜单展开 · 鼠标在小号上',list,470,246,{note:'弹层 '+Math.round(popup.height)+'px，首项 '+Math.round(row.height)+'px。已选 '+chosen.trim()+'。'})
    await firstOption.click()
    await expect(list).toHaveCount(0)
    await picker.click()
    await expect(list.getByRole('option', { name: /小号/, selected: true })).toBeVisible()
    await page.mouse.move(3, 140)
    await shot('02-small','选择小号 · 重新打开',list,470,246)
    await page.keyboard.press('Escape')
    await expect(list).toHaveCount(0)

    await centered(selection)
    await page.mouse.move(3,140)
    const middleLabel = selection.getByText('开发',{exact:true})
    await shot('03-rest','常态 · 设计已选、只读禁用',middleLabel,500,160)
    await middleLabel.locator('..').locator('.checkbox__control').click()
    await page.mouse.move(3,140)
    await expect(selection.getByRole('checkbox',{name:'开发'})).toBeChecked()
    await shot('03-toggle','点击开发后',middleLabel,500,160)

    await enter('default')
    await shot('04-rest','未聚焦',title,420,116)
    const restBox = await title.boundingBox()
    await picker.focus()
    await page.keyboard.press('Shift+Tab')
    await expect(title).toBeFocused()
    const focusBox = await title.boundingBox()
    const same = Object.keys(restBox).every(k=>Math.abs(restBox[k]-focusBox[k])<.1)
    await shot('04-focus','键盘聚焦',title,420,116,{note:'输入框边界 '+round(focusBox.width)+'×'+round(focusBox.height)+'px，聚焦前后'+(same?'位置及尺寸一致':'有尺寸或位置变化')+'。'})

    await centered(split)
    await page.mouse.move(3,140)
    await shot('05-rest','鼠标离开分隔线',split,356,216)
    await split.hover()
    await shot('05-hover','鼠标进入分隔线',split,356,216)
    const handle = await split.boundingBox()
    await page.mouse.down()
    await page.mouse.move(handle.x + handle.width / 2 + 28, handle.y + handle.height / 2, { steps: 6 })
    await shot('05-drag','拖动 28px · 仍按住',split,356,216)
    await page.mouse.up()
    await page.mouse.move(3,140)
    await split.focus()
    const beforeArrow = await split.boundingBox()
    await page.keyboard.press('ArrowRight')
    await expect(split).toBeFocused()
    await expect.poll(async () => (await split.boundingBox()).x).toBeGreaterThan(beforeArrow.x + 1)
    await shot('05-focus','键盘向右调节后',split,356,216)

    await enter('default')
    const summaryCenter = b => ({x:b.x+b.width/2, y:b.y+b.height+11})
    await shot('06-rest','首次进入',readingActions,416,128,{center:summaryCenter,note:await readingNote()})
    await reading.getByRole('button',{name:'版面设置'}).click()
    const sheet = page.getByRole('dialog',{name:'版面设置'})
    const captionToggle = sheet.getByRole('switch',{name:'显示图片署名'})
    await sheet.getByText('显示图片署名',{exact:true}).click()
    await expect(captionToggle).not.toBeChecked()
    await sheet.getByRole('button',{name:'应用排版'}).click()
    await expect(sheet).toHaveCount(0)
    await shot('06-applied','关闭图注并应用',readingActions,416,128,{center:summaryCenter,note:await readingNote()})

    await enter('glass')
    const origin = await title.boundingBox()
    const trace = await title.evaluateHandle(el => {
      const outer = el.closest('.eu-reading-spread')
      const start = performance.now()
      const events = []
      const samples = []
      let raf
      function box(node) {
        const rect = node.getBoundingClientRect()
        return [rect.x, rect.y, rect.width, rect.height].map(value => Math.round(value * 100) / 100)
      }
      function sample() {
        samples.push([Math.round(performance.now() - start), ...box(el), ...box(outer)])
        raf = requestAnimationFrame(sample)
      }
      function log(event) {
        events.push({ type: event.type, ms: Math.round(performance.now() - start), x: event.clientX, y: event.clientY })
      }
      const types = ['pointerdown', 'pointermove', 'pointerup', 'pointercancel']
      for (const type of types) document.addEventListener(type, log, true)
      sample()
      return {
        finish() {
          cancelAnimationFrame(raf)
          for (const type of types) document.removeEventListener(type, log, true)
          return { events, samples, selection: [el.selectionStart, el.selectionEnd] }
        },
      }
    })
    const stableCrop = () => ({ x:origin.x+origin.width/2, y:origin.y+origin.height/2 })
    async function gestureFrame(key, state) {
      const box = await title.boundingBox()
      const dx = round(box.x + box.width / 2 - origin.x - origin.width / 2)
      const dy = round(box.y + box.height / 2 - origin.y - origin.height / 2)
      await shot(key, state, title, 436, 118, {
        center: stableCrop, moving: true, note: '中心位移 ' + dx + ' / ' + dy + 'px，宽 ' + round(box.width) + 'px。',
      })
    }
    await gestureFrame('07-rest','按下前')
    const x=origin.x+15, y=origin.y+origin.height/2
    await page.mouse.move(x,y)
    await page.mouse.down()
    await frames(page,8)
    await gestureFrame('07-press','按住')
    await page.mouse.move(x+46,y+7,{steps:6})
    await frames(page,9)
    await gestureFrame('07-drag','向右拖选 46px')
    await page.mouse.up()
    await frames(page,45)
    await gestureFrame('07-release','松开回弹后')
    const gesture=await trace.evaluate(handle=>handle.finish())
    await trace.dispose()
    assert(gesture.selection[1] > gesture.selection[0], 'Native input drag selection was lost')
    writeFileSync(join(dir,'gesture.json'),JSON.stringify({columns:['ms','inputX','inputY','inputWidth','inputHeight','surfaceX','surfaceY','surfaceWidth','surfaceHeight'],...gesture})+'\n')

    await enter('glass')
    await shot('08-rest','宽窗 · 页首',header,1027,124)
    await page.evaluate(()=>window.scrollTo({top:600,behavior:'instant'}))
    await shot('08-scroll','宽窗 · 下滚 600px',header,1027,124)
    await page.setViewportSize(narrow)
    await enter('glass')
    await shot('08-narrow','320×700 · 页首',header,320,178)
    await page.setViewportSize(desktop)

    const sceneNames={ribbon:'蓝灰',blue:'海蓝',neutral:'银灰'}
    for(const mode of ['dark','light']) for(const [scene,label] of Object.entries(sceneNames)){
      await enter('glass',mode,scene)
      await shot('09-'+mode+'-'+scene,(mode==='dark'?'深色':'浅色')+' · '+label,spread,1027,460,{optics:true})
    }

    assert.deepEqual(errors,[])
    const metadata={ ...build, browser:browser.version(), platform:process.platform, dpr:1, locale:'zh-CN', records }
    writeFileSync(join(dir,'capture.json'),JSON.stringify(metadata,null,2)+'\n')
    console.log(phase,records.length+' screenshots',captureLabel(metadata))
    await context.close()
  } finally { await browser.close() }
}

function report() {
  const read = stage => JSON.parse(readFileSync(join(evidence,stage,'capture.json'),'utf8'))
  const before = read('before'), after = read('after')
  compareBuilds(before,after)
  assert.equal(before.browser,after.browser)
  assert.equal(before.platform,after.platform)
  assert.deepEqual(before.records.map(r=>[r.key,r.viewport]),after.records.map(r=>[r.key,r.viewport]))
  for (const [stage,run] of Object.entries({before,after})) {
    for (const record of run.records) assert(existsSync(join(evidence,stage,record.file)),record.file)
  }
  const data={names:groups,labels:['线上 v5 · '+captureLabel(before),'候选 · '+captureLabel(after)],runs:[before.records,after.records]}
  const html=readableReport(data,before.browser)
  writeFileSync(join(evidence,'index.html'),html)
  console.log('Wrote '+join(evidence,'index.html'))
}

// Build the report with no server requests so it also opens from a file URL.
function readableReport(data, browser) {
  const material = [
    ['边缘对照', 'rim-comparison.png'], ['折射参照', 'refraction-proof.png'], ['材质检查数据', 'checks.json'],
    ['进入中间帧', 'transitions/enter-middle.jpg'], ['退出中间帧', 'transitions/exit-middle.jpg'],
  ]
  const optics = material.filter(([, name]) => existsSync(join(evidence, '..', 'material', name)))
  const serialized = JSON.stringify({ ...data, optics }).replaceAll('<', '\\u003c')
  return `<!doctype html>
<html lang="zh-CN" class="eu-typography">
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>展厅批注对照 · Ethen UI</title>
<style>
${reportTypography}
  :root {
    color-scheme: light dark;
    font:var(--eu-type-body)/1.6 var(--eu-font-ui);
    color: light-dark(#22262d, #eef1f5);
    background: light-dark(#f5f6f8, #141619);
    --line: light-dark(#cfd3da, #3e454e);
    --card: light-dark(white, #202328);
    --muted: light-dark(#505965, #bac0c8);
  }
  * { box-sizing: border-box }
  body { margin: 0 auto; padding: 28px clamp(12px, 3vw, 48px) 64px; max-width: 1600px }
  h1 { font-size: 26px; margin: 0 0 8px }
  h2 { font-size: 18px; margin: 0 }
  p, figure { margin: 0 }
  header p, figcaption, .links { color: var(--muted) }
  main { display: grid; gap: 20px; margin: 20px 0 }
  section { padding: clamp(14px, 2vw, 26px); border: 1px solid var(--line); border-radius: 16px; background: var(--card) }
  .heading, .controls, .links { display: flex; align-items: center; flex-wrap: wrap; gap: 8px }
  .heading { justify-content: space-between; margin-bottom: 14px }
  select, button { font: inherit; color: inherit; background: var(--card); border: 1px solid var(--line); border-radius: 7px; padding: 5px 9px; min-height: 38px; max-width: 100% }
  button { cursor: pointer }
  a { color: inherit; text-underline-offset: .2em }
  :is(a, button, select):focus-visible { outline: 2px solid currentColor; outline-offset: 3px }
  .pair { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 14px }
  .stage { font-weight: 600; margin-bottom: 6px }
  .clip { display: block; position: relative; overflow: hidden; background: #202328; max-width: 100%; margin: 0 auto }
  .clip img { position: absolute; max-width: none; height: auto; display: block }
  .detail { margin-top: 8px; max-width: min(100%, 320px) }
  .links, figcaption { font-size: 13px; margin-top: 7px }
  .links { column-gap: 12px }
  @media (max-width: 680px) {
    main, .pair { grid-template-columns: minmax(0, 1fr) }
    section, figure { min-width: 0 }
    .heading { align-items: flex-start }
    h1 { font-size: 23px }
    section { padding: 12px }
  }
</style>
<header>
  <h1>展厅批注对照</h1>
  <p>按九处批注在 Windows Chrome BROWSER_VERSION 同机复现。两侧使用 100% 缩放和相同操作，主视口为 1027×1180。窄窗另标尺寸。v5 取自原展厅冻结的发布资源。点图可看完整视口。</p>
</header>
<main></main>
<script type="application/json" id="captures">CAPTURE_JSON</script>
<script>
  const data = JSON.parse(document.getElementById('captures').textContent)
  const main = document.querySelector('main')

  function element(tag, text = '', cls = '') {
    const el = document.createElement(tag)
    if (text) el.textContent = text
    if (cls) el.className = cls
    return el
  }

  function picture(record, rect, stage, detail = false) {
    const link = element('a', '', detail ? 'clip detail' : 'clip')
    const image = element('img')
    link.href = stage + '/' + record.file
    link.target = '_blank'
    link.rel = 'noopener'
    link.style.aspectRatio = rect.width + '/' + rect.height
    link.style.width = rect.width + 'px'
    image.src = link.href
    image.alt = record.state + (detail ? '，左上缘细节，查看完整视口' : '，查看完整视口')
    image.style.width = 100 * record.viewport.width / rect.width + '%'
    image.style.left = -100 * rect.x / rect.width + '%'
    image.style.top = -100 * rect.y / rect.height + '%'
    link.append(image)
    return link
  }

  function figure(record, index) {
    const stage = index === 0 ? 'before' : 'after'
    const fig = element('figure')
    fig.append(element('p', data.labels[index], 'stage'), picture(record, record.clip, stage))
    if (record.detail) fig.append(picture(record, record.detail, stage, true))
    if (record.note) fig.append(element('figcaption', record.note))
    return fig
  }

  function attachReplay(controls, selector, draw) {
    const button = element('button', '播放四步')
    let timer
    function stop() {
      clearInterval(timer)
      timer = null
      button.textContent = '播放四步'
    }
    button.onclick = () => {
      if (timer) return stop()
      selector.selectedIndex = 0
      draw()
      button.textContent = '暂停'
      timer = setInterval(() => {
        if (selector.selectedIndex + 1 === selector.length) return stop()
        selector.selectedIndex++
        draw()
      }, 700)
    }
    selector.addEventListener('change', stop)
    controls.append(button)
  }

  function links(items) {
    const row = element('p', '', 'links')
    for (const [label, href] of items) {
      const link = element('a', label)
      link.href = href
      row.append(link)
    }
    return row
  }

  data.names.forEach((title, idx) => {
    const group = idx + 1
    const runs = data.runs.map(records => records.filter(r => r.group === group))
    const section = element('section')
    section.id = 'annotation-' + group
    const heading = element('div', '', 'heading')
    const controls = element('div', '', 'controls')
    const selector = element('select')
    selector.setAttribute('aria-label', title + '对照状态')
    for (const record of runs[0]) selector.add(new Option(record.state, record.key))
    controls.append(selector)
    heading.append(element('h2', group + '. ' + title), controls)
    const pair = element('div', '', 'pair')
    const draw = () => pair.replaceChildren(...runs.map((records, i) => figure(records[selector.selectedIndex], i)))
    selector.addEventListener('change', draw)
    section.append(heading, pair)
    if (group === 7) {
      attachReplay(controls, selector, draw)
      section.append(links(data.labels.map((name, i) => [name + ' 逐帧几何记录', (i === 0 ? 'before' : 'after') + '/gesture.json'])))
    }
    if (group === 9 && data.optics.length) section.append(links(data.optics.map(([name, file]) => [name, '../material/' + file])))
    main.append(section)
    draw()
  })
</script>
</html>`.replace('BROWSER_VERSION', browser).replace('CAPTURE_JSON', () => serialized)
}

if (phase === 'report') report()
else await capture()
