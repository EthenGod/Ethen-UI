import { StrictMode, useEffect, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { ArrowRight, ArrowUpRight, Bot, Box, Check, ChevronRight, Code2, Droplets, Layers, LayoutDashboard, Monitor, Moon, PanelsTopLeft, Settings2, SlidersHorizontal, Sparkles, Sun } from 'lucide-react'
import catalog from '../catalog.json'
import { Button, Field, Panel, SearchInput, SelectField, ToggleField } from '../src/components/index.js'
import { Theme, type Accent, type ColorMode, type Density } from '../src/theme.js'
import { AppShell } from '../src/recipes/index.js'
import { MotionProvider } from '../src/motion/index.js'
import { AiDemo, ComponentsDemo, GlassDemo, MotionDemo, RecipesDemo } from './demo-sections.js'
import '../src/styles.css'
import '../src/glass/glass.css'
import './preview.css'

const coreComponentCount = catalog.entries.filter(entry => entry.category === 'primitive' || entry.category === 'composition').length

const navigation = [
  { id: 'overview', label: '总览', icon: <LayoutDashboard /> },
  { id: 'components', label: '基础组件', icon: <Box />, badge: String(coreComponentCount) },
  { id: 'recipes', label: '页面组合', icon: <PanelsTopLeft /> },
  { id: 'motion', label: '动效', icon: <Sparkles /> },
  { id: 'glass', label: '玻璃材质', icon: <Droplets /> },
  { id: 'ai', label: 'AI 接入', icon: <Bot /> },
]

function Brand() {
  return <div className="eu-demo-brand"><div className="eu-demo-brand-symbol" aria-hidden="true"><i /><i /><i /><i /></div><span>Ethen<span>UI</span></span><small>0.1</small></div>
}

function LivePreview() {
  const [name, setName] = useState('我的工作空间')
  const [location, setLocation] = useState<string | null>('overview')
  const [autosave, setAutosave] = useState(true)
  const [saved, setSaved] = useState(false)
  return <Panel className="eu-demo-live-panel" title="试着点一点" description="一套控件，恰到好处的反馈。" action={<span className="eu-demo-live-label"><i />交互预览</span>}>
    <div className="eu-demo-live-fields"><Field label="工作空间名称" value={name} onValueChange={value => { setName(value); setSaved(false) }} error={!name.trim() ? '给工作空间起个名字吧' : undefined} /><SelectField label="打开后显示" value={location} onValueChange={value => { setLocation(value); setSaved(false) }} items={[{ id: 'overview', label: '项目概览' }, { id: 'recent', label: '最近使用' }, { id: 'blank', label: '空白工作区' }]} /></div>
    <div className="eu-demo-divider" /><ToggleField label="自动保存更改" description="每次调整，都被妥善保留。" isSelected={autosave} onChange={value => { setAutosave(value); setSaved(false) }} />
    <div className="eu-demo-live-footer"><span role="status">{saved ? '偏好已更新' : '随当前主题一起变化'}</span><Button size="sm" isDisabled={!name.trim()} onPress={() => setSaved(true)}>{saved ? <Check size={15} /> : <Settings2 size={15} />}{saved ? '已保存' : '更新偏好'}</Button></div>
  </Panel>
}

function Overview({ navigate, openRecipe, accent, onAccentChange }: { navigate: (id: string) => void; openRecipe: (id: string) => void; accent: Accent; onAccentChange: (accent: Accent) => void }) {
  return <div className="eu-demo-page eu-demo-overview">
    <div className="eu-demo-overview-heading"><div><p className="eu-demo-eyebrow"><span />YOUR INTERFACE, READY.</p><h1>好界面，从这里开始。</h1><p>熟悉的控件，自然的交互。<br className="eu-demo-mobile-break" />把时间留给你的下一个想法。</p></div><div className="eu-demo-heading-actions"><Button variant="secondary" onPress={() => navigate('recipes')}>查看页面组合</Button><Button onPress={() => navigate('components')}>浏览组件<ArrowRight size={16} /></Button></div></div>
    <div className="eu-demo-stat-grid">{[
      { label: '基础与组合控件', value: coreComponentCount, note: 'HeroUI 的可靠基础', icon: Box },
      { label: '完整页面结构', value: '04', note: '从框架到详情抽屉', icon: PanelsTopLeft },
      { label: '统一主题色', value: '03', note: '明暗与密度一起适配', icon: PaletteIcon },
      { label: '独立扩展入口', value: '02', note: '动效和玻璃按需启用', icon: Sparkles },
    ].map(item => <div className="eu-demo-stat" key={item.label}><div><span>{item.label}</span><item.icon size={17} /></div><strong>{item.value}</strong><p>{item.note}</p></div>)}</div>
    <div className="eu-demo-overview-grid"><LivePreview /><div className="eu-demo-system-card"><div className="eu-demo-system-top"><span className="eu-demo-system-label"><Layers size={15} />ONE DESIGN LANGUAGE</span><span className="eu-demo-system-mark">E.</span></div><h2>组合起来，<br />就是你的界面。</h2><p>主题、控件、页面与动效，<br />在同一套规范里协作。</p><div className="eu-demo-system-stack" aria-hidden="true"><div><span><Box size={15} />基础控件</span><small>HeroUI</small></div><div><span><PanelsTopLeft size={15} />页面结构</span><small>Ethen UI</small></div><div><span><Sparkles size={15} />交互动效</span><small>按需加载</small></div></div><button type="button" className="eu-demo-system-link" onClick={() => navigate('ai')}>了解如何接入<ArrowUpRight size={16} /></button></div></div>
    <div className="eu-demo-section-heading"><div><h2>从一个完整页面开始</h2><p>常用结构已经整理好，连接业务就能继续。</p></div><Button variant="ghost" size="sm" onPress={() => navigate('recipes')}>查看全部<ArrowRight size={15} /></Button></div>
    <div className="eu-demo-recipe-cards">{[
      { id: 'settings', name: '设置中心', text: '偏好、校验与保存状态', icon: Settings2 },
      { id: 'list', name: '资源列表', text: '搜索、筛选与详情查看', icon: Layers },
      { id: 'workspace', name: '工作空间', text: '可调整的多栏布局', icon: PanelsTopLeft },
    ].map(item => <button type="button" key={item.id} className="eu-demo-recipe-card" onClick={() => openRecipe(item.id)}><div className={`eu-demo-miniature eu-demo-miniature-${item.id}`} aria-hidden="true"><div className="eu-demo-mini-nav"><i /><i /><i /></div><div className="eu-demo-mini-content"><b /><span /><span /><span /></div>{item.id === 'settings' && <div className="eu-demo-mini-switches"><i /><i /></div>}{item.id === 'list' && <div className="eu-demo-mini-badges"><i /><i /><i /></div>}</div><div className="eu-demo-recipe-card-copy"><span><item.icon size={17} />{item.name}</span><ChevronRight size={16} /><p>{item.text}</p></div></button>)}</div>
    <div className="eu-demo-bottom-bar"><div><span className="eu-demo-soft-icon"><PaletteIcon size={18} /></span><div><strong>让它更像你的界面。</strong><p>试试不同的强调色，所有组件会一起响应。</p></div></div><div className="eu-demo-accent-picker" role="group" aria-label="选择强调色">{([{ id: 'indigo', label: '鸢尾紫', color: '#635bdf' }, { id: 'teal', label: '松石绿', color: '#087d73' }, { id: 'rose', label: '蔷薇粉', color: '#bd3864' }] as const).map(item => <button key={item.id} type="button" title={item.label} aria-label={item.label} aria-pressed={accent === item.id} style={{ backgroundColor: item.color }} onClick={() => onAccentChange(item.id)}>{accent === item.id && <Check size={13} />}</button>)}</div></div>
  </div>
}

function PaletteIcon({ size = 17 }: { size?: number }) { return <SlidersHorizontal size={size} /> }

function PreviewApp() {
  const [page, setPage] = useState('overview')
  const [recipe, setRecipe] = useState('settings')
  const [mode, setMode] = useState<ColorMode>('system')
  const [density, setDensity] = useState<Density>('comfortable')
  const [accent, setAccent] = useState<Accent>('indigo')
  const [reducedMotion, setReducedMotion] = useState(false)
  const [search, setSearch] = useState('')
  const activePage = navigation.find(item => item.id === page) ?? navigation[0]
  useEffect(() => { document.title = `${activePage.label} — Ethen UI` }, [activePage.label])
  function navigate(id: string) { setPage(id); if (id !== 'components') setSearch('') }
  function openRecipe(id: string) { setRecipe(id); navigate('recipes') }
  return <Theme className="eu-preview-root" mode={mode} density={density} accent={accent} motion={reducedMotion ? 'reduced' : 'system'}><MotionProvider reducedMotion={reducedMotion ? 'always' : 'user'}><AppShell brand={<Brand />} items={navigation} activeItem={page} onNavigate={navigate} footer={<><div className="eu-demo-sidebar-note"><span><Code2 size={17} /></span><strong>为你的下一个项目</strong><p>从一致的界面开始。</p><button type="button" onClick={() => navigate('ai')}>接入指南<ArrowUpRight size={14} /></button></div><div className="eu-demo-sidebar-bottom"><span className="eu-demo-avatar">E</span><div><strong>个人组件工作台</strong><span>Ethen UI / v0.1.0</span></div><i title="本地交互预览" /></div></>}
    header={<><div className="eu-demo-breadcrumb"><span>工作台</span><ChevronRight size={12} /><strong>{activePage.label}</strong></div><div className="eu-demo-toolbar"><SearchInput className="eu-demo-global-search" label="搜索组件" placeholder="搜索组件…" value={search} onValueChange={value => { setSearch(value); if (value) setPage('components') }} /><div className="eu-demo-mode-picker" role="group" aria-label="显示模式">{([{ id: 'light', label: '浅色模式', icon: Sun }, { id: 'dark', label: '深色模式', icon: Moon }, { id: 'system', label: '跟随系统', icon: Monitor }] as const).map(item => <button key={item.id} type="button" aria-label={item.label} title={item.label} aria-pressed={mode === item.id} onClick={() => setMode(item.id)}><item.icon size={15} /></button>)}</div><Button isIconOnly size="sm" variant={density === 'compact' ? 'secondary' : 'ghost'} aria-label="紧凑布局" aria-pressed={density === 'compact'} onPress={() => setDensity(value => value === 'compact' ? 'comfortable' : 'compact')}><SlidersHorizontal size={16} /></Button><Button isIconOnly size="sm" variant={reducedMotion ? 'secondary' : 'ghost'} aria-label="减少动态效果" aria-pressed={reducedMotion} onPress={() => setReducedMotion(value => !value)}><Sparkles size={16} /></Button></div></>}
  >{page === 'overview' ? <Overview navigate={navigate} openRecipe={openRecipe} accent={accent} onAccentChange={setAccent} /> : page === 'components' ? <ComponentsDemo search={search} onClear={() => setSearch('')} /> : page === 'recipes' ? <RecipesDemo selectedTab={recipe} onTabChange={setRecipe} /> : page === 'motion' ? <MotionDemo /> : page === 'glass' ? <GlassDemo /> : <AiDemo />}<footer className="eu-demo-page-footer"><span>Ethen UI</span><span>Build with intention.</span></footer></AppShell></MotionProvider></Theme>
}

createRoot(document.getElementById('root')!).render(<StrictMode><PreviewApp /></StrictMode>)
