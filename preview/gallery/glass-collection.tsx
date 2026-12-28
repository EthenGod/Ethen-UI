import { useContext, useEffect, useId, useRef, useState, type ReactNode } from 'react'
import { flushSync } from 'react-dom'
import { keywords } from '../../scripts/catalog-search.mjs'
import { MenuPreview, TablePreview, DatesPreview } from './collections.js'
import { useNoteOptions, ArchivePreview, ScrollPreview, tabSections } from './essentials.js'
import { NavigationPreview } from './navigation.js'
import { LevelIcon } from './level-icon.js'
import { SuccessIcon } from './success-icon.js'
import { UNSAFE_PortalProvider } from 'react-aria'
import { Cloud, CloudSync, Copy, Download, Heart, Info, Lock, Plus, RotateCcw, Save, PanelRightOpen, Wifi } from '../../src/vendor/icons/index.js'
import { GlassTheme, GlassSurface, GlassButton, GlassField, GlassSelect, GlassSwitch, GlassSlider, GlassSegmented,
  GlassDialog, GlassTooltip, GlassTooltipGroup, GlassSkeleton, GlassTextArea, GlassCheckbox, GlassTabs,
  GlassPopover, GlassToastProvider } from '../../src/glass/index.js'
import { useTheme } from '../../src/theme.js'
import { CollectionBrowser, type CollectionControls } from './cards.js'
import type { ShowcaseItem } from './types.js'
import { GalleryOverlayHostContext } from '../shell/inspector-portals.js'
import '../../src/glass/collection.css'
import { SkeletonPreview } from './skeleton-preview.js'
import './glass-collection.css'

function GlassScene({ children, className = '' }: { children: ReactNode; className?: string }) {
  const element = useRef<HTMLDivElement>(null)
  const [active, setActive] = useState(false)
  const { resolvedMode, reducedMotion } = useTheme()
  const portalTarget = useContext(GalleryOverlayHostContext)
  useEffect(() => {
    // Leave the static material in place if visibility cannot be observed.
    if (typeof IntersectionObserver === 'undefined') return
    let visible = false
    const update = () => setActive(visible && !document.hidden)
    const observer = new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; update() }, { threshold: .02 })
    if (element.current) observer.observe(element.current)
    document.addEventListener('visibilitychange', update)
    return () => { observer.disconnect(); document.removeEventListener('visibilitychange', update) }
  }, [])
  // A jump can reveal the stage and deliver input before the observer reports it.
  function activateIfVisible() {
    const stage = element.current
    if (active || !stage || document.hidden || typeof IntersectionObserver === 'undefined') return
    const box = stage.getBoundingClientRect()
    if (box.bottom > 0 && box.top < innerHeight && box.right > 0 && box.left < innerWidth) setActive(true)
  }
  return <div ref={element} className={'eu-lg-stage ' + className} onFocusCapture={activateIfVisible}
    onPointerEnter={active || reducedMotion ? undefined : event => {
      // Install the light listener before the first pointermove. The cursor may stop here.
      if (event.pointerType === 'mouse' && !event.buttons) flushSync(activateIfVisible)
    }}>
    <GlassTheme mode={resolvedMode} motion={reducedMotion ? 'reduced' : 'system'} effects={active} className="eu-lg-theme">
      {portalTarget
        ? <UNSAFE_PortalProvider getContainer={() => portalTarget}><div className="eu-lg-content">{children}</div></UNSAFE_PortalProvider>
        : <div className="eu-lg-content">{children}</div>}
    </GlassTheme>
  </div>
}
function FavoriteButton({ label, selected, onPress }: { label: string; selected: boolean; onPress: () => void }) {
  return <GlassButton size="icon" aria-label={label} aria-pressed={selected} onPress={onPress}>
    <Heart data-eu-icon-action="favorite" size={16} className="eu-show-favorite-icon" aria-hidden="true" fill={selected ? 'currentColor' : 'transparent'} />
  </GlassButton>
}

function Buttons() {
  const [added, setAdded] = useState(false)
  const [saved, setSaved] = useState(false)
  const [favorite, setFavorite] = useState(false)
  const [message, setMessage] = useState('')
  function toggleProject() {
    setAdded(!added)
    setMessage(added ? '已从项目移除' : '已添加到项目')
  }
  function toggleFavorite() {
    setFavorite(!favorite)
    setMessage(favorite ? '已取消收藏' : '已收藏这个样式')
  }
  function save() {
    setSaved(true)
    setMessage('更改已保存')
  }
  function reset() {
    setAdded(false)
    setSaved(false)
    setFavorite(false)
    setMessage('已重置')
  }
  return <GlassScene><div className="eu-lg-button-stack">
    <div>
      <GlassButton onPress={toggleProject}>
        <span className="eu-lg-add-content">
          {added ? <SuccessIcon size={16} /> : <Plus data-eu-icon-action="add" size={16} aria-hidden="true" />}
          <span>{added ? '已添加' : '添加到项目'}</span>
        </span>
      </GlassButton>
      <FavoriteButton label="收藏玻璃样式" selected={favorite} onPress={toggleFavorite} />
    </div>
    <div>
      <GlassButton variant="primary" onPress={save}>
        <span className="eu-lg-save-content">
          {saved ? <SuccessIcon size={16} /> : <Save data-eu-icon-action="save" size={16} aria-hidden="true" />}
          <span className="eu-lg-save-label">{saved ? '已保存' : '保存更改'}</span>
        </span>
      </GlassButton>
      <GlassButton variant="ghost" onPress={reset}>重置<RotateCcw size={14} data-eu-icon-action="reset" aria-hidden="true" /></GlassButton>
    </div>
    <div>
      <GlassButton size="small" isDisabled><Lock data-eu-icon-passive="locked" aria-hidden="true" size={13} />不可用</GlassButton>
      <span className="eu-suite-sr" role="status">{message}</span>
    </div>
  </div></GlassScene>
}
function Fields() {
  const [name, setName] = useState('Ethen UI')
  return <GlassScene><div className="eu-lg-fields"><GlassField className="eu-lg-validating-field" label="项目名称" value={name} onChange={event => setName(event.target.value)} error={!name.trim() ? '请输入项目名称' : undefined} /><GlassField label="工作空间" value="Design collection" readOnly /></div></GlassScene>
}
function NoteInput(props: ReturnType<typeof useNoteOptions>['props']) {
  const [note, setNote] = useState('午后退潮，浅滩露出一条白色的沙脊。')
  return <GlassTextArea {...props} label="照片说明" value={note} onChange={event => setNote(event.target.value)} characterLimit={80}
    placeholder="写下拍摄时的故事" />
}

function NotesPreview() {
  const options = useNoteOptions('secondary')
  return <GlassScene><div className="eu-example-note">
    <NoteInput {...options.props} />
    <GlassCheckbox label="分享时附上说明" defaultChecked />
    {options.settings}
  </div></GlassScene>
}

function EditPreview() {
  const [caption, setCaption] = useState('灯塔下的海岸')
  return <GlassScene><div className="eu-example-editor">
    <span>{caption}</span>
    <GlassPopover label="编辑照片说明" trigger={<GlassButton>编辑说明</GlassButton>}>
      {({ close }) => <form className="eu-example-edit-form" onSubmit={event => {
        event.preventDefault()
        setCaption(String(new FormData(event.currentTarget).get('caption')))
        close()
      }}>
        <GlassTextArea label="照片说明" name="caption" required maxLength={40} defaultValue={caption} />
        <GlassButton variant="primary" type="submit">保存说明</GlassButton>
      </form>}
    </GlassPopover>
  </div></GlassScene>
}

function ToastPreview() {
  return <GlassScene><GlassToastProvider historyDuration={300_000}><ArchivePreview Confirm={GlassDialog} historyVariant="secondary" /></GlassToastProvider></GlassScene>
}

function SelectDemo() {
  const [quality, setQuality] = useState('original')
  const detail = quality === 'original' ? '保留全部细节' : quality === 'high' ? '画质与体积平衡' : '适合快速分享'
  return <GlassScene><div className="eu-lg-fields"><GlassSelect label="导出画质" value={quality}
    onChange={event => setQuality(event.target.value)} description={detail}>
    <option value="original">原始画质</option><option value="high">高清 · 1080p</option><option value="compact">轻量 · 720p</option>
  </GlassSelect></div></GlassScene>
}
function Switches() {
  const id = useId()
  const [wifi, setWifi] = useState(true)
  const [sync, setSync] = useState(false)
  const SyncIcon = sync ? CloudSync : Cloud
  return <GlassScene><div className="eu-lg-settings">
    <div><label htmlFor={id + '-wifi'}><Wifi data-eu-icon-state="signal" data-on={wifi} aria-hidden="true" size={17}><path className="eu-signal-off" d="M3 3l18 18" /></Wifi>无线连接</label><GlassSwitch id={id + '-wifi'} label="无线连接" checked={wifi} onCheckedChange={setWifi} /></div>
    <div><label htmlFor={id + '-sync'}><SyncIcon data-eu-icon-state="sync" data-on={sync} aria-hidden="true" size={17} />自动同步</label><GlassSwitch id={id + '-sync'} label="自动同步" checked={sync} onCheckedChange={setSync} /></div>
    <div><label htmlFor={id + '-lock'}><Lock data-eu-icon-passive="locked" aria-hidden="true" size={17} />锁定设置</label><GlassSwitch id={id + '-lock'} label="锁定设置" checked disabled /></div>
  </div></GlassScene>
}
function Range() {
  const [value,setValue] = useState(64)
  return <GlassScene><div className="eu-lg-range"><LevelIcon kind="volume" size={19} value={value} /><GlassSlider hideLabel label="音量" value={value} onValueChange={setValue} unit="%" /><div className="eu-lg-range-presets"><GlassButton size="small" variant="ghost" onPress={() => setValue(20)}>轻声</GlassButton><GlassButton size="small" variant="ghost" onPress={() => setValue(64)}>日常</GlassButton><GlassButton size="small" variant="ghost" onPress={() => setValue(90)}>沉浸</GlassButton></div></div></GlassScene>
}
function Segmented() {
  const [value,setValue] = useState('week')
  return <GlassScene><div className="eu-lg-segmented-demo"><div className="eu-lg-bars" aria-hidden="true">{[.38,.7,.53,.95,.66,.86,.5].map((height,index) => <span key={index} style={{height:(value === 'day' ? .65 : value === 'month' ? 1.12 : 1) * height * 72 + 'px'}} />)}</div><GlassSegmented label="时间范围" value={value} onChange={setValue} options={[{value:'day',label:'日'},{value:'week',label:'周'},{value:'month',label:'月'}]} /></div></GlassScene>
}
function Surface() {
  const [saved, setSaved] = useState(false)
  return <GlassScene><GlassSurface className="eu-lg-surface-demo">
    <div className="eu-lg-surface-top"><span className="eu-lg-monogram" aria-hidden="true">E</span><strong>Ethen UI</strong></div>
    <div className="eu-lg-surface-bottom">
      <span><i />可协作</span>
      <FavoriteButton label="收藏 Ethen UI" selected={saved} onPress={() => setSaved(value => !value)} />
    </div>
  </GlassSurface></GlassScene>
}
function ModalDemo() {
  const [name,setName] = useState('新的灵感')
  return <GlassScene><GlassDialog trigger={<><Plus data-eu-icon-action="add" size={16} aria-hidden="true" />新建项目</>} title="新建项目" closeLabel="完成" closeButtonLabel="关闭新建项目"><div className="eu-lg-dialog-form"><GlassField label="项目名称" value={name} onChange={event=>setName(event.target.value)} /><GlassSelect label="可见范围" defaultValue="private"><option value="private">仅自己可见</option><option value="team">团队可见</option></GlassSelect></div></GlassDialog></GlassScene>
}
function SheetDemo() {
  const switchId = useId()
  const [sync,setSync]=useState(true)
  const [value,setValue]=useState(72)
  return <GlassScene><GlassDialog variant="sheet" trigger={<><PanelRightOpen size={16} data-eu-icon-action="reveal" aria-hidden="true" />打开侧边面板</>} title="外观与偏好"><div className="eu-lg-dialog-form"><GlassSelect label="语言" defaultValue="zh"><option value="zh">简体中文</option><option value="en">English</option></GlassSelect><div className="eu-lg-settings"><div><label htmlFor={switchId}>自动同步</label><GlassSwitch id={switchId} label="面板自动同步" checked={sync} onCheckedChange={setSync}/></div></div><GlassSlider label="强度" value={value} onValueChange={setValue} unit="%" /></div></GlassDialog></GlassScene>
}
function TooltipDemo() {
  const [message,setMessage]=useState('')
  const snippet=codeFor('GlassTooltip, GlassButton','<GlassTooltip label="查看组件信息">\n  <GlassButton aria-label="组件信息">信息</GlassButton>\n</GlassTooltip>')
  async function copy() {
    try { await navigator.clipboard.writeText(snippet); setMessage('示例代码已复制') }
    catch { setMessage('请在组件详情中选中代码复制') }
  }
  function download() {
    const url=URL.createObjectURL(new Blob([snippet],{type:'text/plain;charset=utf-8'}))
    const link=document.createElement('a')
    link.href=url; link.download='GlassTooltip.tsx'; link.click()
    setTimeout(()=>URL.revokeObjectURL(url),1000)
    setMessage('已生成 GlassTooltip.tsx')
  }
  return <GlassScene><div className="eu-lg-tooltip-demo">
    <div className="eu-lg-tooltips"><GlassTooltipGroup>
      <GlassTooltip label="复制示例代码到剪贴板">
        <GlassButton size="icon" aria-label="复制" onPress={copy}>{message === '示例代码已复制' ? <SuccessIcon size={18} /> : <Copy size={18} data-eu-icon-action="copy" aria-hidden="true" />}</GlassButton>
      </GlassTooltip>
      <GlassTooltip label="下载组件示例">
        <GlassButton size="icon" aria-label="下载" onPress={download}><Download size={18} data-eu-icon-action="download" aria-hidden="true" /></GlassButton>
      </GlassTooltip>
      <GlassTooltip label="查看组件信息">
        <GlassButton size="icon" aria-label="组件信息" onPress={() => setMessage('提示支持鼠标悬停与键盘焦点')}><Info data-eu-icon-action="info" size={18} aria-hidden="true" /></GlassButton>
      </GlassTooltip>
    </GlassTooltipGroup></div>
    <span className="eu-lg-state" role="status">{message}</span>
  </div></GlassScene>
}
function codeFor(imports: string, content: string, state = '') {
  const hooks = ['useId', 'useState'].filter(hook => state.includes(hook + '('))
  const react = hooks.length ? "import { " + hooks.join(', ') + " } from 'react'\n" : ''
  return react + "import { GlassTheme, type GlassThemeProps, " + imports + " } from '@ethengod/ui/glass'\nimport '@ethengod/ui/glass.css'\n\nexport function Example({ mode }: Pick<GlassThemeProps, 'mode'> = {}) {\n" +
    (state ? state.split('\n').map(line => '  ' + line).join('\n') + '\n' : '') +
    '  return (\n    <GlassTheme mode={mode}>\n' + content.split('\n').map(line => '      ' + line).join('\n') + '\n    </GlassTheme>\n  )\n}'
}
function LoadingPreview() {
  return <SkeletonPreview Placeholder={GlassSkeleton} />
}

export const glassDemos: ShowcaseItem[] = [
  {id:'glass-buttons',title:'按钮',name:'GlassButton',description:'透明镜片、边缘折射与轻微拖动回弹。',source:'Ethen UI',tags:['button','按钮','操作'],Preview:Buttons,code:codeFor('GlassButton','<GlassButton variant="primary" style={{ minInlineSize: "min(100%, 8em)" }}\n  onPress={() => setSaved(!saved)}>\n  {saved ? "已添加" : "添加到项目"}\n</GlassButton>','const [saved, setSaved] = useState(false)')},
  {id:'glass-fields',title:'输入框',name:'GlassField',description:'可编辑、只读与错误状态，保持文字清晰。',source:'Ethen UI',tags:['input','field','输入','表单'],Preview:Fields,code:codeFor('GlassField','<GlassField label="项目名称" value={name}\n  onChange={event => setName(event.target.value)}\n  error={!name.trim() ? "请输入项目名称" : undefined} />','const [name, setName] = useState("Ethen UI")')},
  {id:'glass-select',title:'下拉选择',name:'GlassSelect',description:'菜单是一块独立镜片，选中项不添加冗余圆点。',source:'Ethen UI',tags:['select','下拉','菜单','选择'],Preview:SelectDemo,code:codeFor('GlassSelect','<GlassSelect label="导出画质" value={quality} description="选择输出图像的分辨率。"\n  onChange={event => setQuality(event.target.value)}>\n  <option value="original">原始画质</option>\n  <option value="high">高清 · 1080p</option>\n  <option value="compact">轻量 · 720p</option>\n</GlassSelect>','const [quality, setQuality] = useState("original")')},
  {id:'glass-switch',title:'开关',name:'GlassSwitch',description:'清晰的开关状态与带弹性的拨动。',source:'Ethen UI',tags:['switch','开关','设置'],Preview:Switches,code:codeFor('GlassSwitch','<div style={{ display: "flex", gap: 16, alignItems: "center" }}>\n  <label htmlFor={switchId}>自动同步</label>\n  <GlassSwitch id={switchId} label="自动同步" checked={sync} onCheckedChange={setSync} />\n</div>','const switchId = useId()\nconst [sync, setSync] = useState(true)')},
  { id: 'glass-notes', name: 'GlassTextArea / GlassCheckbox', title: '多行输入与复选', description: '写下照片说明，选择分享时要附上的内容。',
    source: 'Ethen UI', tags: [...keywords.TextArea, ...keywords.Checkbox], Preview: NotesPreview,
    code: `import { GlassTheme, type GlassThemeProps, GlassTextArea, GlassCheckbox } from '@ethengod/ui/glass'
import '@ethengod/ui/glass.css'

export function PhotoNote({ mode }: Pick<GlassThemeProps, 'mode'> = {}) {
  return <GlassTheme mode={mode}>
    <GlassTextArea name="note" label="照片说明" rows={3} characterLimit={80} resize="both" counterMode="always" />
    <GlassCheckbox label="分享时附上说明" name="share" defaultChecked />
  </GlassTheme>
}` },
  {id:'glass-slider',title:'滑块',name:'GlassSlider',description:'按住镜片时更清透，拖动时保持一致取样。',source:'Ethen UI',tags:['slider','range','滑块','音量'],Preview:Range,code:codeFor('GlassSlider','<GlassSlider hideLabel label="音量" value={value} onValueChange={setValue}\n  min={0} max={100} step={1} unit="%" />','const [value, setValue] = useState(64)')},
  {id:'glass-segmented',title:'分段选择',name:'GlassSegmented',description:'一块连续镜片跟随选项移动，方向键可以切换。',source:'Ethen UI',tags:['segmented','分段','互斥','选中层'],Preview:Segmented,code:codeFor('GlassSegmented','<GlassSegmented label="时间范围" value={value} onChange={setValue}\n  options={[\n    { value: "day", label: "日" },\n    { value: "week", label: "周" },\n    { value: "month", label: "月" },\n  ]} />','const [value, setValue] = useState("week")')},
  { id: 'glass-tabs', name: 'GlassTabs', title: '标签页', description: '在最近、浏览和收藏三个内容面板间切换。',
    source: 'Ethen UI', tags: [...keywords.Tabs], Preview: () => <GlassScene>
      <div className="eu-show-workspace">
        <GlassSurface aria-hidden="true" data-eu-glass-static="" className="eu-show-file-shelf" />
        <GlassTabs className="eu-show-tabs-demo" label="创作方式" items={tabSections} />
      </div>
    </GlassScene>, code: `import { GlassTheme, type GlassThemeProps, GlassTabs } from '@ethengod/ui/glass'
import '@ethengod/ui/glass.css'

export function Workspace({ mode }: Pick<GlassThemeProps, 'mode'> = {}) {
  return <GlassTheme mode={mode}>
    <GlassTabs label="创作方式" items={[
      { value: 'recent', label: '最近', content: '组件规范' },
      { value: 'explore', label: '浏览', content: '颜色与间距' },
      { value: 'saved', label: '收藏', content: '交互细节' },
    ]} />
  </GlassTheme>
}` },
  {id:'glass-surface',title:'卡片',name:'GlassSurface',description:'保留原库的边缘折射、指针光层和按压形变。',source:'Ethen UI',tags:['card','surface','卡片','材质'],Preview:Surface,code:codeFor('GlassSurface','<GlassSurface style={{ padding: 24, width: 280 }}>\n  <h3>Ethen UI</h3>\n  <p>灵感随时可得</p>\n</GlassSurface>')},
  {id:'glass-dialog',title:'模态弹窗',name:'GlassDialog',description:'进入与退出时持续显示玻璃材质，支持 Esc 和焦点返回。',source:'Ethen UI',tags:['dialog','modal','弹窗','浮层'],Preview:ModalDemo,code:codeFor('GlassDialog, GlassField','<GlassDialog trigger="新建项目" title="新建项目" closeLabel="完成" closeButtonLabel="关闭新建项目">\n  <GlassField label="项目名称" defaultValue="新的灵感" />\n</GlassDialog>')},
  {id:'glass-sheet',title:'浮动抽屉',name:'GlassDialog · sheet',description:'四边留空、四角圆角，面板内容可以独立滚动。',source:'Ethen UI',tags:['drawer','sheet','抽屉','侧边','面板'],Preview:SheetDemo,code:codeFor('GlassDialog, GlassSlider','<GlassDialog variant="sheet" trigger="打开偏好" title="外观与偏好">\n  <GlassSlider label="强度" value={value} onValueChange={setValue} unit="%" />\n</GlassDialog>','const [value, setValue] = useState(72)')},
  { id: 'glass-popover', name: 'GlassPopover', title: '交互浮层', description: '在原处编辑并保存说明，按 Escape 放弃修改。',
    source: 'Ethen UI', tags: [...keywords.Popover], Preview: EditPreview,
    code: `import { useState } from 'react'
import { GlassTheme, type GlassThemeProps, GlassButton, GlassPopover, GlassTextArea } from '@ethengod/ui/glass'
import '@ethengod/ui/glass.css'

export function Caption({ mode }: Pick<GlassThemeProps, 'mode'> = {}) {
  const [caption, setCaption] = useState('灯塔下的海岸')
  return <GlassTheme mode={mode}>
    <p>{caption}</p>
    <GlassPopover label="编辑照片说明" trigger={<GlassButton>编辑说明</GlassButton>}>
      {({ close }) => <form onSubmit={event => {
        event.preventDefault()
        setCaption(String(new FormData(event.currentTarget).get('caption')))
        close()
      }}>
        <GlassTextArea label="照片说明" name="caption" defaultValue={caption} required maxLength={40} />
        <GlassButton type="submit" variant="primary">保存说明</GlassButton>
      </form>}
    </GlassPopover>
  </GlassTheme>
}` },
  {id:'glass-tooltip',title:'提示',name:'GlassTooltip',description:'轻量玻璃提示，悬停或键盘聚焦时出现。',source:'Ethen UI',tags:['tooltip','提示','悬停'],Preview:TooltipDemo,code:codeFor('GlassTooltip, GlassButton','<GlassTooltip label="查看组件信息">\n  <GlassButton aria-label="组件信息">信息</GlassButton>\n</GlassTooltip>')},
  { id: 'glass-toast', name: 'GlassToastProvider', title: '确认与通知', description: '归档前先确认，试试连续收藏和置顶，再展开通知或查看记录。',
    source: 'Ethen UI', tags: [...keywords.ToastProvider, ...keywords.DialogPanel, 'GlassDialog', 'useGlassToast', 'useGlassToastHistory'], Preview: ToastPreview,
    code: `import { useState } from 'react'
import { GlassTheme, type GlassThemeProps, GlassButton, GlassDialog, GlassToastProvider, useGlassToast, useGlassToastHistory } from '@ethengod/ui/glass'
import '@ethengod/ui/glass.css'

function AlbumAction() {
  const [open, setOpen] = useState(false)
  const [archived, setArchived] = useState<string>()
  const toast = useGlassToast()
  const history = useGlassToastHistory()
  function restore() {
    setArchived(undefined)
    toast.add({ title: '已恢复「海岸」', tone: 'success' })
  }
  function archive() {
    setOpen(false)
    setArchived(toast.add({ title: '已归档「海岸」', tone: 'success', timeout: 8000,
      action: { label: '撤销', onPress: restore } }))
  }
  return <>
    <GlassButton onPress={() => {
      if (!archived) return setOpen(true)
      toast.close(archived)
      restore()
    }}>
      {archived ? '恢复影集' : '归档影集'}
    </GlassButton>
    {history.length > 0 && <details>
      <summary>通知记录 · {history.length}</summary>
      <ol>{history.map(item => <li key={item.id}>{item.title}</li>)}</ol>
    </details>}
    <GlassDialog role="alertdialog" title="归档「海岸」？"
      description="影集将移出最近列表，照片仍会保留。"
      open={open} onOpenChange={setOpen} actions={<>
        <GlassButton variant="primary" onPress={archive}>归档</GlassButton>
      </>} />
  </>
}

export function PhotoArchive({ mode }: Pick<GlassThemeProps, 'mode'> = {}) {
  return <GlassTheme mode={mode}>
    <GlassToastProvider historyDuration={300_000}><AlbumAction /></GlassToastProvider>
  </GlassTheme>
}` },
  { id:'glass-skeleton', title:'骨架加载', name:'GlassSkeleton', description:'低对比度软扫光，静态模式保留玻璃色的占位形状。',
    source:'Ethen UI', tags:['骨架','加载','占位','skeleton'], Preview:LoadingPreview,
    code:codeFor('GlassSkeleton','<section aria-label="封面" aria-busy="true">\n  <GlassSkeleton style={{ width: 68, height: 68, borderRadius: 9 }} />\n</section>') },
  { id: 'glass-menu', name: 'GlassActionMenu', title: '操作菜单', description: '点更多或右键点击照片。键盘聚焦照片后按 Shift + F10。',
    source: 'Ethen UI', tags: [...keywords.ActionMenu, ...keywords.ContextMenu, 'GlassContextMenu'], Preview: () => <GlassScene><MenuPreview /></GlassScene>,
    code: `import { useState } from 'react'
import { GlassTheme, type GlassThemeProps, GlassActionMenu, GlassContextMenu, GlassButton } from '@ethengod/ui/glass'
import '@ethengod/ui/glass.css'

export function PhotoActions({ mode }: Pick<GlassThemeProps, 'mode'> = {}) {
  const [saved, setSaved] = useState(false)
  const actions = {
    label: '照片操作',
    items: [{ id: 'star', label: saved ? '取消收藏' : '收藏照片' }],
    onAction: () => setSaved(value => !value),
  }
  return <GlassTheme mode={mode}>
    <GlassContextMenu {...actions}>{saved ? '已收藏浅滩' : '浅滩'}</GlassContextMenu>
    <GlassActionMenu {...actions} trigger={<GlassButton>更多</GlassButton>} />
  </GlassTheme>
}` },
  { id: 'glass-table', name: 'GlassDataTable', title: '数据表格', description: '按列排序，选择的影集在重新排序后仍保持勾选。',
    source: 'Ethen UI', tags: keywords.DataTable, Preview: () => <GlassScene><TablePreview /></GlassScene>, stageClassName: 'eu-show-table',
    code: `import { useState } from 'react'
import { GlassTheme, type GlassThemeProps, GlassDataTable } from '@ethengod/ui/glass'
import '@ethengod/ui/glass.css'

export function AlbumsTable({ mode }: Pick<GlassThemeProps, 'mode'> = {}) {
  const rows = [{ id: 'a', name: '山野', count: 18 }, { id: 'b', name: '海岸', count: 7 }]
  const [keys, setKeys] = useState<string[]>([])
  return <GlassTheme mode={mode}>
    <GlassDataTable label="影集" defaultSort={{ column: 'album' }} rows={rows} getRowKey={row => row.id}
      getRowLabel={row => row.name} selectOnRowClick selectedKeys={keys} onSelectionChange={setKeys}
      columns={[
        { id: 'album', label: '影集', render: row => row.name, compare: (a, b) => a.name.localeCompare(b.name, 'zh-CN') },
        { id: 'size', label: '张数', isQuantity: true, render: row => row.count, compare: (a, b) => a.count - b.count },
      ]} />
  </GlassTheme>
}` },
  { id: 'glass-dates', name: 'GlassDatePicker', title: '日历与日期选择', description: '可直接键入年月日，或用方向键在月历上选取日期。',
    source: 'Ethen UI', tags: [...keywords.DatePicker, ...keywords.Calendar, 'GlassCalendar'], Preview: ({ enlarged }) => <GlassScene><DatesPreview enlarged={enlarged} Tearoff={GlassSurface} /></GlassScene>,
    code: `import { useState } from 'react'
import { GlassTheme, type GlassThemeProps, GlassCalendar, GlassDatePicker } from '@ethengod/ui/glass'
import '@ethengod/ui/glass.css'

export function Schedule({ mode }: Pick<GlassThemeProps, 'mode'> = {}) {
  const [date, setDate] = useState<string | null>(() => {
    const now = new Date()
    return new Date(now.getTime() - now.getTimezoneOffset() * 60_000).toISOString().slice(0, 10)
  })
  return <GlassTheme mode={mode}>
    <GlassDatePicker label="展览日期" name="opening" value={date} onChange={setDate} />
    <GlassCalendar label="展览月历" value={date} onChange={setDate} />
  </GlassTheme>
}` },
  { id: 'glass-scroll', name: 'GlassScrollArea', title: '滚动区域', description: '在限定高度内浏览影集，支持键盘与拖动滚动条。',
    source: 'Ethen UI', tags: [...keywords.ScrollArea], Preview: () => <GlassScene><ScrollPreview /></GlassScene>,
    code: `import { GlassTheme, type GlassThemeProps, GlassScrollArea } from '@ethengod/ui/glass'
import '@ethengod/ui/glass.css'

export function RecentAlbums({ mode }: Pick<GlassThemeProps, 'mode'> = {}) {
  const albums = ['山野', '海岸', '林间', '风口', '薄雾', '雪线', '云海', '潮汐', '灯塔']
  return <GlassTheme mode={mode}>
    <GlassScrollArea label="最近影集" className="eu-scroll-fade" style={{ maxHeight: 148 }}>
      {albums.map(name => <p key={name}>{name}</p>)}
    </GlassScrollArea>
  </GlassTheme>
}` },
  { id: 'glass-navigation', name: 'GlassPagination', title: '分页导航', description: '返回上级影集，按页浏览照片，用键帽提示键盘操作。',
    source: 'Ethen UI', tags: ['面包屑', '路径', '导航', '快捷键', '键帽', 'GlassBreadcrumb', 'GlassKbd', 'pagination'], Preview: () => <GlassScene><NavigationPreview glass /></GlassScene>,
    code: `import { useState } from 'react'
import { GlassTheme, type GlassThemeProps, GlassBreadcrumb, GlassPagination, GlassKbd } from '@ethengod/ui/glass'
import '@ethengod/ui/glass.css'

export function Album({ mode }: Pick<GlassThemeProps, 'mode'> = {}) {
  const [page, setPage] = useState(1)
  const photos = ['云海', '雪线', '林间', '薄雾']
  return <GlassTheme mode={mode}>
    <GlassBreadcrumb ancestors={[{ label: '影集', href: '/albums' }]} current="山野" />
    <p role="status">{photos[page - 1]}</p>
    <GlassPagination page={page} pageCount={photos.length} onPageChange={setPage} />
    <p><GlassKbd>Tab</GlassKbd> 移动焦点 <GlassKbd>Enter</GlassKbd> 确认</p>
  </GlassTheme>
}` },
]
export default function GlassCollection(props: CollectionControls) {
  return <CollectionBrowser {...props} library="glass" items={glassDemos} />
}
