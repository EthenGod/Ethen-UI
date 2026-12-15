import { reportTypography } from './design-typography.mjs'
import assert from 'node:assert/strict'
import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { cases, coverage } from './design-coverage.mjs'
import { interfaceFontSizes } from './design-type-measure.mjs'
import { captureLabel, compareBuilds } from './design-capture-build.mjs'

const root = resolve(process.argv[2] || 'artifacts/design-audit')
const output = resolve(process.argv[3] || 'out/design-audit')
const json = path => JSON.parse(readFileSync(path, 'utf8'))
const esc = s => String(s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c])
const catalog = json('catalog.json').entries
const names = coverage.flatMap(([, , exports]) => exports.split(' '))
assert.deepEqual(names.sort(), catalog.map(e => e.name).sort(), 'Every public export needs a review case')
const evidence = {}
for (const phase of ['before','after']) {
  const gallery = json(join(root,phase,'gallery.json'))
  const fixtures = json(join(root,phase,'fixtures.json'))
  assert.deepEqual([...gallery.errors,...fixtures.errors],[])
  assert(fixtures.cases.every(c => c.passed))
  assert.deepEqual(Object.keys(cases).sort(),[...new Set(fixtures.cases.map(c=>c.id))].sort())
  assert.equal(Boolean(gallery.entries), Boolean(fixtures.entries), 'Run gallery and fixture captures together')
  assert.equal(gallery.revision, fixtures.revision, 'Gallery and fixture revisions differ')
  if (gallery.entries) assert.equal(gallery.entries['index.html'], fixtures.entries['index.html'], 'Gallery changed between captures')
  assert.deepEqual(gallery.capture, fixtures.capture, 'Gallery and fixture capture environments differ')
  evidence[phase] = { gallery, fixtures, capture: gallery.capture, shots:[...gallery.shots,...fixtures.shots], revision:gallery.revision,
    entries:gallery.entries && { ...gallery.entries, ...fixtures.entries } }
}
const { before, after } = evidence
assert.deepEqual([...before.shots].sort(), [...after.shots].sort(), 'Each frame needs a baseline at the same size')
const snapshots = [...after.gallery.typography,...after.fixtures.typography]
const sizes = [...new Set(snapshots.flatMap(m => Object.keys(m.sizes).map(Number)))].sort((a,b)=>a-b)
// Captures made before the title-scale revision used the original four sizes.
const recordedSizes = after.gallery.interfaceFontSizes
assert.deepEqual(after.fixtures.interfaceFontSizes, recordedSizes)
if (recordedSizes !== undefined) assert.deepEqual(recordedSizes, interfaceFontSizes)
assert.deepEqual(sizes, recordedSizes ?? [12, 14, 18, 28])
assert(snapshots.every(s=>!s.clipped.length && s.pageOverflow <= 1))
compareBuilds(before, after)
const oldBuild = captureLabel(before), newBuild = captureLabel(after)
const shotLink = (name,label) => '<a href="#' + esc(name) + '" data-shot="' + esc(name) + '">' + esc(label) + '</a>'
const caseLink = (id, label) => '<a data-case="' + esc(id) + '" href="../review/?case=' + esc(id) + '">' + esc(label) + '</a>'
const index = new Map()
for (const [id, detail, exports] of coverage) for (const name of exports.split(' ')) index.set(name, { id, detail })
const exportRows = catalog.map(({name,library,source}) => {
  const { id, detail } = index.get(name)
  return '<tr><td><code>'+esc(name)+'</code></td><td>'+(library==='glass'?'液态玻璃':'默认')+'</td><td>'+esc(source.name)+'</td><td>'+esc(detail)+'</td><td>'+caseLink(id,cases[id])+' · '+shotLink('fixture-narrow-'+id,'对照图')+'</td></tr>'
}).join('')
const programRows = Object.entries(cases).map(([id,label]) => '<tr><td>'+caseLink(id,label)+'</td><td>'+
  ['wide','narrow','short'].map((size,i)=>shotLink('fixture-'+size+'-'+id,['宽','窄','矮'][i])).join(' / ')+'</td><td>'+
  ['wide','narrow','short'].map((size,i)=>shotLink('fixture-'+size+'-'+id+'-state',['宽','窄','矮'][i])).join(' / ')+'</td></tr>').join('')
const results = ['chrome','edge'].filter(name=>existsSync(join(root,'after','journey-'+name+'.json'))).map(name=>json(join(root,'after','journey-'+name+'.json')))
assert(results.some(r => r.browserName === 'chrome' && r.runs.length === 4 && !r.errors.length), 'Complete the independent user journeys')
const groups = [['展厅与阅读','gallery|reading|sheet|guide'],['组件卡','-card-'],['组件检查器','-(detail|code)-'],['影集样板','-sample'],['示例和组合','^fixture-'],['配色与降级','^(theme-|glass-(static|forced)-)']]
const labels = {gallery:'首屏', reading:'阅读预览', sheet:'版面抽屉', guide:'接入指南', sample:'影集封面', modal:'弹窗',drawer:'抽屉',form:'表单',invalid:'校验',empty:'空结果'}
const shots = after.shots.map(file => {
  const key = file.slice(0,-4)
  let title
  if (key.startsWith('fixture-')) {
    const [,size,...tail] = key.split('-')
    const slug = tail.join('-')
    const id = Object.keys(cases).find(id=>slug===id) || Object.keys(cases).sort((a,b)=>b.length-a.length).find(id=>slug.startsWith(id+'-'))
    assert(id,slug)
    title = cases[id]+' · '+({wide:'宽窗', narrow:'窄窗', short:'矮窗'})[size]+' · '+({ '':'初始',state:'操作后',open:'打开',drawer:'详情抽屉',loading:'加载',error:'失败',empty:'空状态',navigation:'导航末项' })[slug.slice(id.length+1)]
  } else {
    title = key.split('-').map(part=>({default:'默认',glass:'玻璃',wide:'宽窗',narrow:'窄窗',short:'矮窗',light:'浅色',dark:'深色',code:'代码',detail:'放大',card:'组件卡',state:'操作后',...labels})[part] || part).join(' · ')
  }
  return {key,title}
})
const options = shots.map(s=>'<option value="'+esc(s.key)+'">'+esc(s.title)+'</option>').join('')
const details = after.gallery.shots.filter(file => /^(default|glass)-detail-/.test(file))
if (after.entries) {
  // Match each card with both inspector views. Older archives predate the
  // build receipts and explicit theme overrides, so retain their original page.
  const cards = after.gallery.shots.filter(file => file.includes('-wide-light-card-'))
  assert.deepEqual(details.slice().sort(), cards.map(file => file.replace('-wide-light-card-', '-detail-')).sort(),
    'Every card needs its own detail view')
  const checkedThemes = new Set(after.fixtures.overrides
    .filter(({ requested, actual }) => actual?.length && actual.every(mode => mode === requested))
    .map(({ id, requested }) => id + '/' + requested))
  for (const file of details) {
    assert(after.gallery.shots.includes(file.replace('-detail-', '-code-')), 'Missing code view for ' + file)
    const id = file.replace('-detail-', '-').replace(/\.jpg$/, '')
    for (const mode of ['light', 'dark']) {
      assert(checkedThemes.has(id + '/' + mode), 'Missing ' + mode + ' theme check for ' + id)
    }
  }
}
const glassDemoCount = details.filter(file => file.startsWith('glass-')).length
const findings = [
  ['glass-narrow-dark-card-glass-switch','开关文字可直接切换，默认、只读、禁用的反馈各自清晰。'],
  ['fixture-narrow-glass-glass-buttons',`${glassDemoCount} 段可复制的玻璃示例支持显式明暗与系统配色，README 示例背景也跟随材质。`],
  ['default-narrow-light-sample','320 × 700 的影集表单首屏直接可试，两套风格的主操作均至少 44px 高。'],
  ['fixture-narrow-list','资料列表的长文件名在窄窗自然折行。'],
  ['fixture-short-list-navigation','矮窗侧栏可独立滚动，用 Tab 可以看到最后一项。'],
  ['default-wide-light-card-resizable','分栏按 164px 的展示高度呈现，抓手可拖动。'],
  ['default-narrow-light-guide','展厅、卡片、说明和窄窗导航共用四档字号，指南内容可滚动。'],
  ['fixture-wide-settings-error','保存等待、失败和已保存的页头徽标与表单反馈同步。'],
]
const html = `<!doctype html><html lang="zh-CN" class="eu-typography"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Ethen UI · 设计巡检</title>
<style>
${reportTypography}
:root{color-scheme:light dark;--bg:#f3f5f7;--panel:#fff;--text:#20252d;--muted:#525f6d;--rule:#cdd4dd;--link:#155aab}
@media(prefers-color-scheme:dark){:root{--bg:#13171c;--panel:#1e242c;--text:#eef2f6;--muted:#b0bac5;--rule:#434e5b;--link:#99c7ff}}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--text);font:var(--eu-type-body)/1.6 var(--eu-font-ui)}main{max-width:1360px;margin:auto;padding:24px clamp(14px,4vw,60px) 64px}h1{font-size:28px;margin:0}h2,summary{font-size:18px;font-weight:650}p{max-width:85ch;color:var(--muted)}a{color:var(--link);text-underline-offset:3px}nav,.tools{display:flex;gap:8px 16px;align-items:end;flex-wrap:wrap}nav a{min-height:40px;display:inline-flex;align-items:center}section,details{margin:18px 0;padding:clamp(14px,2.5vw,28px);border:1px solid var(--rule);border-radius:12px;background:var(--panel);min-width:0}section h2{margin:0 0 12px}.tools label{display:grid;grid-template-columns:minmax(0,1fr);min-width:0;gap:4px;color:var(--muted)}.tools select,.tools input,button{font:inherit;color:var(--text);background:var(--panel);border:1px solid var(--rule);border-radius:6px;padding:7px 10px;min-height:40px;max-width:100%}.tools select{width:100%;min-width:0}.tools label:last-of-type{flex:1 1 250px;min-width:0}.compare{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:14px;margin-top:16px}figure{margin:0;min-width:0}figcaption{color:var(--muted);padding-block:6px}figure img{width:100%;max-height:78vh;object-fit:contain;object-position:top center;display:block;background:var(--bg)}.compare[hidden]{display:none}.scroll{overflow:auto}table{width:100%;border-collapse:collapse;font-size:14px}th,td{border-bottom:1px solid var(--rule);text-align:start;padding:8px 10px;vertical-align:top}code{overflow-wrap:anywhere;font-size:12px}summary{cursor:pointer}li{margin-block:6px}:focus-visible{outline:2px solid var(--link);outline-offset:3px}@media(max-width:650px){.compare{grid-template-columns:1fr}.tools label{max-width:100%}main{padding-top:12px}}
</style><main><h1>两套组件库设计巡检</h1><p>调整前 ${esc(oldBuild)} · 调整后 ${esc(newBuild)}。图片按相同入口、视口和交互步骤成对保存。点击图片可看原始像素。</p>
<nav><a data-home href="../#default">默认展厅</a><a data-home href="../#glass">液态玻璃展厅</a><a href="#exports">${catalog.length} 项导出覆盖表</a><a href="#programs">${Object.keys(cases).length} 个可操作页面</a></nav>
<section id="compare"><h2>前后截图</h2><div class="tools"><label>范围<select id="group"><option value="">全部</option>${groups.map(([label,regex])=>'<option value="'+esc(regex)+'">'+esc(label)+'</option>').join('')}</select></label><label>查找<input id="search" type="search" placeholder="窄窗、玻璃或抽屉"></label><label>画面<select id="shot">${options}</select></label><button id="prev" aria-label="上一张">上一张</button><button id="next" aria-label="下一张">下一张</button></div><p id="count" aria-live="polite"></p><div class="compare">${['before','after'].map((id,i)=>'<figure><figcaption>'+(i?esc(newBuild):esc(oldBuild))+'</figcaption><a id="'+id+'-link"><img id="'+id+'" alt="'+(i?'工作分支画面':'基线画面')+'"></a></figure>').join('')}</div></section>
<section><h2>改动对照</h2><ul>${findings.map(([k,d])=>'<li>'+shotLink(k,d)+'</li>').join('')}</ul><p>展厅与影集往返保留明暗、系统跟随、减少动效和玻璃场景。这项在本地网页与离线文件中逐步点击验证。</p></section>
<details id="exports" open><summary>公开组件与 API · ${catalog.length} 项</summary><div class="scroll"><table><thead><tr><th>公开导出</th><th>风格</th><th>来源</th><th>观察与操作</th><th>实物入口</th></tr></thead><tbody>${exportRows}</tbody></table></div></details>
<details id="programs"><summary>可运行示例和补查页 · ${Object.keys(cases).length} 项</summary><p>包含组件卡、影集表单、README、接入指南、组件手册、注册表模板和补查页面。手册片段接入最小受控状态，玻璃示例可直接查看数量更新。宽窗为 1180 × 780 浅色，窄窗为 320 × 700 深色触控，矮窗为 640 × 340 浅色减少动效。</p><div class="scroll"><table><tr><th>可操作入口</th><th>初始</th><th>操作后</th></tr>${programRows}</table></div></details>
<section><h2>执行范围</h2><p>两套展厅与影集各在 1440 × 900、320 × 700、640 × 340 的明暗模式下操作。${details.length} 张卡片分别打开预览与代码。逐项打开示例，记录默认库四个强调色、两种密度与明暗的 16 组组合。玻璃检查三种场景、静态材质与强制颜色。</p>
<p>${after.shots.length} 对原尺寸图片，${after.fixtures.cases.length} 次示例流程。将系统设为相反配色后，另验证 ${after.fixtures.overrides.length} 次显式模式设置。四档界面字号为 ${sizes.join(' / ')}px，阅读正文保留自定义字号。检查可见文本和控件的计算样式，记录容器宽度与按钮位置。代码块保留独立滚动。</p>
<p>${results.map(r=>esc(r.browserName === 'chrome' ? 'Chromium' : r.browserName)+' '+esc(r.browser)+' 完成 '+r.runs.length+' 趟桌面浏览器触控模拟').join('；')}。系统剪贴板未参与测试。Safari、Firefox、真实触屏、屏幕阅读器和不同物理显示器仍待设备复核。视觉取舍待 Ethen 确认。</p></section></main>
<script>
const shot=document.querySelector('#shot'),search=document.querySelector('#search'),group=document.querySelector('#group'), options=[...shot.options].map(o=>[o.value,o.text]), table=new Map(options)
const show=(key,hash=true)=>{if(!table.has(key))return;shot.value=key;for(const p of ['before','after']){const src=p+'/'+key+'.jpg';document.getElementById(p).src=src;document.getElementById(p+'-link').href=src}
document.getElementById('count').textContent=(shot.selectedIndex+1)+' / '+shot.options.length+' · '+table.get(key);if(hash)history.replaceState(null,'','#'+key)}
function filter(){const part=search.value.trim().toLowerCase(),rx=new RegExp(group.value),old=shot.value;shot.replaceChildren();for(const [k,t] of options)if(rx.test(k)&&(k+' '+t).toLowerCase().includes(part))shot.add(new Option(t,k));if(!shot.options.length){document.getElementById('count').textContent='没有匹配画面';document.querySelector('.compare').hidden=true;return}document.querySelector('.compare').hidden=false;show([...shot.options].some(o=>o.value===old)?old:shot.value)}
search.oninput=group.onchange=filter;shot.onchange=()=>show(shot.value);for(const [id,d] of [['prev',-1],['next',1]])document.getElementById(id).onclick=()=>{if(shot.length)show(shot.options[(shot.selectedIndex+d+shot.length)%shot.length].value)}
for(const a of document.querySelectorAll('[data-shot]'))a.onclick=e=>{e.preventDefault();group.value='';search.value='';filter();show(a.dataset.shot);document.querySelector('#compare').scrollIntoView();shot.focus({preventScroll:true})}
if(location.protocol==='file:')for(const a of document.querySelectorAll('[data-case],[data-home]'))a.href='http://127.0.0.1:4184/'+a.getAttribute('href').slice(3)
show(table.has(location.hash.slice(1))?location.hash.slice(1):'default-narrow-light-sample',false)
</script></html>`
mkdirSync(output,{recursive:true})
for (const phase of ['before','after']) {
  mkdirSync(join(output,phase),{recursive:true})
  for (const file of evidence[phase].shots) {
    assert(/^[a-z0-9-]+\.jpg$/.test(file))
    copyFileSync(join(root,phase,file),join(output,phase,file))
  }
}
// The original captures predate build receipts. Preserve their original
// report, including the source labels recorded when it was first produced.
const indexFile = join(root,'index.html')
if (!before.entries && !after.entries && existsSync(indexFile)) {
  copyFileSync(indexFile, join(output,'index.html'))
} else {
  writeFileSync(indexFile, html)
  writeFileSync(join(output,'index.html'), html)
}
console.log('Coverage:', names.length, 'exports,', Object.keys(cases).length, 'programs,', after.shots.length, 'matched screenshot pairs')
