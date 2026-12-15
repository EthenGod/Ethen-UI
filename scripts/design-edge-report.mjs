import { reportTypography } from './design-typography.mjs'
import assert from 'node:assert/strict'
import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { captureLabel, compareBuilds } from './design-capture-build.mjs'

const root = resolve(process.argv[2] || 'artifacts/scrollbar-review')
const output = resolve(process.argv[3] || 'out/scrollbar-review')
const read = phase => JSON.parse(readFileSync(join(root, phase, 'measurements.json'), 'utf8'))
const before = read('before'), after = read('after')
assert.deepEqual(before.shots.toSorted(), after.shots.toSorted())
assert.deepEqual([...before.errors, ...after.errors], [])
assert.equal(after.edges.length, 6)
assert.equal(after.scroll.length, 2)
compareBuilds(before, after)
for (const capture of [before, after]) {
  const opaque = capture.fallback.opaque
  assert.deepEqual(opaque.map(row => row.mode), ['light','dark'])
  assert(opaque.every(row => row.reduced && row.forced === false), 'Check reduced transparency without forced colors')
}

const scenes = { ribbon:'蓝灰', blue:'海蓝', neutral:'银灰' }
const formViews = {
  'first-screen':'首屏', reading:'标题与字号', error:'标题留空', layout:'版面设置抽屉',
  fields:'输入与只读字段', select:'下拉帮助文字', switch:'开关标签', slider:'滑块与端点',
  segmented:'分段选择说明', dialog:'新建项目弹窗', sheet:'侧边面板',
}
const groups = [
  ['右侧滚动条', [
    ['default-dark-native','默认深色 · 原生滚动条'], ['glass-dark-native','玻璃深色 · 原生滚动条'],
    ['glass-light-drawer-native','玻璃浅色 · 打开抽屉'], ['default-dark-gutter','默认深色 · 系统未绘制轨道'],
    ['glass-dark-gutter','玻璃深色 · 系统未绘制轨道'], ['glass-light-drawer-gutter','玻璃浅色 · 锁定后的预留区'],
  ]],
  ...Object.entries(scenes).map(([scene, label]) => [label + '背景', Object.entries(formViews).map(([id, title]) =>
    ['glass-dark-' + scene + '-' + id, label + ' · ' + title])]),
  ['表单与降级', [['glass-dark-cover','封面表单'], ['glass-fallback-native-select','原生选择框'],
    ['glass-fallback-forced-drawer','强制颜色下的抽屉']]],
  ['查看和复制', [['usage-buttons','默认 Button · 最小用法'], ['usage-modal','默认 Modal · 最小用法'],
    ['usage-glass-dialog','GlassDialog · 最小用法'], ['source-default','默认封面表单源码'], ['source-glass','玻璃封面表单源码']]],
]
const files = groups.flatMap(([, items]) => items.map(([id]) => id + '.png'))
assert.deepEqual(files.toSorted(), after.shots.toSorted(), 'Each captured view needs a labelled comparison')
const options = groups.map(([group, items]) => '<optgroup label="' + group + '">' + items.map(([id, title]) =>
  '<option value="' + id + '">' + title + '</option>').join('') + '</optgroup>').join('')
const contrastRows = Object.entries(scenes).map(([scene, label]) => {
  const scores = after.contrast.filter(group => group.name.startsWith('glass-dark-' + scene + '-'))
    .flatMap(group => group.scores.map(score => ({ ...score, view:group.name })))
  assert(scores.length && scores.every(score => score.min >= 4.5 && score.pixels > 0))
  const lowest = scores.reduce((a, b) => a.min <= b.min ? a : b)
  return '<tr><th scope="row"><a href="#' + lowest.view + '">' + label + '</a></th><td>' + scores.length + '</td><td>' +
    lowest.min.toFixed(2) + '∶1</td><td>' + lowest.text + '</td></tr>'
}).join('')
const captions = after.contrast.filter(group => group.name.startsWith('captions-'))
const captionRows = [['light','浅色','1440 × 900'],['dark','深色','320 × 700']].map(([mode,label,size]) => {
  const samples = captions.filter(group => group.name.startsWith('captions-' + mode + '-'))
  if (!captions.length) return ''
  assert.equal(samples.length, Object.keys(scenes).length * 4)
  const scores = samples.flatMap(group => group.scores)
  assert(scores.length && scores.every(score => score.min >= 4.5 && score.pixels > 0))
  return '<tr><th scope="row">' + label + '</th><td>' + size + '</td><td>' + scores.length +
    '</td><td>' + Math.min(...scores.map(score => score.min)).toFixed(2) + '∶1</td></tr>'
}).join('')
const [oldVersion, newVersion] = [before, after].map(captureLabel)
const html = `<!doctype html><html lang="zh-CN" class="eu-typography"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>320px 展厅复核 · Ethen UI</title><style>
${reportTypography}
*{box-sizing:border-box}html{color-scheme:light dark}body{margin:0;background:Canvas;color:CanvasText;font:var(--eu-type-body)/1.6 var(--eu-font-ui)}
main{max-width:760px;margin:auto;padding:20px clamp(12px,4vw,28px) 40px}h1{font-size:28px;margin:4px 0}h2{font-size:18px;margin:28px 0 6px}p,figure{margin:8px 0}
a{color:LinkText;text-underline-offset:3px}nav{display:flex;gap:8px 18px;flex-wrap:wrap}label,figcaption{display:block;font-weight:600}
select{display:block;max-width:100%;width:100%;min-width:0;font:inherit;padding:8px;margin-bottom:6px}
.pair{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:16px}.pair img{display:block;max-width:100%;height:auto;border:1px solid GrayText}
table{border-collapse:collapse;width:100%;text-align:left;margin-top:12px}td,th{padding:6px 4px;border-bottom:1px solid GrayText}
@media(max-width:540px){.pair{grid-template-columns:minmax(0,1fr);gap:4px}}
</style><main>
<nav><a id="preview" href="../?mode=dark#glass">试用玻璃展厅</a><a href="../design-audit/index.html">上一轮全量巡检</a></nav>
<h1>320px 展厅复核</h1>
<p>Chromium ${after.browser}，对照图为 320 × 700，设备像素比 1。原生滚动条下，默认展厅内容宽 ${after.edges.find(e => e.name === 'default-dark-native').body}px，玻璃展厅内容宽 ${after.edges.find(e => e.name === 'glass-dark-native').body}px。另测了滚动条自动显隐时的鼠标拖动和抽屉锁定后的页面宽度。</p>
<label for="view">查看前后对照（${files.length} 组）</label><select id="view">${options}</select>
<nav><a href="#default-dark-native">默认深色</a><a href="#glass-dark-native">玻璃深色</a><a href="#glass-light-drawer-native">浅色抽屉</a><a href="#usage-buttons">最小用法</a></nav>
<div class="pair"><figure><figcaption>修改前 · ${oldVersion}</figcaption><a id="old"><img width="320" height="700" alt=""></a></figure>
<figure><figcaption>修改后 · ${newVersion}</figcaption><a id="current"><img width="320" height="700" alt=""></a></figure></div>
<h2>深色玻璃表单</h2><p>在实际文字位置取样，用字形下方的合成背景和文字前景计算对比。覆盖标题、辅助文字、必填及错误提示、禁用标签、滑块、弹窗和抽屉。点击场景可查看对应原图。</p>
<table><thead><tr><th>场景</th><th>样本</th><th>最低对比</th><th>文字</th></tr></thead><tbody>${contrastRows}</tbody></table>
${captionRows ? '<h2>玻璃控件文字</h2><p>单独核对修改后三种背景上的分段选项、滑块数值与端点、选择框说明和按钮反馈。仅统计取样区域。</p><table><thead><tr><th>配色</th><th>视口</th><th>样本</th><th>最低对比</th></tr></thead><tbody>' + captionRows + '</tbody></table>' : ''}
<h2>使用代码</h2><p>两套展厅的组件卡提供「最小用法」。影集的「封面表单源码」来自该页实际运行的表单，复制版本使用包的公开入口。</p>
<h2>玻璃降级</h2><p>Chromium 中单独移除选择框增强规则后，可用原生选择框和键盘切换选项。减少透明度时两种配色均使用实色背景。强制颜色模式交还系统滚动条配色，抽屉可用 Escape 关闭并回焦。</p>
</main><script>
const select=document.getElementById('view')
function show() {
  const id=location.hash.slice(1)
  select.value=Array.from(select.options).some(o=>o.value===id)?id:'default-dark-native'
  const name=select.selectedOptions[0].textContent
  for (const [phase,link] of [['before','old'],['after','current']]) {
    const anchor=document.getElementById(link), source=phase+'/'+select.value+'.png'
    anchor.href=source
    anchor.firstElementChild.src=source
    anchor.firstElementChild.alt=name+(phase==='before'?'，修改前':'，修改后')
  }
}
select.addEventListener('change',()=>{location.hash=select.value})
document.querySelector('table').addEventListener('click',event=>{if(event.target.closest('a'))select.focus()})
addEventListener('hashchange',show)
if(location.protocol==='file:')document.getElementById('preview').href='../../out/Ethen-UI-Preview.html?mode=dark#glass'
show()
</script></html>`
for (const phase of ['before', 'after']) {
  mkdirSync(join(output, phase), { recursive:true })
  for (const file of files) copyFileSync(join(root, phase, file), join(output, phase, file))
}
for (const path of [root, output]) writeFileSync(join(path, 'index.html'), html)
console.log(files.length, 'screenshot pairs from', oldVersion, 'and', newVersion)
