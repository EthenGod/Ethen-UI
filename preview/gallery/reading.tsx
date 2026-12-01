import { lazy, Suspense, useState, type ReactNode } from 'react'
import { ArrowUpRight, Check, SlidersHorizontal } from 'lucide-react'
import { Field, FieldGroup, SelectField } from '../../src/components/index.js'
import { useTheme } from '../../src/theme.js'
import { ShellButton, ShellDialog, ShellSurface, ShellToggle } from '../shell/skin.js'
import type { LibraryStyle } from './cards.js'
import photo from '../samples/little-bahama-bank.jpg'
import './reading.css'

export const loadGlassReadingFields = () => import('./reading-glass.js')
const GlassReadingFields = lazy(loadGlassReadingFields)
const Transition = lazy(() => import('../../src/motion/content-transition.js').then(
  module => ({ default: module.ContentTransition }),
  // The text remains useful when a stale page can no longer fetch its optional animation.
  () => ({ default: ({ children }: { children: ReactNode }) => <>{children}</> }),
))

export const sizes = [{ id: '14', label: '小号 · 14 px' }, { id: '16', label: '标准 · 16 px' }, { id: '20', label: '大号 · 20 px' }]
export const spacings = [{ id: '1.45', label: '紧凑' }, { id: '1.7', label: '标准' }, { id: '2', label: '宽松' }]
export const initialReading = { title: '潮汐之间', size: '16', spacing: '1.7', caption: true }
export type ReadingSettings = typeof initialReading
export interface ReadingFieldsProps {
  settings: ReadingSettings
  update: (fields: Partial<ReadingSettings>) => void
  layout?: boolean
}

function DefaultFields({ settings, update, layout }: ReadingFieldsProps) {
  if (layout) return <FieldGroup className="eu-reading-layout-fields" legend="行距与图注">
    <SelectField label="正文行距" items={spacings} value={settings.spacing}
      onValueChange={spacing => { if (spacing) update({ spacing }) }} />
    <ShellToggle label="显示图片署名" checked={settings.caption} onChange={caption => update({ caption })} />
  </FieldGroup>
  return <FieldGroup legend="阅读排版">
    <Field label="文档标题" value={settings.title} onValueChange={title => update({ title })} maxLength={64}
      isRequired validationBehavior="aria" error={settings.title.trim() ? undefined : '填写标题后即可打开阅读预览。'} />
    <SelectField label="正文字号" items={sizes} value={settings.size} onValueChange={size => { if (size) update({ size }) }} />
  </FieldGroup>
}

function Proof({ settings, expanded = false }: { settings: ReadingSettings; expanded?: boolean }) {
  return <article className="eu-reading-proof" aria-label="排版样张">
    <figure><img src={photo} alt="巴哈马浅滩上交错的沙脊与海水" />
      {settings.caption && <figcaption>NASA / Little Bahama Bank</figcaption>}
    </figure>
    <div className="eu-reading-text"><h3>{settings.title.trim() || '未命名文档'}</h3>
      <div style={{ fontSize: Number(settings.size), lineHeight: Number(settings.spacing) }}>
        <p>浅色的沙脊在水下延伸，海水从薄荷绿过渡到深蓝。隔着海面，仍能看见潮流留下的纹路。</p>
        {expanded && <p>这幅影像记录了巴哈马浅滩。浅水处的海床清晰可辨，向外延伸的深水区则显出更深的蓝色。</p>}
      </div>
    </div>
  </article>
}

export function ReadingStudio({ library, settings, update }: ReadingFieldsProps & { library: LibraryStyle }) {
  const Fields = library === 'glass' ? GlassReadingFields : DefaultFields
  const [overlay, setOverlay] = useState<'dialog' | 'sheet' | null>(null)
  const [draft, setDraft] = useState(settings)
  const [hasAdjusted, setHasAdjusted] = useState(false)
  const { reducedMotion } = useTheme()
  const summary = spacings.find(item => item.id === settings.spacing)?.label + '行距 · ' + (settings.caption ? '显示署名' : '隐藏署名')
  const feedback = <>{hasAdjusted && <Check size={13} />}{summary}</>
  const changeOverlay = (variant: 'dialog' | 'sheet', open: boolean) => setOverlay(open ? variant : null)
  function apply() {
    update({ spacing: draft.spacing, caption: draft.caption })
    setHasAdjusted(true)
    setOverlay(null)
  }
  return <section className="eu-reading" aria-label="阅读排版试用">
    <ShellSurface className="eu-reading-spread">
      <div className="eu-reading-controls">
        <Fields settings={settings} update={update} />
        <div className="eu-reading-actions">
          <ShellButton data-gallery-focus="reading-preview" variant="primary" size="md" isDisabled={!settings.title.trim()} onPress={() => setOverlay('dialog')}>阅读预览<ArrowUpRight size={15} /></ShellButton>
          <ShellButton data-gallery-focus="reading-layout" variant="secondary" size="md" onPress={() => { setDraft(settings); setOverlay('sheet') }}><SlidersHorizontal size={15} />版面设置</ShellButton>
        </div>
        <div className="eu-reading-summary" role="status" aria-live="polite">
          {!reducedMotion && (overlay === 'sheet' || hasAdjusted)
            ? <Suspense fallback={feedback}><Transition stateKey={summary}>{feedback}</Transition></Suspense>
            : feedback}
        </div>
      </div>
      <Proof settings={settings} />
    </ShellSurface>
    <ShellDialog open={overlay === 'dialog'} onOpenChange={open => changeOverlay('dialog', open)} title="阅读预览"
      closeLabel="关闭阅读预览" className="eu-reading-modal"><Proof settings={settings} expanded /></ShellDialog>
    <ShellDialog open={overlay === 'sheet'} onOpenChange={open => changeOverlay('sheet', open)} title="版面设置"
      variant="sheet" closeLabel="关闭版面设置" className="eu-reading-sheet"
      actions={<ShellButton variant="primary" size="md" onPress={apply}>应用排版</ShellButton>}>
      <Fields layout settings={draft} update={patch => setDraft(previous => ({ ...previous, ...patch }))} />
      <Proof settings={draft} />
    </ShellDialog>
  </section>
}
