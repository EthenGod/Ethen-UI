import.meta.glob("../../ethen-fonts/fonts.css", { eager: true })
import { useState, type ComponentType } from 'react'
import { createRoot } from 'react-dom/client'
import { Theme, type Accent, type Density } from '../../src/index.js'
import { GlassTheme } from '../../src/glass/index.js'
import { Foundations } from './foundations.js'
import { SearchCase } from './search.js'
import { AlbumReview, NarrowFields } from './narrow-fields.js'
import { AlbumSelect } from './album-select.js'
import { AlbumActions, AlbumFeedback, AlbumHints, AlbumLevels, AlbumPermissions, AlbumTools, Controls, GlassStates, ManualTabs, MotionCase, TransferProgress } from './controls.js'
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
const pagedList = import.meta.glob<{ PagedList: ComponentType<{
  ancestors: { label: string; href: string }[]; current: string; items: number[]
  getKey: (n: number) => number; renderItem: (n: number) => string
}> }>('../../registry/paged-list.tsx', { eager: true })
const examples = Object.fromEntries(Object.entries(programs).map(([path, module]) => {
  const entry = Object.entries(module).find(([, value]) => typeof value === 'function')
  if (!entry) throw new Error('Missing example component in ' + path)
  return [path.split('/').at(-1)!.slice(0, -4), entry[1]]
}))
const pages = ['controls', 'foundations', 'glass-foundations', 'list', 'settings', 'motion', 'glass', 'starter', 'paged-list', 'inline-and-global', 'glass-inline-and-global']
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
function PagedListCase() {
  const [total, setTotal] = useState(25)
  const { PagedList } = Object.values(pagedList)[0]
  return <>
    <div className="eu-review-line">
      <input aria-label="筛选记录" onChange={event => setTotal(event.target.value ? 20 : 25)} />
      {[25, 20, 6, 0].map(n => <button type="button" key={n} onClick={() => setTotal(n)}>显示 {n} 条</button>)}
    </div>
    <PagedList current="文件" ancestors={[{ label: '目录', href: '/files' }]}
      items={Array.from({ length: total }, (_, i) => i + 1)} getKey={n => n} renderItem={n => '记录 ' + n} />
  </>
}
function ReviewCase() {
  if (id === 'foundations') return <Foundations />
  if (id === 'glass-foundations') return <GlassTheme mode={mode} effects={!params.has('static')} className="eu-review-glass">
    <Foundations glass />
  </GlassTheme>
  if (id === 'paged-list') return <PagedListCase />
  if (id === 'controls') {
    if (params.has('actions')) return <AlbumActions glass={params.has('glass')} />
    if (params.has('sizing')) return <AlbumReview />
    if (params.has('narrow')) return <NarrowFields glass={params.has('glass')} />
    if (params.has('album-select')) return <AlbumSelect compound={params.has('compound')} editable={params.has('editable')} />
    if (params.has('hints')) return <AlbumHints glass={params.has('glass')} />
    if (params.has('levels')) return <AlbumLevels />
    if (params.has('feedback')) return <AlbumFeedback />
    if (params.has('tools')) return <AlbumTools />
    if (params.has('progress')) {
      return <Theme mode={mode} motion={params.has('quiet') ? 'reduced' : 'system'}><TransferProgress /></Theme>
    }
    if (params.has('accordion')) return <AlbumPermissions />
    if (params.has('tabs')) return <ManualTabs />
    if (drawerPlacement) return <DrawerGesture placement={drawerPlacement} />
    return <Controls />
  }
  if (id === 'motion') return <MotionCase />
  if (id === 'list' || id === 'settings') return <Recipes initial={id} />
  if (id.endsWith('inline-and-global')) return <SearchCase glass={id.startsWith('glass-')} mode={mode} />
  if (id === 'glass') return <GlassStates mode={mode} effects={!params.has('static')} />
  if (id === 'starter') {
    const Starter = Object.values(starter)[0].SettingsStarter
    return <Starter initialValues={{ name: '潮汐', notifications: true }} save={() => Promise.resolve()} />
  }
  return <div className="eu-review-program"><Program name={id} /></div>
}

function ControlsPage() {
  const options = [...pages, ...Object.keys(examples)]
  const labels: Record<string,string> = caseNames
  const next = new URLSearchParams(params)
  next.set('mode', mode === 'light' ? 'dark' : 'light')
  return <><header className="eu-review-nav" data-mode={mode}>
    <label>巡检项目 <select aria-label="巡检项目" value={id} onChange={e => { params.set('case', e.target.value); location.search = params.toString() }}>
      {options.map(key => <option key={key} value={key}>{labels[key] ?? key}</option>)}</select></label>
    <a href={'?' + next.toString()}>切换明暗</a><a href="../">展厅</a>
  </header><Theme mode={mode} accent={accent} density={density} motion={params.has('reduced') ? 'reduced' : 'system'} data-review-case={id}>
    <ReviewCase />
  </Theme></>
}
createRoot(document.getElementById('root')!).render(<ControlsPage />)
