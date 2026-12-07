import { useResponsiveMotion } from '../shell/responsive-motion.js'
import { useCallback, useLayoutEffect, useRef, useState, type ComponentType, type CSSProperties, type ReactNode } from 'react'
import { headerPairs } from '../shell/glass-gesture-policy.json'
import { ArrowLeft, ArrowUpRight, Code2, Moon, Sun } from 'lucide-react'
import { Brand, CopyCode } from '../shell/shared.js'
import { observeDocumentScrollbar } from '../shell/document-scrollbar.js'
import { usePreviewScene } from '../shell/preferences.js'
import { ShellButton, ShellSegmented, ShellSurface, ShellToggle } from '../shell/skin.js'
import type { LibraryStyle } from '../gallery/cards.js'
import { ScrollArea } from '../../src/components/scroll-area.js'
import { formats, type ButtonState, type CoverFormProps } from './model.js'
import coast from './little-bahama-bank.jpg'

const styles = [{ value: 'default', label: '默认风格' }, { value: 'glass', label: '液态玻璃' }]
const buttonStates = [{ value: 'ready', label: '正常' }, { value: 'disabled', label: '禁用' }, { value: 'pending', label: '等待' }]
const photoSource = 'https://science.nasa.gov/earth/earth-observatory/little-bahama-bank-89060/'
const glassRevision = '6e2c8a657069e7e8a73dc69a2fae6f25241def5b'
const dialogSelector = '[role="dialog"], [role="alertdialog"], dialog[open]'

export type SampleFocus = 'style' | 'preview' | 'source' | 'format' | Pick<HTMLInputElement, 'selectionStart' | 'selectionEnd' | 'selectionDirection'>

export interface SampleProps extends Omit<CoverFormProps, 'onPreview'> {
  library: LibraryStyle
  selectedLibrary: LibraryStyle
  recovery?: ReactNode
  onLibraryChange: (library: LibraryStyle) => void
  onButtonStateChange: (state: ButtonState) => void
  galleryHref: string
  targetMode: 'light' | 'dark'
  onToggleMode: (mode: 'light' | 'dark') => void
  reduced: boolean
  onReducedChange: (enabled: boolean) => void
  savedFocus: { current: SampleFocus | null }
}
export interface OverlayProps {
  sheet?: boolean
  title: string
  open: boolean
  onOpenChange: (open: boolean) => void
  children: ReactNode
}

function Print({ title, format, ref }: { title: string; format: string; ref?: (node: HTMLDivElement | null) => void }) {
  const ratio = formats.find(item => item.id === format)?.ratio ?? 1.5
  return <div ref={ref} className="eu-proof-print" style={{ '--proof-ratio': ratio } as CSSProperties}>
    <img src={coast} alt="从国际空间站俯瞰小巴哈马浅滩的沙脊、岛屿与珊瑚礁" width="1280" height="851" draggable={false} />
    <div className="eu-proof-titles">
      <span lang="en">Little Bahama Bank</span>
      <strong dir="auto" data-long={Array.from(title.trim()).length > 17 || undefined}>{title.trim() || '未命名'}</strong>
    </div>
  </div>
}

function Sources({ glass, code }: { glass: boolean; code: string }) {
  return <div className="eu-proof-sources">
    <p>{glass
      ? 'GlassTheme 内的表单、分段选择、卡片和浮层沿用 Desktop UI Kit 的材质与运行时。按钮和弹窗由 React Aria 处理交互。'
      : 'Theme 内使用 HeroUI 3.2.8 的 Card、Button、Modal 和 Drawer。Field 与 SelectField 组合该版本的字段和列表控件。'}</p>
    <p>封面排版、画幅选择和样板布局由展厅实现。</p>
    <a href={glass ? 'https://github.com/EthenGod/Desktop-UI-Kit/tree/' + glassRevision : 'https://github.com/heroui-inc/heroui/tree/v3.2.8'}
      target="_blank" rel="noreferrer">{glass ? 'Desktop UI Kit · 6e2c8a6 · GPL-3.0-only' : 'HeroUI · v3.2.8 · Apache-2.0'}<ArrowUpRight data-eu-icon-action="launch" size={14} aria-hidden="true" /></a>
    <div className="eu-proof-code-head"><h3>封面表单源码</h3><CopyCode code={code} /></div>
    <p>这是样板实际使用的表单，已换成包的公开导入。在 {glass ? 'GlassTheme' : 'Theme'} 内使用，由父组件管理标题、画幅、按钮状态和预览回调。</p>
    <ScrollArea label="封面表单源码" className="eu-scroll-code" viewport={<pre onDragStart={event => event.preventDefault()} />} content={<code />}>{code}</ScrollArea>
    <a href={photoSource} target="_blank" rel="noreferrer">照片来源 · NASA / Johnson Space Center<ArrowUpRight data-eu-icon-action="launch" size={14} aria-hidden="true" /></a>
  </div>
}

export function SampleLayout({ Form, Overlay, code, library, selectedLibrary, galleryHref, onLibraryChange, onToggleMode, targetMode, reduced,
  onReducedChange, onButtonStateChange, savedFocus, recovery, ...form }: SampleProps & {
    Form: ComponentType<CoverFormProps>; Overlay: ComponentType<OverlayProps>; code: string
  }) {
  const glass = library === 'glass'
  const glassGroup = glass ? 'group' : undefined
  usePreviewScene(library)
  const [layer, setLayer] = useState<'preview' | 'source' | null>(null)
  const nav = useRef<HTMLElement>(null)
  const submittedFrom = useRef<Element | null>(null)
  const restoreOnExit = useRef<HTMLElement | null>(null)
  const previewContent = useCallback((node: HTMLDivElement | null) => {
    const origin = restoreOnExit.current
    if (node || !origin) return
    restoreOnExit.current = null
    requestAnimationFrame(() => {
      const doc = origin.ownerDocument
      if (origin.isConnected && doc.activeElement === doc.body && !doc.querySelector(dialogSelector)) {
        origin.focus({ preventScroll: true })
      }
    })
  }, [])
  const preview = () => {
    restoreOnExit.current = null
    submittedFrom.current = nav.current?.ownerDocument.activeElement ?? null
    setLayer('preview')
  }
  const close = useCallback((open: boolean) => {
    if (open) return
    if (library !== selectedLibrary) savedFocus.current = layer
    setLayer(null)
  }, [library, selectedLibrary, layer, savedFocus])
  useLayoutEffect(() => {
    if (layer !== 'preview') return
    const doc = nav.current?.ownerDocument
    if (!doc) return
    // React Aria can defer focus while a submitted text field's software
    // keyboard retracts. The opening field or body still receives Escape.
    const dismissBeforeFocus = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || event.defaultPrevented || event.isComposing || event.keyCode === 229) return
      if (doc.activeElement !== doc.body && doc.activeElement !== submittedFrom.current) return
      const dialogs = doc.querySelectorAll(dialogSelector)
      if (dialogs.length !== 1 || !dialogs[0].closest('.eu-proof-modal')) return
      event.preventDefault()
      if (submittedFrom.current instanceof HTMLElement) restoreOnExit.current = submittedFrom.current
      close(false)
    }
    doc.addEventListener('keydown', dismissBeforeFocus)
    return () => doc.removeEventListener('keydown', dismissBeforeFocus)
  }, [layer, close])
  useLayoutEffect(() => {
    document.title = (glass ? '液态玻璃' : '默认风格') + ' · 影集封面 — Ethen UI'
    const navigation = nav.current
    const page = navigation?.closest('.eu-proof-page')
    const title = page?.querySelector<HTMLInputElement>('.eu-proof-fields input')
    const focus = savedFocus.current
    if (focus === 'style') {
      navigation?.querySelector<HTMLButtonElement>('button:is([aria-checked="true"],[aria-pressed="true"])')?.focus({ preventScroll: true })
    } else if (focus === 'format') {
      page?.querySelector<HTMLElement>('.eu-proof-fields button[aria-haspopup="listbox"], .eu-proof-fields .dk-picker-anchor select')?.focus({ preventScroll: true })
    } else if (focus === 'preview' || focus === 'source') {
      const selector = focus === 'preview' ? '.eu-proof-fields button[type=submit]' : '.eu-proof-heading button'
      page?.querySelector<HTMLButtonElement>(selector)?.focus({ preventScroll: true })
    } else if (focus && title) {
      title.focus({ preventScroll: true })
      title.setSelectionRange(focus.selectionStart, focus.selectionEnd, focus.selectionDirection ?? 'none')
    }
    savedFocus.current = null
    return () => {
      // A slow skin load can finish while the user is still editing the cover.
      if (title && document.activeElement === title) {
        const { selectionStart, selectionEnd, selectionDirection } = title
        savedFocus.current = { selectionStart, selectionEnd, selectionDirection }
      } else if (navigation?.contains(document.activeElement)) {
        savedFocus.current = 'style'
      }
    }
  }, [glass, savedFocus])
  const [pageHost, setPageHost] = useState<HTMLDivElement | null>(null)
  useResponsiveMotion(pageHost, 'album', reduced, library)
  return <>
    {glass && <div className="eu-proof-scene" aria-hidden="true" style={{ backgroundImage: 'url("' + coast + '")' }} />}
    <div ref={setPageHost} className="eu-proof-page">
      <header ref={observeDocumentScrollbar} className="eu-proof-header">
        <ShellSurface className="eu-proof-header-surface" data-eu-glass-pair={glass ? headerPairs.album.id : undefined} data-eu-glass-host={glassGroup}>
          <a className="eu-suite-brand" data-eu-glass-link={glass ? headerPairs.album.id + ':' + headerPairs.album.sources.brand.mode : undefined} href={galleryHref} aria-label="Ethen UI 组件目录"><Brand /></a>
          <nav ref={nav} data-eu-glass-link={glass ? headerPairs.album.id + ':' + headerPairs.album.sources.styles.mode : undefined} aria-label="样板风格"><ShellSegmented label="样板风格" value={selectedLibrary} options={styles}
            onChange={value => onLibraryChange(value as LibraryStyle)} /></nav>
          <div className="eu-proof-nav-actions">
            <ShellButton isIconOnly data-eu-theme-toggle="" aria-label={targetMode === 'dark' ? '切换浅色模式' : '切换深色模式'} onPress={() => onToggleMode(targetMode === 'dark' ? 'light' : 'dark')}>
              {targetMode === 'dark' ? <Sun size={18} data-eu-icon-action="day" aria-hidden="true" /> : <Moon size={18} data-eu-icon-action="night" aria-hidden="true" />}
            </ShellButton>
            <a className="eu-proof-catalog" href={galleryHref}><ArrowLeft size={14} aria-hidden="true" data-eu-icon-direction="back" />组件目录</a>
          </div>
        </ShellSurface>
      </header>
      <main className="eu-proof-main" aria-busy={library !== selectedLibrary || undefined}>
        <div className="eu-proof-heading">
          <h1>影集封面</h1>
          <ShellButton variant="secondary" aria-haspopup="dialog" onPress={() => setLayer('source')}><Code2 size={16} data-eu-icon-action="code" aria-hidden="true" />查看实现</ShellButton>
        </div>
        {recovery}
        <div className="eu-proof-spread">
          <ShellSurface className="eu-proof-settings" data-eu-glass-host={glassGroup} role="region" aria-label="封面设置">
            <h2>封面设置</h2>
            <Form {...form} onPreview={preview} />
            <div className="eu-proof-states"><span>预览按钮状态</span>
              <ShellSegmented label="预览按钮状态" value={form.buttonState} options={buttonStates}
                onChange={value => onButtonStateChange(value as ButtonState)} />
            </div>
          </ShellSurface>
          <figure className="eu-proof-figure" aria-label="封面样张">
            <ShellSurface className="eu-proof-mat" data-eu-glass-host={glassGroup}>
              <Print title={form.title} format={form.format} />
            </ShellSurface>
            <figcaption><span>小巴哈马浅滩</span><span>NASA / JSC <i>·</i> 2016.10.20</span></figcaption>
          </figure>
        </div>
        <footer className="eu-proof-footer"><span>Ethen UI <i>/</i> 交互样板</span>
          <ShellToggle label="减少动态效果" checked={reduced} onChange={onReducedChange} /></footer>
      </main>
    </div>
    <Overlay title="封面预览" open={layer === 'preview'} onOpenChange={close}>
      <Print title={form.title} format={form.format} ref={previewContent} />
    </Overlay>
    <Overlay sheet title="实现与来源" open={layer === 'source'} onOpenChange={close}>
      <Sources glass={glass} code={code} />
    </Overlay>
  </>
}
