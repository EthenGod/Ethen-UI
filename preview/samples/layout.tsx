import { useCallback, useEffect, useRef, useState, type ComponentType, type CSSProperties, type ReactNode } from 'react'
import { ArrowLeft, ArrowUpRight, Code2, Moon, Sun } from 'lucide-react'
import { Brand, CopyCode } from '../shell/shared.js'
import { ShellButton, ShellSegmented, ShellSurface, ShellToggle } from '../shell/skin.js'
import { useTheme } from '../../src/theme.js'
import type { LibraryStyle } from '../gallery/cards.js'
import { formats, type ButtonState, type CoverFormProps } from './model.js'
import coast from './little-bahama-bank.jpg'

const styles = [{ value: 'default', label: '默认风格' }, { value: 'glass', label: '液态玻璃' }]
const buttonStates = [{ value: 'ready', label: '正常' }, { value: 'disabled', label: '禁用' }, { value: 'pending', label: '等待' }]
const photoSource = 'https://science.nasa.gov/earth/earth-observatory/little-bahama-bank-89060/'
const glassRevision = '6e2c8a657069e7e8a73dc69a2fae6f25241def5b'

export interface SampleProps extends Omit<CoverFormProps, 'onPreview'> {
  library: LibraryStyle
  onLibraryChange: (library: LibraryStyle) => void
  onButtonStateChange: (state: ButtonState) => void
  onToggleMode: () => void
  reduced: boolean
  onReducedChange: (enabled: boolean) => void
  restoreStyleFocus: { current: boolean }
}
export interface OverlayProps {
  sheet?: boolean
  title: string
  open: boolean
  onOpenChange: (open: boolean) => void
  children: ReactNode
}

function Print({ title, format }: { title: string; format: string }) {
  const ratio = formats.find(item => item.id === format)?.ratio ?? 1.5
  return <div className="eu-proof-print" style={{ '--proof-ratio': ratio } as CSSProperties}>
    <img src={coast} alt="从国际空间站俯瞰小巴哈马浅滩的沙脊、岛屿与珊瑚礁" width="1280" height="851" />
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
      target="_blank" rel="noreferrer">{glass ? 'Desktop UI Kit · 6e2c8a6 · GPL-3.0-only' : 'HeroUI · v3.2.8 · Apache-2.0'}<ArrowUpRight size={13} /></a>
    <div className="eu-proof-code-head"><h3>受控表单</h3><CopyCode code={code} /></div>
    <p>在 {glass ? 'GlassTheme' : 'Theme'} 内使用，父组件保存标题、画幅和按钮状态。</p>
    <pre tabIndex={0} aria-label="样板使用代码"><code>{code}</code></pre>
    <a href={photoSource} target="_blank" rel="noreferrer">照片来源 · NASA / Johnson Space Center<ArrowUpRight size={13} /></a>
  </div>
}

export function SampleLayout({ Form, Overlay, code, library, onLibraryChange, onToggleMode, reduced,
  onReducedChange, onButtonStateChange, restoreStyleFocus, ...form }: SampleProps & {
    Form: ComponentType<CoverFormProps>; Overlay: ComponentType<OverlayProps>; code: string
  }) {
  const glass = library === 'glass'
  const { resolvedMode } = useTheme()
  const [layer, setLayer] = useState<'preview' | 'source' | null>(null)
  const nav = useRef<HTMLElement>(null)
  const preview = () => setLayer('preview')
  const close = useCallback((open: boolean) => { if (!open) setLayer(null) }, [])
  useEffect(() => {
    document.title = (glass ? '液态玻璃' : '默认风格') + ' · 影集封面 — Ethen UI'
    if (restoreStyleFocus.current) {
      nav.current?.querySelector<HTMLButtonElement>('button:is([aria-checked="true"],[aria-pressed="true"])')?.focus({ preventScroll: true })
      restoreStyleFocus.current = false
    }
  }, [glass, restoreStyleFocus])
  return <>
    {glass && <div className="eu-proof-scene" aria-hidden="true" style={{ backgroundImage: 'url("' + coast + '")' }} />}
    <div className="eu-proof-page">
      <header className="eu-proof-header">
        <ShellSurface className="eu-proof-header-surface">
          <a className="eu-suite-brand" href={'?#' + library} aria-label="Ethen UI 组件目录"><Brand /></a>
          <nav ref={nav} aria-label="样板风格"><ShellSegmented label="样板风格" value={library} options={styles}
            onChange={value => { restoreStyleFocus.current = true; onLibraryChange(value as LibraryStyle) }} /></nav>
          <div className="eu-proof-nav-actions">
            <ShellButton isIconOnly aria-label={resolvedMode === 'dark' ? '切换浅色模式' : '切换深色模式'} onPress={onToggleMode}>
              {resolvedMode === 'dark' ? <Sun size={18} /> : <Moon size={18} />}
            </ShellButton>
            <a className="eu-proof-catalog" href={'?#' + library}><ArrowLeft size={14} />组件目录</a>
          </div>
        </ShellSurface>
      </header>
      <main className="eu-proof-main">
        <div className="eu-proof-heading">
          <div><p>{glass ? 'Desktop UI Kit / 6e2c8a6' : 'HeroUI / 3.2.8'}</p><h1>影集封面</h1></div>
          <ShellButton variant="secondary" onPress={() => setLayer('source')}><Code2 size={16} />查看实现</ShellButton>
        </div>
        <div className="eu-proof-spread">
          <figure className="eu-proof-figure" aria-label="封面样张">
            <ShellSurface className="eu-proof-mat"><Print title={form.title} format={form.format} /></ShellSurface>
            <figcaption><span>小巴哈马浅滩</span><span>NASA / JSC <i>·</i> 2016.10.20</span></figcaption>
          </figure>
          <ShellSurface className="eu-proof-settings" role="region" aria-label="封面设置">
            <h2>封面设置</h2>
            <Form {...form} onPreview={preview} />
            <div className="eu-proof-states"><span>预览按钮状态</span>
              <ShellSegmented label="预览按钮状态" value={form.buttonState} options={buttonStates}
                onChange={value => onButtonStateChange(value as ButtonState)} />
            </div>
          </ShellSurface>
        </div>
        <footer className="eu-proof-footer"><span>Ethen UI <i>/</i> 交互样板</span>
          <ShellToggle label="减少动态效果" checked={reduced} onChange={onReducedChange} /></footer>
      </main>
    </div>
    <Overlay title="封面预览" open={layer === 'preview'} onOpenChange={close}>
      <Print title={form.title} format={form.format} />
    </Overlay>
    <Overlay sheet title="实现与来源" open={layer === 'source'} onOpenChange={close}>
      <Sources glass={glass} code={code} />
    </Overlay>
  </>
}
