import { useEffect, useRef, useState } from 'react'
import { ArrowRight, Check, ChevronRight, Code2, Copy, FileText, Folder, Layers, Minus, MousePointer2, Palette, Plus, RotateCcw, Settings2, Sparkles } from 'lucide-react'
import { Button, EmptyState, Field, Notice, PageHeader, Panel, SelectField, Skeleton, Spinner, StatusBadge, Tabs, ToggleField } from '../src/components/index.js'
import { DataListPage, DetailDrawer, SettingsPage } from '../src/recipes/index.js'
import { AnimatedNumber, BorderBeam, ContentTransition, Reveal, StaggerList } from '../src/motion/index.js'
import { GlassSurface, GlassTheme } from '../src/glass/index.js'
import { ResizableHandle, ResizablePanel, ResizablePanelGroup } from '../src/layout/index.js'
import { useTheme } from '../src/theme.js'

export function CodeBlock({ code, label = 'React + TypeScript' }: { code: string; label?: string }) {
  const [copied, setCopied] = useState(false)
  const [copyError, setCopyError] = useState(false)
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)
  useEffect(() => () => { if (timer.current) clearTimeout(timer.current) }, [])
  async function copy() {
    try {
      await navigator.clipboard.writeText(code)
      setCopied(true)
      setCopyError(false)
      if (timer.current) clearTimeout(timer.current)
      timer.current = setTimeout(() => setCopied(false), 1800)
    } catch {
      setCopyError(true)
    }
  }
  return <div className="eu-demo-code">
    <div className="eu-demo-code-header"><span><Code2 size={14} />{label}</span><Button size="sm" variant="ghost" onPress={() => void copy()} aria-label="复制代码">{copied ? <Check size={14} /> : <Copy size={14} />}{copied ? '已复制' : '复制'}</Button></div>
    <pre><code>{code}</code></pre>
    {copyError && <p className="eu-demo-copy-error" role="status">浏览器未允许复制，可以选中上方文本手动复制。</p>}
  </div>
}

function ButtonExamples() {
  const [pending, setPending] = useState(false)
  const [done, setDone] = useState(false)
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)
  useEffect(() => () => { if (timer.current) clearTimeout(timer.current) }, [])
  function submit() {
    setPending(true)
    setDone(false)
    timer.current = setTimeout(() => { setPending(false); setDone(true) }, 700)
  }
  return <><div className="eu-demo-button-row"><Button onPress={submit} isPending={pending}>{pending ? <Spinner size="sm" color="current" aria-hidden="true" /> : done ? <Check size={16} /> : <Plus size={16} />}{pending ? '创建中' : done ? '已创建' : '创建项目'}</Button><Button variant="secondary" onPress={() => setDone(false)}>次要操作</Button></div><div className="eu-demo-button-row"><Button size="sm" variant="outline" onPress={submit}>描边按钮</Button><Button size="sm" variant="ghost" onPress={submit}>轻量操作<ArrowRight size={14} /></Button><Button size="sm" isDisabled>暂不可用</Button></div><p className="eu-demo-hint" role="status">{done ? '示例项目已创建。' : '点击主按钮，观察等待与完成状态。'}</p></>
}

function FieldExamples() {
  const [name, setName] = useState('我的工作空间')
  return <div className="eu-demo-field-stack"><Field label="工作空间名称" value={name} onValueChange={setName} error={!name.trim() ? '请输入一个名称' : undefined} description="一个容易辨认的名字。" /><Field label="邮箱地址" value="ethen@example.com" isDisabled description="禁用状态仍然清楚可读。" /></div>
}

function SelectionExamples() {
  const [selected, setSelected] = useState(true)
  const [location, setLocation] = useState<string | null>('local')
  return <div className="eu-demo-field-stack"><ToggleField label="自动保存" description="保留每一次有价值的修改。" isSelected={selected} onChange={setSelected} /><SelectField label="默认存储位置" value={location} onValueChange={setLocation} items={[{ id: 'local', label: '本地工作空间' }, { id: 'cloud', label: '云端项目' }, { id: 'archive', label: '归档空间', isDisabled: true }]} /></div>
}

function TabsExamples() {
  return <Tabs defaultSelectedKey="design"><Tabs.ListContainer><Tabs.List aria-label="示例标签页"><Tabs.Tab id="design">设计<Tabs.Indicator /></Tabs.Tab><Tabs.Tab id="develop">开发<Tabs.Indicator /></Tabs.Tab><Tabs.Tab id="deliver">交付<Tabs.Indicator /></Tabs.Tab></Tabs.List></Tabs.ListContainer><Tabs.Panel id="design" className="eu-demo-tab-copy"><Palette size={24} /><h3>先做好一致性</h3><p>颜色、间距与交互已经有了共同语言。</p></Tabs.Panel><Tabs.Panel id="develop" className="eu-demo-tab-copy"><Code2 size={24} /><h3>直接连接业务</h3><p>使用类型明确的控件，把时间留给你的想法。</p></Tabs.Panel><Tabs.Panel id="deliver" className="eu-demo-tab-copy"><Check size={24} /><h3>从实际页面验收</h3><p>验证键盘、表单状态与窄窗表现。</p></Tabs.Panel></Tabs>
}

function FeedbackExamples() {
  const [visible, setVisible] = useState(true)
  return <div className="eu-demo-field-stack"><div className="eu-demo-button-row"><StatusBadge tone="success">已就绪</StatusBadge><StatusBadge tone="warning">待处理</StatusBadge><StatusBadge tone="info">进行中</StatusBadge></div>{visible ? <Notice tone="success" title="设置已保存" action={<Button size="sm" variant="ghost" onPress={() => setVisible(false)}>收起</Button>}>下次打开时会继续使用你的偏好。</Notice> : <Button variant="secondary" onPress={() => setVisible(true)}>重新显示提示</Button>}<div className="eu-demo-skeleton-sample"><Skeleton style={{ width: 38, height: 38, borderRadius: 11 }} /><div><Skeleton style={{ width: '58%', height: 10, borderRadius: 5 }} /><Skeleton style={{ width: '90%', height: 9, borderRadius: 5 }} /></div></div></div>
}

function OverlayExamples() {
  const [open, setOpen] = useState(false)
  return <><div className="eu-demo-overlay-illustration" aria-hidden="true"><span /><span /><i /></div><div className="eu-demo-button-row"><Button variant="secondary" onPress={() => setOpen(true)}>打开详情抽屉<ArrowRight size={15} /></Button></div><p className="eu-demo-hint">支持 Esc 关闭、焦点返回和主题继承。</p><DetailDrawer open={open} onOpenChange={setOpen} title="一个舒服的详情视图" description="让补充内容有自己的空间。"><StatusBadge tone="success">可直接复用</StatusBadge><Field label="项目名称" defaultValue="新的工作空间" /><Notice title="保持当前上下文">关闭后，你会回到刚才的操作位置。</Notice></DetailDrawer></>
}

const gallery = [
  { id: 'button', name: '按钮与操作', nameEn: 'Button', category: '基础控件', content: ButtonExamples },
  { id: 'field', name: '表单与校验', nameEn: 'Field', category: '表单', content: FieldExamples },
  { id: 'selection', name: '选择与开关', nameEn: 'Select / Switch', category: '表单', content: SelectionExamples },
  { id: 'tabs', name: '标签页', nameEn: 'Tabs', category: '导航', content: TabsExamples },
  { id: 'feedback', name: '状态与反馈', nameEn: 'Notice / Skeleton', category: '反馈', content: FeedbackExamples },
  { id: 'overlay', name: '浮层与抽屉', nameEn: 'DetailDrawer', category: '浮层', content: OverlayExamples },
]

export function ComponentsDemo({ search, onClear }: { search: string; onClear: () => void }) {
  const matched = gallery.filter(item => `${item.name} ${item.nameEn} ${item.category}`.toLowerCase().includes(search.trim().toLowerCase()))
  return <div className="eu-demo-page"><PageHeader eyebrow="COMPONENT LIBRARY" title="熟悉的控件，更好的细节。" description="每个示例都可以操作。明暗、密度和强调色会一起变化。" actions={<StatusBadge tone="info">HeroUI v3</StatusBadge>} />{matched.length ? <div className="eu-demo-gallery">{matched.map((item, index) => <Panel key={item.id} title={item.name} description={item.nameEn} action={<span className="eu-demo-card-index">{String(index + 1).padStart(2, '0')}</span>}><item.content /></Panel>)}</div> : <EmptyState title="没有找到这个组件" description="试试搜索“按钮”“表单”或“Tabs”。" action={<Button variant="secondary" onPress={onClear}>清除搜索</Button>} />}</div>
}

const initialSettings = { name: '个人工作空间', location: 'local', autosave: true, notifications: false }
export function SettingsDemo() {
  const [values, setValues] = useState(initialSettings)
  const [saved, setSaved] = useState(initialSettings)
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')
  const [savedMessage, setSavedMessage] = useState('')
  const [simulateFailure, setSimulateFailure] = useState(false)
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)
  useEffect(() => () => { if (timer.current) clearTimeout(timer.current) }, [])
  const dirty = JSON.stringify(values) !== JSON.stringify(saved)
  function update<K extends keyof typeof values>(key: K, value: (typeof values)[K]) {
    setValues(previous => ({ ...previous, [key]: value }))
    setError('')
    setSavedMessage('')
  }
  function save() {
    if (!values.name.trim()) return
    setPending(true)
    setError('')
    setSavedMessage('')
    const snapshot = { ...values }
    timer.current = setTimeout(() => {
      setPending(false)
      if (simulateFailure) setError('示例服务暂时不可用。你的输入已保留，请重试。')
      else { setSaved(snapshot); setSavedMessage('偏好设置已更新') }
    }, 650)
  }
  return <div className="eu-demo-recipe-frame"><div className="eu-demo-recipe-tools"><span>设置页预览</span><Button size="sm" variant={simulateFailure ? 'danger-soft' : 'ghost'} aria-pressed={simulateFailure} onPress={() => setSimulateFailure(value => !value)}>模拟保存失败</Button></div><SettingsPage title="工作空间设置" description="让这里更符合你的习惯。" dirty={dirty} pending={pending} onSave={save} onReset={() => { setValues(saved); setError(''); setSavedMessage('') }} saveError={error} savedMessage={savedMessage}>
    <Panel title="基本信息" description="工作空间的名称和存储偏好。"><div className="eu-demo-settings-grid"><Field label="工作空间名称" name="workspaceName" value={values.name} onValueChange={value => update('name', value)} isRequired isDisabled={pending} error={!values.name.trim() ? '名称不能为空' : undefined} /><SelectField label="存储位置" name="location" value={values.location} onValueChange={value => update('location', value ?? 'local')} isDisabled={pending} items={[{ id: 'local', label: '本地工作空间' }, { id: 'cloud', label: '云端项目' }]} /></div></Panel>
    <Panel title="使用偏好"><ToggleField label="自动保存" name="autosave" description="在编辑过程中保留最近的更改。" isSelected={values.autosave} onChange={value => update('autosave', value)} isDisabled={pending} /><div className="eu-demo-divider" /><ToggleField label="完成后通知" name="notifications" description="较长的任务完成后，显示一条提醒。" isSelected={values.notifications} onChange={value => update('notifications', value)} isDisabled={pending} /></Panel>
  </SettingsPage></div>
}

type Resource = { id: string; title: string; description: string; kind: string; status: string; icon: typeof Layers; time: string }
const resources: Resource[] = [
  { id: 'settings', title: '工作空间设置', description: '偏好、表单与保存反馈', kind: '页面组合', status: 'ready', icon: Settings2, time: '今天' },
  { id: 'asset-list', title: '资源管理列表', description: '搜索、筛选与详情抽屉', kind: '页面组合', status: 'ready', icon: Folder, time: '今天' },
  { id: 'fields', title: '常用表单控件', description: '输入、选择与即时校验', kind: '基础组件', status: 'ready', icon: FileText, time: '昨天' },
  { id: 'colors', title: '主题色与密度', description: '明暗配色和紧凑布局', kind: '设计规范', status: 'ready', icon: Palette, time: '昨天' },
  { id: 'motion', title: '动态数字卡片', description: '连续数值变化与状态切换', kind: '动效组件', status: 'ready', icon: Sparkles, time: '本周' },
  { id: 'command', title: '命令入口草案', description: '待补充快捷操作的业务定义', kind: '项目草稿', status: 'draft', icon: Layers, time: '本周' },
]

export function ListDemo() {
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState('all')
  const [selected, setSelected] = useState<Resource | null>(null)
  const [drawerOpen, setDrawerOpen] = useState(false)
  const [state, setState] = useState<'ready' | 'loading' | 'error'>('ready')
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)
  useEffect(() => () => { if (timer.current) clearTimeout(timer.current) }, [])
  function setPreviewState(value: 'ready' | 'loading' | 'error') {
    if (timer.current) clearTimeout(timer.current)
    timer.current = null
    setState(value)
  }
  function retry() {
    setPreviewState('loading')
    timer.current = setTimeout(() => { timer.current = null; setState('ready') }, 500)
  }
  return <div className="eu-demo-recipe-frame"><div className="eu-demo-recipe-tools"><span>列表页预览</span><div className="eu-demo-button-row">{(['ready', 'loading', 'error'] as const).map(value => <Button key={value} size="sm" variant={state === value ? 'secondary' : 'ghost'} aria-pressed={state === value} onPress={() => setPreviewState(value)}>{({ ready: '就绪', loading: '加载', error: '失败' })[value]}</Button>)}</div></div><DataListPage title="界面资源" description="把常用界面整理在一起，下次直接开始。" items={resources} getKey={item => item.id} getSearchText={item => `${item.title} ${item.description} ${item.kind}`} search={query} onSearchChange={setQuery} filter={{ value: filter, onChange: setFilter, getValue: item => item.status, options: [{ id: 'all', label: '所有状态' }, { id: 'ready', label: '已就绪' }, { id: 'draft', label: '草稿' }] }} selectedKey={drawerOpen ? selected?.id : null} onSelect={item => { setSelected(item); setDrawerOpen(true) }} loading={state === 'loading'} error={state === 'error' ? '暂时无法读取资源，请稍后重试。' : undefined} onRetry={retry}
    listHeader={<div className="eu-demo-list-columns"><span>资源名称</span><span>类型</span><span>状态</span><span>更新</span></div>}
    renderItem={item => <div className="eu-demo-list-columns"><div className="eu-demo-resource-main"><span className="eu-demo-resource-icon"><item.icon size={18} /></span><div><strong>{item.title}</strong><p>{item.description}</p></div></div><span className="eu-demo-resource-kind">{item.kind}</span><StatusBadge tone={item.status === 'ready' ? 'success' : 'warning'}>{item.status === 'ready' ? '已就绪' : '草稿'}</StatusBadge><span className="eu-demo-resource-time">{item.time}<ChevronRight size={14} /></span></div>} />
    <DetailDrawer open={drawerOpen} onOpenChange={setDrawerOpen} title={selected?.title ?? '资源详情'} description={selected?.description}><div className="eu-demo-detail-lead"><span className="eu-demo-resource-icon">{selected && <selected.icon size={22} />}</span><StatusBadge tone={selected?.status === 'ready' ? 'success' : 'warning'}>{selected?.status === 'ready' ? '已就绪' : '草稿'}</StatusBadge></div><dl className="eu-demo-definition-list"><div><dt>分类</dt><dd>{selected?.kind}</dd></div><div><dt>最近更新</dt><dd>{selected?.time}</dd></div><div><dt>资源标识</dt><dd><code>{selected?.id}</code></dd></div></dl><Notice title="保留工作上下文">当前搜索和筛选条件会保留。关闭抽屉即可继续浏览。</Notice></DetailDrawer>
  </div>
}

export function WorkspaceDemo() {
  const [document, setDocument] = useState('overview')
  return <div className="eu-demo-recipe-frame"><div className="eu-demo-recipe-tools"><span>可调工作空间</span><StatusBadge>shadcn/ui</StatusBadge></div><div className="eu-demo-workspace-resizable"><ResizablePanelGroup orientation="horizontal"><ResizablePanel defaultSize="30%" minSize="20%"><div className="eu-demo-workspace-tree"><p>工作空间</p>{[{ id: 'overview', name: '项目概览' }, { id: 'notes', name: '设计笔记' }, { id: 'checklist', name: '验收清单' }].map(item => <button type="button" key={item.id} onClick={() => setDocument(item.id)} aria-current={document === item.id ? 'page' : undefined}><FileText size={15} />{item.name}</button>)}</div></ResizablePanel><ResizableHandle /><ResizablePanel minSize="35%"><div className="eu-demo-workspace-document">{document === 'overview' ? <><span className="eu-demo-eyebrow">WORKSPACE</span><h2>给想法一个开始。</h2><p>应用框架、设置与资源列表已经准备好。接下来，连接属于你的业务。</p><div className="eu-demo-document-note"><Layers size={18} /><span>拖动中间的分隔线，调整工作区比例。也可以聚焦分隔线后使用方向键。</span></div></> : document === 'notes' ? <><span className="eu-demo-eyebrow">DESIGN NOTES</span><h2>保持熟悉，留出个性。</h2><p>让基础控件保持一致。把更鲜明的视觉表达留给首页、内容和有意义的反馈。</p></> : <><span className="eu-demo-eyebrow">CHECKLIST</span><h2>从真正的交互开始。</h2><ul className="eu-demo-check-list"><li><Check size={16} />键盘能完成主要操作</li><li><Check size={16} />失败后保留输入内容</li><li><Check size={16} />窄窗下内容仍可读</li><li><Check size={16} />减少动态效果时仍有反馈</li></ul></>}</div></ResizablePanel></ResizablePanelGroup></div></div>
}

export function RecipesDemo({ selectedTab, onTabChange }: { selectedTab: string; onTabChange: (key: string) => void }) {
  return <div className="eu-demo-page"><div className="eu-demo-section-intro"><p className="eu-demo-eyebrow">PAGE RECIPES</p><h2>一整页，也可以直接复用。</h2><p>控件、布局和反馈一起准备好，业务状态交给你的应用。</p></div><Tabs selectedKey={selectedTab} onSelectionChange={key => onTabChange(String(key))}><Tabs.ListContainer><Tabs.List aria-label="页面组合"><Tabs.Tab id="settings">设置中心<Tabs.Indicator /></Tabs.Tab><Tabs.Tab id="list">资源列表<Tabs.Indicator /></Tabs.Tab><Tabs.Tab id="workspace">工作空间<Tabs.Indicator /></Tabs.Tab></Tabs.List></Tabs.ListContainer><Tabs.Panel id="settings"><SettingsDemo /></Tabs.Panel><Tabs.Panel id="list"><ListDemo /></Tabs.Panel><Tabs.Panel id="workspace"><WorkspaceDemo /></Tabs.Panel></Tabs></div>
}

export function MotionDemo() {
  const [value, setValue] = useState(1280)
  const [replay, setReplay] = useState(0)
  const [tab, setTab] = useState('focus')
  const [beam, setBeam] = useState(true)
  const { reducedMotion } = useTheme()
  return <div className="eu-demo-page"><PageHeader eyebrow="MOTION COLLECTION" title="让变化自然发生。" description="把动效用在反馈与衔接上。所有示例遵循当前的动态效果偏好。" actions={<StatusBadge tone={reducedMotion ? 'neutral' : 'info'}>{reducedMotion ? '减少动态效果' : '动态效果已启用'}</StatusBadge>} /><div className="eu-demo-gallery">
    <Panel title="连续数字" description="Motion Primitives"><div className="eu-demo-number-display"><span>累计完成</span><AnimatedNumber value={value} locales="zh-CN" /><p>每一次变化，都有连续的过程。</p></div><div className="eu-demo-button-row eu-demo-centered"><Button isIconOnly aria-label="减少数值" variant="secondary" onPress={() => setValue(previous => Math.max(0, previous - 128))}><Minus size={16} /></Button><Button variant="secondary" onPress={() => setValue(previous => previous + 128)}><Plus size={16} />增加 128</Button></div></Panel>
    <Panel title="内容过渡" description="ContentTransition"><div className="eu-demo-button-row eu-demo-centered">{[{ id: 'focus', label: '专注' }, { id: 'create', label: '创造' }].map(item => <Button size="sm" key={item.id} variant={tab === item.id ? 'secondary' : 'ghost'} aria-pressed={tab === item.id} onPress={() => setTab(item.id)}>{item.label}</Button>)}</div><ContentTransition stateKey={tab} className="eu-demo-transition-slot"><div className="eu-demo-transition-card"><span className="eu-demo-soft-icon">{tab === 'focus' ? <MousePointer2 size={24} /> : <Sparkles size={24} />}</span><h3>{tab === 'focus' ? '专注眼前的事' : '给想法一点空间'}</h3><p>{tab === 'focus' ? '减少界面的打扰，保留清楚的反馈。' : '从熟悉的组件，开始新的表达。'}</p></div></ContentTransition></Panel>
    <Panel title="依次出现" description="Reveal + StaggerList" action={<Button isIconOnly size="sm" aria-label="重播放入场动画" variant="ghost" onPress={() => setReplay(previous => previous + 1)}><RotateCcw size={16} /></Button>}><Reveal key={replay} once={false}><StaggerList className="eu-demo-stagger-list">{[{ icon: Layers, name: '选择一组控件', text: '使用统一的基础接口' }, { icon: Palette, name: '应用项目主题', text: '让配色和密度保持一致' }, { icon: Check, name: '连接业务状态', text: '从真实交互完成验收' }].map(item => <div className="eu-demo-stagger-item" key={item.name}><span className="eu-demo-soft-icon"><item.icon size={18} /></span><div><strong>{item.name}</strong><p>{item.text}</p></div></div>)}</StaggerList></Reveal></Panel>
    <Panel title="克制的强调" description="Magic UI BorderBeam"><div className="eu-demo-beam-card"><Sparkles size={25} /><h3>留给值得注意的内容。</h3><p>在需要强调的位置，按需加入边缘光效。</p>{beam && <BorderBeam duration={8} size={70} colorFrom="#a89dff" colorTo="#635bdf" />}</div><ToggleField label="显示边缘光效" isSelected={beam} onChange={setBeam} /></Panel>
  </div></div>
}

export function GlassDemo() {
  const { resolvedMode } = useTheme()
  const [effects, setEffects] = useState(true)
  const [notifications, setNotifications] = useState(true)
  return <div className="eu-demo-page"><PageHeader eyebrow="MATERIAL EXPLORATION" title="轻盈，也能触手可及。" description="独立加载的玻璃材质。透光、折射与指针反馈，保留在真正需要的地方。" actions={<StatusBadge>可选材质</StatusBadge>} /><GlassTheme mode={resolvedMode} effects={effects} className="eu-demo-glass-stage"><div className="eu-demo-glass-orb eu-demo-glass-orb-one" /><div className="eu-demo-glass-orb eu-demo-glass-orb-two" /><div className="eu-demo-glass-lines" /><div className="eu-demo-glass-caption"><span>GLASS STUDY / 01</span><p>透过表面，看见层次。</p></div><GlassSurface className="eu-demo-glass-card"><div className="eu-demo-glass-card-icon"><Layers size={23} /></div><h2>给界面一点轻盈。</h2><p>按住空白区域，轻轻移动。<br />光线会跟随指针，材质会自然回弹。</p><div className="eu-demo-glass-control"><ToggleField label="完成后通知" isSelected={notifications} onChange={setNotifications} /></div><Button onPress={() => setNotifications(value => !value)} variant="secondary">{notifications ? '通知已开启' : '通知已关闭'}<ArrowRight size={16} /></Button></GlassSurface><GlassSurface className="eu-demo-glass-mini"><span className="eu-demo-glass-mini-dot" /><div><strong>材质研究</strong><p>透明、折射、回弹</p></div></GlassSurface></GlassTheme><div className="eu-demo-glass-options"><div><strong>指针与折射反馈</strong><p>关闭可选运行时后，保留静态玻璃样式。</p></div><ToggleField label="启用材质效果" isSelected={effects} onChange={setEffects} /></div></div>
}

const starterCode = `import type { FormEvent } from 'react'
import { Theme, Field, Button } from '@ethengod/ui'
import '@ethengod/ui/styles.css'

type Props = {
  name: string
  onNameChange: (value: string) => void
  onSave: (event: FormEvent<HTMLFormElement>) => void
}

export function ProjectSettings({ name, onNameChange, onSave }: Props) {
  return (
    <Theme mode="system" accent="indigo">
      <form onSubmit={event => { event.preventDefault(); onSave(event) }}>
        <Field label="项目名称" name="project" isRequired
          value={name} onValueChange={onNameChange} />
        <Button type="submit">保存</Button>
      </form>
    </Theme>
  )
}`

const aiPrompt = `请使用 Ethen UI 完成这个项目的界面。

先读 AI_INTEGRATION.md 和 catalog.json。
优先复用已有页面组合，再选择基础组件。
使用统一的 Theme，保留业务状态、校验和保存逻辑。
只在需要时引入 /motion、/glass 或 /layout。
验证键盘、窄窗、明暗模式和减少动态效果。
报告实际验证结果，不把计划中的能力当成已有功能。`

export function AiDemo() {
  return <div className="eu-demo-page"><PageHeader eyebrow="BUILT FOR YOUR WORKFLOW" title="下一次，把规范一起交给 AI。" description="让组件的选择、接入与验证都有依据。把重复的 UI 工作留在组件库里。" actions={<StatusBadge tone="success">文档随包交付</StatusBadge>} /><div className="eu-demo-ai-grid"><Panel title="从一段需求开始" description="复制这段说明，连同项目目标交给 AI。"><CodeBlock code={aiPrompt} label="AI 接入提示词" /></Panel><Panel title="清楚的阅读顺序"><ol className="eu-demo-reading-list"><li><span>01</span><div><strong>AI_INTEGRATION.md</strong><p>安装方法、默认规则和验收步骤。</p></div></li><li><span>02</span><div><strong>catalog.json</strong><p>组件用途、公开入口与依赖关系。</p></div></li><li><span>03</span><div><strong>COMPONENTS.md / RECIPES.md</strong><p>实际 API、状态和完整组合示例。</p></div></li><li><span>04</span><div><strong>类型与实际预览</strong><p>确认参数与运行行为，再连接业务。</p></div></li></ol></Panel></div><Panel title="使用自己的入口" description="基础控件从主入口导入，额外效果按需引入。"><CodeBlock code={starterCode} /><div className="eu-demo-import-grid"><div><code>@ethengod/ui</code><span>主题、基础控件与自有组合</span></div><div><code>@ethengod/ui/recipes</code><span>应用框架、设置与列表详情</span></div><div><code>@ethengod/ui/motion</code><span>连续数字、内容过渡与入场</span></div><div><code>@ethengod/ui/glass</code><span>需要时再启用的玻璃材质</span></div></div></Panel></div>
}
