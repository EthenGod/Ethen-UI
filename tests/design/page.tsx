import { useState, type ComponentType } from 'react'
import { createRoot } from 'react-dom/client'
import { Theme, type Accent, type Density } from '../../src/index.js'
import { GlassTheme } from '../../src/glass/index.js'
import { Controls, GlassStates, MotionCase } from './controls.js'
import { cases as caseNames } from '../../scripts/design-coverage.mjs'
import { Recipes } from './recipes.js'
import { DrawerGesture } from './drawer-gesture.js'
import '@ethengod/ui/styles.css'
import '@ethengod/ui/glass.css'
import './review.css'

interface CoverProps {
  title: string; format: string; buttonState: 'ready'; onTitleChange: (v: string) => void; onFormatChange: (v: string) => void; onPreview: () => void
}
const programs = import.meta.glob<Record<string, ComponentType<{ mode?: 'light' | 'dark' }>>>(['../../artifacts/examples-check/*.tsx', '../../artifacts/design-programs/*.tsx'], { eager: true })
const starter = import.meta.glob<Record<string, ComponentType<{ initialValues: { name: string; notifications: boolean }; save: () => Promise<void> }>>>('../../registry/settings-starter.tsx', { eager: true })
const examples = Object.fromEntries(Object.entries(programs).map(([path, module]) => {
  const entry = Object.entries(module).find(([, value]) => typeof value === 'function')
  if (!entry) throw new Error('Missing example component in ' + path)
  return [path.split('/').at(-1)!.slice(0, -4), entry[1]]
}))
const cases = { controls: '表单与反馈', list: '列表与详情', settings: '项目设置', motion: '动效', glass: '玻璃状态', starter: 'Registry 设置示例' }
const params = new URLSearchParams(location.search)
const id = params.get('case') || 'controls'
const drawerPlacement = (['left', 'right', 'top', 'bottom'] as const).find(side => side === params.get('drawer'))
const mode = params.get('mode') === 'dark' ? 'dark' : 'light'
const accent = (params.get('accent') || 'blue') as Accent
const density: Density = params.get('density') === 'compact' ? 'compact' : 'comfortable'
function Program({ name }: { name: string }) {
  const [title, setTitle] = useState('潮汐')
  const [format, setFormat] = useState('3:2')
  const [previewed, preview] = useState(false)
  const Example = examples[name]
  if (!Example) throw new Error('Unknown example ' + name)
  if (name === 'manual-glass') return <GlassTheme mode={mode} className="eu-review-glass"><Example /></GlassTheme>
  if (name === 'manual-layout') return <div style={{ height: 180 }}><Example /></div>
  if (!name.endsWith('-cover-sample')) return <Example mode={mode} />
  const Cover = Example as ComponentType<CoverProps>
  const form = <div className="eu-review-cover"><Cover title={title} format={format} buttonState="ready" onTitleChange={setTitle} onFormatChange={setFormat} onPreview={() => preview(true)} />
    {previewed && <output>{title}</output>}</div>
  return name.startsWith('glass-') ? <GlassTheme mode={mode}>{form}</GlassTheme> : form
}
function ControlsPage() {
  const options = [...Object.keys(cases), ...Object.keys(examples)]
  const labels: Record<string,string> = caseNames
  const next = new URLSearchParams(params)
  next.set('mode', mode === 'light' ? 'dark' : 'light')
  const Starter = Object.values(starter)[0].SettingsStarter
  return <><header className="eu-review-nav" data-mode={mode}>
    <label>巡检项目 <select aria-label="巡检项目" value={id} onChange={e => { params.set('case', e.target.value); location.search = params.toString() }}>
      {options.map(key => <option key={key} value={key}>{labels[key] ?? key}</option>)}</select></label>
    <a href={'?' + next.toString()}>切换明暗</a><a href="../">展厅</a>
  </header><Theme mode={mode} accent={accent} density={density} motion={params.has('reduced') ? 'reduced' : 'system'} data-review-case={id}>
    {id === 'controls' && drawerPlacement ? <DrawerGesture placement={drawerPlacement} /> : id === 'controls' ? <Controls /> : id === 'motion' ? <MotionCase /> : id === 'list' || id === 'settings' ? <Recipes initial={id} />
      : id === 'glass' ? <GlassStates mode={mode} effects={!params.has('static')} /> : id === 'starter'
      ? <Starter initialValues={{ name: '潮汐', notifications: true }} save={() => Promise.resolve()} /> : <div className="eu-review-program"><Program name={id} /></div>}
  </Theme></>
}
createRoot(document.getElementById('root')!).render(<ControlsPage />)
