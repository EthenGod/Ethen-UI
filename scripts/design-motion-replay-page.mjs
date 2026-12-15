import { reportTypography } from './design-typography.mjs'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { scenes } from './design-motion-replay-cases.mjs'
import { captureLabel, compareBuilds } from './design-capture-build.mjs'

function verifyVideo(path, clip, rate) {
  const bytes = readFileSync(path)
  assert.equal(createHash('sha256').update(bytes).digest('hex'), clip.sha256, path)
  const meta = JSON.parse(execFileSync('ffprobe', ['-loglevel', 'error', '-select_streams', 'v:0', '-show_entries',
    'stream=width,height,duration,nb_frames', '-of', 'json', path], { encoding: 'utf8', windowsHide: true })).streams[0]
  assert.equal(meta.width, clip.clip.width)
  assert.equal(meta.height, clip.clip.height)
  assert.equal(Number(meta.nb_frames), Math.ceil(clip.duration * rate / 1000))
  assert(Math.abs(Number(meta.duration) * 1000 - clip.duration) <= 1000 / rate + 1)
  assert(clip.actions.every(a => a.time >= 0 && a.time < clip.duration))
  assert(clip.frameTimes.length >= 3)
}

export function generateReport(root, output = resolve('out/motion-review')) {
  const records = Object.fromEntries(['before', 'after'].map(phase =>
    [phase, JSON.parse(readFileSync(join(root, phase, 'capture.json'), 'utf8'))]))
  compareBuilds(records.before, records.after)
  assert.equal(records.before.browser, records.after.browser)
  assert.equal(records.before.rate, records.after.rate)
  const names = scenes.map(scene => scene.id)
  for (const [phase, record] of Object.entries(records)) {
    assert.deepEqual(Object.keys(record.clips), names)
    mkdirSync(join(output, phase), { recursive: true })
    for (const scene of scenes) {
      const clip = record.clips[scene.id], other = records.before.clips[scene.id]
      assert.equal(clip.file, scene.id + '.mp4')
      assert.deepEqual([clip.viewport, clip.route, clip.theme, clip.reduced, clip.clip.width, clip.clip.height],
        [other.viewport, other.route, other.theme, other.reduced, other.clip.width, other.clip.height])
      assert.deepEqual(clip.actions.map(a => a.name), other.actions.map(a => a.name))
      const source = join(root, phase, clip.file)
      verifyVideo(source, clip, record.rate)
      copyFileSync(source, join(output, phase, clip.file))
    }
  }
  const html = renderPage(records)
  for (const dir of [root, output]) writeFileSync(join(dir, 'index.html'), html)
  console.log(names.length, 'verified real-time video pairs')
}

export function renderPage(records) {
  const options = scenes.map(({ id, name }) => '<option value="' + id + '">' + name + '</option>').join('')
  const figures = Object.entries(records).map(([phase, record]) => `<figure data-phase="${phase}">
<figcaption><strong>${phase === 'before' ? '调整前' : '调整后'}</strong> <code>${captureLabel(record)}</code>
<a class="original">原视频</a></figcaption><video muted playsinline preload="auto"></video><p class="outcome note" hidden></p></figure>`).join('')
  const data = JSON.stringify(records).replaceAll('<', '\\u003c')
  return `<!doctype html><html lang="zh-CN" class="eu-typography"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1"><title>动效对照 · Ethen UI</title><style>
${reportTypography}
:root{color-scheme:light dark;scrollbar-gutter:stable;--rule:color-mix(in srgb,CanvasText 18%,Canvas);--muted:color-mix(in srgb,CanvasText 72%,Canvas);font:var(--eu-type-body)/1.5 var(--eu-font-ui)}
*{box-sizing:border-box}body{margin:0;background:Canvas;color:CanvasText}main{max-width:1480px;margin:auto;padding:18px clamp(12px,3vw,40px) 36px}
h1{font-size:26px;line-height:1.2;margin:0}.head,figcaption,.fields,.transport{display:flex;align-items:center;gap:10px 16px;flex-wrap:wrap}
.head{justify-content:space-between;border-bottom:1px solid var(--rule);padding-bottom:14px;margin-bottom:16px}
a{color:LinkText;text-underline-offset:3px}.fields label{display:grid;grid-template-columns:minmax(0,1fr);gap:3px;min-width:0;max-width:100%;font-size:12px;font-weight:600}
button,select{min-height:36px;border-radius:6px;border:1px solid var(--rule);background:ButtonFace;color:ButtonText;padding:4px 10px;font:inherit}
select,button,summary,input[type=range]{cursor:pointer}select{max-width:100%;font-size:14px}
button:focus-visible,select:focus-visible,input:focus-visible,a:focus-visible,summary:focus-visible{outline:2px solid Highlight;outline-offset:3px}
.transport{gap:8px;padding:12px 0}.track{display:flex;align-items:center;gap:12px}.track input{min-width:0;flex:1}output{min-width:6.6rem;text-align:end;font-variant-numeric:tabular-nums}
.pair{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px 20px;margin:8px 0 14px}
.pair.portrait{grid-template-columns:repeat(2,minmax(0,max-content))}
figure{margin:0;min-width:0}figcaption{gap:8px;padding:8px 0}figcaption a{margin-left:auto}code,#meta,output{font-size:12px;color:var(--muted)}
video{display:block;width:auto;max-width:100%;max-height:68svh;border:1px solid var(--rule);border-radius:5px}
table{border-collapse:collapse;font-variant-numeric:tabular-nums;font-size:12px}th,td{padding:6px 14px 6px 0;text-align:left}th{border-bottom:1px solid var(--rule)}
details{border-top:1px solid var(--rule);padding-top:10px}summary{width:fit-content}.note{font-size:12px;color:var(--muted);max-width:66em}
@media(any-pointer:coarse){button,select{min-height:44px}.track input{height:44px}}
@media(max-width:620px){.pair{grid-template-columns:minmax(0,1fr)}video{max-height:42svh}.fields{align-items:flex-end}.transport{gap:6px}.transport button{padding-inline:8px}}
@media(max-width:620px){.pair.portrait{grid-template-columns:repeat(2,minmax(0,1fr));gap:8px}.portrait video{max-height:60svh}.portrait figcaption{font-size:12px;column-gap:4px}}
</style></head><body><main>
<div class="head"><h1>动效对照</h1><a id="live">打开展厅</a></div>
<div class="fields"><label>操作场景<select id="scene">${options}</select></label>
<label>播放速度<select id="speed"><option value="1">1× 原速</option><option value="0.5">0.5× 慢放</option><option value="0.25">0.25× 慢放</option></select></label>
<span id="meta"></span></div>
<div class="transport"><button id="replay">从头重播</button><button id="toggle">播放</button>
<button id="prev">上一帧</button><button id="next">下一帧</button></div>
<div class="track"><input type="range" id="timeline" aria-label="两段录像的共同进度" min="0" step="1" value="0">
<output id="time" for="timeline"></output></div>
<div class="pair">${figures}</div><p id="status" role="status"></p>
<details><summary>操作时刻与录制方式</summary>
<table><thead><tr><th>操作</th><th>调整前</th><th>调整后</th></tr></thead><tbody id="actions"></tbody></table>
<p class="note">从生产页面采集 Chrome 实际绘制的画面，按时间戳编码为每秒 60 帧的视频。静止时保持上一幅画面。表中为两次录制各自的输入时刻，逐帧按钮跳到下一幅有采样的画面。</p></details>
</main><script id="records" type="application/json">${data}</script><script>
const records=JSON.parse(document.querySelector('#records').textContent)
const scene=document.querySelector('#scene'),speed=document.querySelector('#speed'),timeline=document.querySelector('#timeline')
const toggle=document.querySelector('#toggle'), time=document.querySelector('#time'), status=document.querySelector('#status')
const videos=Array.from(document.querySelectorAll('video'))
let limit=0, frameTicks=[], timer=0, playing=false
function display(t){
 const ms=Math.min(limit,Math.max(0,Math.round(t)));timeline.value=ms
 time.value=(ms/1000).toFixed(2)+' / '+(limit/1000).toFixed(2)+' s'
 timeline.setAttribute('aria-valuetext',ms+' 毫秒，共 '+limit+' 毫秒')
}
function pause(){
 playing=false;cancelAnimationFrame(timer);for(const v of videos)v.pause();toggle.textContent='播放'
}
function seek(ms){
 pause();for(const v of videos)v.currentTime=Math.min(Math.max(0,ms/1000),Number.isFinite(v.duration)?v.duration:ms/1000)
 display(ms)
}
function tick(){
 if(!playing)return
 display(Math.max(...videos.map(v=>v.currentTime))*1000)
 if(videos.every(v=>v.ended)){pause();display(limit);return}
 timer=requestAnimationFrame(tick)
}
async function play(){
 if(Number(timeline.value)>=limit-1)seek(0)
 playing=true;toggle.textContent='暂停';status.textContent=''
 try{
  const pending=videos.filter(v=>!v.ended).map(v=>{v.playbackRate=Number(speed.value);return v.play()})
  await Promise.all(pending);cancelAnimationFrame(timer);tick()
 }catch(err){if(err.name!=='AbortError'){pause();status.textContent='此浏览器未能播放录像，可从「原视频」打开文件。'}}
}
function selectScene(){
 pause();status.textContent=''
 const id=location.hash.slice(1)
 scene.value=Object.hasOwn(records.before.clips,id)?id:scene.options[0].value
 const pair=Object.values(records).map(r=>r.clips[scene.value]), clip=pair[0]
 document.querySelector('.pair').classList.toggle('portrait',clip.clip.width<clip.clip.height)
 limit=Math.max(...pair.map(c=>c.duration));timeline.max=limit
 const rate=records.before.rate
 frameTicks=Array.from(new Set([0,limit,...pair.flatMap(c=>c.frameTimes.map(t=>Math.min(limit,Math.ceil(Math.ceil(t*rate/1000)*1000/rate))))])).sort((a,b)=>a-b)
 display(0)
 document.querySelector('#meta').textContent=clip.viewport.width+' × '+clip.viewport.height+' · '+(clip.theme==='dark'?'深色':'浅色')+' · '+(clip.reduced?'系统减少动态':'常规动效')
 const live=document.querySelector('#live'), offline=location.protocol==='file:', separate=clip.route.startsWith('/review/')
 live.textContent=separate?(offline?'从本机 4184 打开示例':'打开独立示例'):clip.route.includes('sample')?'打开影集样板':'打开展厅'
 const href=separate?(offline?'http://127.0.0.1:4184':'..')+clip.route:(offline?'../../out/Ethen-UI-Preview.html':'../')+clip.route.slice(1)
 const entry=new URL(href,location.href)
 if(clip.reduced)entry.searchParams.set('motion','reduced')
 live.href=entry.href
 const rows=document.querySelector('#actions');rows.replaceChildren()
 for(let i=0;i<clip.actions.length;i++){
  const tr=rows.insertRow()
  for(const value of [clip.actions[i].name,...pair.map(c=>c.actions[i].time+' ms')])tr.insertCell().textContent=value
 }
 for(const fig of document.querySelectorAll('figure')){
  const stage=fig.dataset.phase,v=fig.querySelector('video'),file=stage+'/'+clip.file
  v.src=file;v.playbackRate=Number(speed.value);v.setAttribute('aria-label',scene.selectedOptions[0].text+' · '+(stage==='before'?'调整前':'调整后'))
  fig.querySelector('a').href=file
  const outcome=fig.querySelector('.outcome'),observed=records[stage].clips[scene.value].outcome
  outcome.textContent=observed||'';outcome.hidden=!observed
 }
}
scene.addEventListener('change',()=>{location.hash=scene.value})
addEventListener('hashchange',selectScene)
speed.addEventListener('change',()=>{for(const v of videos)v.playbackRate=Number(speed.value)})
toggle.addEventListener('click',()=>{if(playing)pause();else play()})
document.querySelector('#replay').addEventListener('click',()=>{seek(0);play()})
document.querySelector('#prev').addEventListener('click',()=>seek(frameTicks.findLast(t=>t<Number(timeline.value))??0))
document.querySelector('#next').addEventListener('click',()=>seek(frameTicks.find(t=>t>Number(timeline.value))??limit))
timeline.addEventListener('input',()=>seek(Number(timeline.value)))
selectScene()
</script></body></html>`
}
