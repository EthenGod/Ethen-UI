import { lazy, useCallback, useRef, useState, type Ref } from 'react'
import { SuccessIcon } from './success-icon.js'
import { ArrowUpRight, PanelRightOpen } from '../../src/vendor/icons/index.js'
import { Field, FieldGroup, SelectField } from '../../src/components/index.js'
import { ShellButton, ShellDialog, ShellSurface, ShellToggle } from '../shell/skin.js'
import type { LibraryStyle } from './cards.js'
import photo from '../samples/little-bahama-bank.jpg'
import './reading.css'

export const loadGlassReadingFields = () => import('./reading-glass.js')
const GlassReadingFields = lazy(loadGlassReadingFields)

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

function Proof({ settings, expanded = false, imageDraggable, ref }: { settings: ReadingSettings; expanded?: boolean; imageDraggable?: boolean; ref?: Ref<HTMLElement> }) {
  return <article ref={ref} className="eu-reading-proof" aria-label="排版样张">
    <figure><img src={photo} draggable={imageDraggable} alt="巴哈马浅滩上交错的沙脊与海水" />
      <figcaption data-eu-selectable="" aria-hidden={!settings.caption || undefined}>NASA / Little Bahama Bank</figcaption>
    </figure>
    <div className="eu-reading-text" data-eu-selectable=""><h3><span className="eu-reflow-text">{settings.title.trim() || '未命名文档'}</span></h3>
      <div style={{ fontSize: Number(settings.size), lineHeight: Number(settings.spacing) }}>
        <p><span className="eu-reflow-text">浅色的沙脊在水下延伸，海水从薄荷绿过渡到深蓝。隔着海面，仍能看见潮流留下的纹路。</span></p>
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
  const feedback = hasAdjusted
    ? '已应用' + spacings.find(item => item.id === settings.spacing)?.label + '行距，' + (settings.caption ? '显示署名' : '隐藏署名')
    : ''
  const opening = useRef<{ target: HTMLElement } | null>(null)
  function openLayer(variant: 'dialog' | 'sheet', target: Element) {
    opening.current = library === 'glass' && target instanceof HTMLElement ? { target } : null
    if (variant === 'sheet') { setHasAdjusted(false); setDraft(settings) }
    setOverlay(variant)
  }
  const panelContent = useCallback((proof: HTMLElement | null) => {
    if (!proof) return
    const panel = proof.closest('[role="dialog"]')
    const doc = proof.ownerDocument
    const win = doc.defaultView
    return () => {
      const session = opening.current
      if (!win || !panel || !session || (doc.activeElement !== doc.body && !panel.contains(doc.activeElement))) return
      // An interrupted controlled overlay can leave focus on body. Wait for the
      // actual content to unmount and let React Aria or a newer interaction win.
      const events = new win.AbortController()
      const cancel = () => events.abort()
      const options = { capture: true, signal: events.signal }
      doc.addEventListener('focusin', cancel, options)
      doc.addEventListener('pointerdown', cancel, options)
      doc.addEventListener('keydown', cancel, options)
      win.requestAnimationFrame(() => {
        const interrupted = events.signal.aborted
        cancel()
        if (!interrupted && opening.current === session && !proof.isConnected && session.target.isConnected
          && doc.hasFocus() && doc.activeElement === doc.body && !doc.querySelector('[role="dialog"], [role="alertdialog"], dialog[open]')) {
          session.target.focus({ preventScroll: true })
        }
      })
    }
  }, [])
  const changeOverlay = (variant: 'dialog' | 'sheet', open: boolean) => setOverlay(open ? variant : null)
  function apply() {
    update({ spacing: draft.spacing, caption: draft.caption })
    setHasAdjusted(true)
    setOverlay(null)
  }
  return <section className="eu-reading" aria-label="阅读排版试用" data-eu-reading-layer={overlay ?? undefined}>
    <ShellSurface className="eu-reading-spread" data-eu-glass-host={library === 'glass' ? 'surface' : undefined}>
      <div className="eu-reading-controls">
        <Fields settings={settings} update={update} />
        <div className="eu-reading-actions">
          <ShellButton data-gallery-focus="reading-preview" aria-haspopup="dialog" variant="primary" size="md" isDisabled={!settings.title.trim()} onPress={event => openLayer('dialog', event.target)}>阅读预览<ArrowUpRight data-eu-icon-action="launch" size={16} aria-hidden="true" /></ShellButton>
          <ShellButton data-gallery-focus="reading-layout" aria-haspopup="dialog" variant="secondary" size="md" onPress={event => openLayer('sheet', event.target)}>{hasAdjusted ? <SuccessIcon size={16} /> : <PanelRightOpen size={16} data-eu-icon-action="reveal" aria-hidden="true" />}版面设置</ShellButton>
        </div>
        <span className="eu-suite-sr" role="status">{feedback}</span>
      </div>
      <Proof settings={settings} imageDraggable={library === 'glass' ? false : undefined} />
    </ShellSurface>
    <ShellDialog open={overlay === 'dialog'} onOpenChange={open => changeOverlay('dialog', open)} title="阅读预览"
      closeLabel="关闭阅读预览" className="eu-reading-modal"><Proof ref={panelContent} settings={settings} expanded /></ShellDialog>
    <ShellDialog open={overlay === 'sheet'} onOpenChange={open => changeOverlay('sheet', open)} title="版面设置"
      variant="sheet" closeLabel="关闭版面设置" className="eu-reading-sheet"
      actions={<ShellButton variant="primary" size="md" onPress={apply}>应用排版</ShellButton>}>
      <Fields layout settings={draft} update={patch => setDraft(previous => ({ ...previous, ...patch }))} />
      <Proof ref={panelContent} settings={draft} />
    </ShellDialog>
  </section>
}
