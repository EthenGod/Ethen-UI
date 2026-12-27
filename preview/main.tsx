import { hasLocalFonts } from './local-fonts.js'
import { Activity, StrictMode, Suspense, lazy, startTransition, useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { headerPairs } from './shell/glass-gesture-policy.json'
import { createRoot } from 'react-dom/client'
import { Link } from 'react-aria-components/Link'
import { ConfirmationGlyph } from '../src/components/confirmation-glyph.js'
import { ArrowRight, BookOpen, Download, Droplets, Layers2, Moon, Sun } from 'lucide-react'
import { name as packageName, version as packageVersion } from '../package.json'
import { ScrollArea } from '../src/components/scroll-area.js'
import { watchContentSize } from '../src/lib/content-size.js'
import { observeDocumentScrollbar } from './shell/document-scrollbar.js'
import { Theme, useTheme, type ColorMode } from '../src/theme.js'
import { Notice } from '../src/components/index.js'
import { repositoryIcon } from './gallery/component-icons.js'
import { foundationDemos } from './gallery/foundation.js'
import { initialReading, loadGlassReadingFields, ReadingStudio } from './gallery/reading.js'
import { CollectionBrowser, type InspectMode, type LibraryStyle } from './gallery/cards.js'
import { ShellButton, ShellDialog, ShellDownload, ShellSegmented, ShellSurface, ShellToggle, ShellTooltip } from './shell/skin.js'
import { currentLibrary, initialDisplay, SkinLoadNotice, useLibraryRequest } from './shell/library-request.js'
import { ReflowCopy } from './shell/reflow-copy.js'
import { syncGalleryWidth, useResponsiveMotion } from './shell/responsive-motion.js'
import { usePreviewAppearance } from './shell/appearance.js'
import { initialPreferences, previewHref, usePreviewScene } from './shell/preferences.js'
import { GallerySearch, type GallerySearchProps } from './gallery/spotlight.js'
import { Brand, CopyCode } from './shell/shared.js'
import type { ShowcaseItem } from './gallery/types.js'
import './controls.css'
import './preview.css'

const SampleApp = lazy(() => import('./samples/page.js').catch(() => ({ default: SampleUnavailable })))
const loadGlassCollection = () => import('./gallery/glass-collection.js')
const GlassCollection = lazy(loadGlassCollection)
const loadGlassSkin = () => Promise.all([import('./shell/glass-skin.js'), loadGlassCollection(), loadGlassReadingFields()]).then(([skin]) => skin)
const GlassSkin = lazy(loadGlassSkin)
const loading = <p className="eu-preview-loading" role="status">正在加载预览…</p>
const repository = 'https://github.com/EthenGod/Ethen-UI'
const archiveName = `${packageName.replace(/^@/, '').replace('/', '-')}-${packageVersion}.tgz`
const libraryNames = { default: '默认风格组件库', glass: '液态玻璃组件库' } as const
const collectionOptions = [{ value: 'default', label: '默认风格', icon: <Layers2 data-eu-icon-action="layers" size={16} aria-hidden="true" /> }, { value: 'glass', label: '液态玻璃', icon: <Droplets data-eu-icon-action="drops" size={16} aria-hidden="true" /> }]
const viewOptions = [{ value: 'preview', label: '效果预览' }, { value: 'code', label: '最小用法' }]

// The glass catalog stays in the same lazy chunk as its real component demos.
const GlassGallerySearch = lazy(async () => {
  const { glassDemos } = await loadGlassCollection()
  return { default: (props: Omit<GallerySearchProps, 'items'>) => <GallerySearch {...props} items={glassDemos} /> }
})

function SampleUnavailable() {
  const preferences = initialPreferences()
  return <Theme mode={preferences.mode}><main className="eu-preview-loading"><Notice title="影集样板未能加载"
    className="eu-preview-load-notice" tone="warning" action={<ShellButton variant="secondary" onPress={() => location.reload()}>重新加载影集</ShellButton>}>
    <a href={previewHref('default', false, preferences)}>返回组件目录</a>
  </Notice></main></Theme>
}

function ActiveSkin({ library, children }: { library: LibraryStyle; children: ReactNode }) {
  const { resolvedMode, reducedMotion } = useTheme()
  return <Suspense fallback={loading}>
    {library === 'glass' ? <GlassSkin mode={resolvedMode} reduced={reducedMotion}>{children}</GlassSkin> : children}
  </Suspense>
}


// Keep a visited example alive only within this dialog session. React hides
// its DOM and disconnects effects while the user reads the source.
function InspectorContent({ item, tab, onTab }: { item: ShowcaseItem; tab: InspectMode; onTab: (tab: InspectMode) => void }) {
  const [visited, setVisited] = useState(tab === 'preview')
  const Preview = item.Preview
  function switchTab(value: string) {
    if (value === 'preview') setVisited(true)
    onTab(value as InspectMode)
  }
  return <>
    <div className="eu-suite-inspector-toolbar"><ShellSegmented label="详情视图" className="eu-suite-view-tabs" value={tab} options={viewOptions} onChange={switchTab} />{tab === 'code' && <CopyCode code={item.code} />}</div>
    {visited && <Activity mode={tab === 'preview' ? 'visible' : 'hidden'}>
      <div className={'eu-show-stage eu-suite-enlarged ' + (item.stageClassName ?? '')}><Preview enlarged /></div>
    </Activity>}
    {tab === 'code' && <ScrollArea label={item.name + ' 最小用法'} className="eu-scroll-code" viewport={<pre className="eu-suite-code" onDragStart={event => event.preventDefault()} />} content={<code />}>{item.code}</ScrollArea>}
    {tab === 'preview' && <p className="eu-suite-inspector-note" data-eu-selectable=""><ReflowCopy>{item.description}</ReflowCopy></p>}
  </>
}

function Inspector({ item, open, tab, onTab, onOpenChange }: { item: ShowcaseItem | null; open: boolean; tab: InspectMode; onTab: (tab: InspectMode) => void; onOpenChange: (open: boolean) => void }) {
  // The last item stays mounted until the actual overlay completes its own exit.
  return <ShellDialog open={open} onOpenChange={onOpenChange} title={item?.title ?? ''} description={item?.name} closeLabel="关闭组件详情">
    {item && <InspectorContent key={item.id} item={item} tab={tab} onTab={onTab} />}
  </ShellDialog>
}
function UsageGuide({ library, open, onOpenChange }: { library: LibraryStyle; open: boolean; onOpenChange: (open: boolean) => void }) {
  const code = library === 'glass'
    ? "import { GlassTheme, GlassButton, type GlassThemeProps } from '@ethengod/ui/glass'\nimport '@ethengod/ui/glass.css'\n\nexport function App({ mode }: Pick<GlassThemeProps, 'mode'> = {}) {\n  return (\n    <GlassTheme mode={mode}>\n      <GlassButton onPress={() => alert('已完成')}>\n        继续\n      </GlassButton>\n    </GlassTheme>\n  )\n}"
    : "import { Theme, Button, type ColorMode } from '@ethengod/ui'\nimport '@ethengod/ui/styles.css'\n\nexport function App({ mode }: { mode?: ColorMode } = {}) {\n  return (\n    <Theme mode={mode} accent=\"blue\">\n      <Button onPress={() => alert('已完成')}>\n        继续\n      </Button>\n    </Theme>\n  )\n}"
  const documentHref = (name: 'README.md' | 'AI_INTEGRATION.md'): string =>
    import.meta.env.ETHEN_OFFLINE_GUIDES?.[name] ?? (import.meta.env.DEV ? './' : './downloads/') + name
  return <ShellDialog open={open} onOpenChange={onOpenChange} title={libraryNames[library]} description="接入项目" closeLabel="关闭使用指南">
    <div className="eu-suite-guide">
      <section className="eu-suite-install">
        <div className="eu-suite-guide-heading" data-eu-glass-static=""><h3>安装</h3><p data-eu-selectable=""><ReflowCopy>目标项目使用 React 19、React DOM 19 和 Node.js 22.12 以上版本。</ReflowCopy></p>
          <p data-eu-selectable=""><ReflowCopy>{import.meta.env.DEV ? '在组件库源码目录运行 npm pack，将生成的安装包放入目标项目的 vendor/。' : '将下载的安装包放入目标项目的 vendor/，在项目根目录运行：'}</ReflowCopy></p></div>
        {!import.meta.env.DEV && <ShellDownload href={`./downloads/${archiveName}`}>
          <Download size={16} data-eu-icon-action="download" aria-hidden="true" /><span>下载组件库<small>v{packageVersion} · 含源码与规范</small></span>
        </ShellDownload>}
        <pre className="eu-suite-install-command" onDragStart={event => event.preventDefault()}><code>npm install ./vendor/{archiveName}</code></pre>
        <p data-eu-selectable=""><ReflowCopy>{(hasLocalFonts ? '本软件使用了 MiSans 字体。' : '') + '接入时从小米官网下载 MiSans，按使用文档在项目内构建字体。'}</ReflowCopy></p>
      </section>
      <section className="eu-suite-guide-example">
        <div className="eu-suite-guide-code-title"><h3>最小用法</h3><CopyCode code={code} /></div>
        <ScrollArea label="接入项目最小用法" className="eu-scroll-code" viewport={<pre className="eu-suite-code" onDragStart={event => event.preventDefault()} />} content={<code />}>{code}</ScrollArea>
      </section>
      <div className="eu-suite-guide-links"><a href={documentHref('README.md')} download="README.md">使用文档<Download size={14} data-eu-icon-action="download" aria-hidden="true" /></a><a href={documentHref('AI_INTEGRATION.md')} download="AI_INTEGRATION.md">AI 接入规范<Download size={14} data-eu-icon-action="download" aria-hidden="true" /></a></div>
    </div>
  </ShellDialog>
}

function Gallery({ library, setLibrary, target, mode, setMode, reduced, setReduced, scene, setScene }: { library: LibraryStyle | null; setLibrary: (style: LibraryStyle) => void; target: 'light' | 'dark'; mode: ColorMode; setMode: (value: ColorMode) => void; reduced: boolean; setReduced: (value: boolean) => void; scene: string; setScene: (value: string) => void }) {
  // State lives above the lazy skin, including retained content during overlay exits.
  const [query, setQuery] = useState('')
  const [searchOnArrival, setSearchOnArrival] = useState(example === 'search')
  const [reading, setReading] = useState(initialReading)
  const [inspected, setInspected] = useState<ShowcaseItem | null>(null)
  const [inspectorOpen, setInspectorOpen] = useState(false)
  const [inspectorTab, setInspectorTab] = useState<InspectMode>('preview')
  const [guideOpen, setGuideOpen] = useState(false)
  const shell = useRef<HTMLDivElement | null>(null)
  const [layoutHost, setLayoutHost] = useState<HTMLDivElement | null>(null)
  useResponsiveMotion(layoutHost, 'gallery', reduced, library)
  const syncHeaderHeight = useRef<(() => void) | null>(null)
  const focusOrigin = useRef<HTMLElement | null>(null)
  const restore = useRef<{ selector: string; selection?: Pick<HTMLInputElement, 'selectionStart' | 'selectionEnd' | 'selectionDirection'> } | null>(null)
  const measureHeader = useCallback((header: HTMLElement | null) => {
    if (!header) return
    syncGalleryWidth(header.parentElement!)
    const stopScrollbar = observeDocumentScrollbar(header)
    const style = document.documentElement.style
    const shortScreen = window.matchMedia('(max-height:440px)')
    // Only the short-screen header scrolls. Do not read layout on every
    // page scroll when it is sticky or entirely above the viewport.
    let bottom = -1
    const syncVisible = () => {
      const visible = Math.max(0, bottom - Math.max(0, window.scrollY))
      const value = visible + 'px'
      if (style.getPropertyValue('--eu-gallery-header-visible') !== value) style.setProperty('--eu-gallery-header-visible', value)
    }
    const measure = () => {
      style.setProperty('--eu-gallery-header-height', header.offsetHeight + 'px')
      window.removeEventListener('scroll', syncVisible)
      if (shortScreen.matches) {
        bottom = header.getBoundingClientRect().bottom + window.scrollY
        syncVisible()
        window.addEventListener('scroll', syncVisible, { passive: true })
      } else style.removeProperty('--eu-gallery-header-visible')
    }
    shortScreen.addEventListener('change', measure)
    const stopMeasuring = watchContentSize(header, measure)
    syncHeaderHeight.current = measure
    measure()
    return () => {
      stopMeasuring()
      stopScrollbar?.()
      syncHeaderHeight.current = null
      window.removeEventListener('scroll', syncVisible)
      shortScreen.removeEventListener('change', measure)
      style.removeProperty('--eu-gallery-header-visible')
      style.removeProperty('--eu-gallery-header-height')
    }
  }, [])
  const attachShell = useCallback((node: HTMLDivElement | null) => {
    shell.current = node
    setLayoutHost(node)
    if (!node) return
    // Restore from the saved selector and offsets. Keeping the source
    // control here would retain the entire detached gallery.
    focusOrigin.current = null
    if (!restore.current) return
    const { selector, selection } = restore.current
    restore.current = null
    const target = node.querySelector<HTMLElement>(selector)
    target?.focus({ preventScroll: true })
    if (target instanceof HTMLInputElement && selection) {
      target.setSelectionRange(selection.selectionStart, selection.selectionEnd, selection.selectionDirection ?? 'none')
    }
  }, [])
  usePreviewScene(library, scene)
  useEffect(() => { if (library) document.title = libraryNames[library] + ' — Ethen UI' }, [library])
  const prepareNavigation = useCallback(() => {
    const active = document.activeElement
    focusOrigin.current = active instanceof HTMLElement && shell.current?.contains(active) ? active : null
    setSearchOnArrival(false)
    setInspectorOpen(false)
    setGuideOpen(false)
  }, [])
  const { requested: requestedLibrary, choose: requestLibrary, loadFailed, returnToDefault } =
    useLibraryRequest('replace', prepareNavigation)
  useEffect(() => {
    if (library === requestedLibrary) return
    let stale = false
    let observer: MutationObserver | undefined
    let finishCapture: (() => void) | undefined
    const animate = library && !reduced && !document.hidden &&
      !matchMedia('(prefers-reduced-motion: reduce), (forced-colors: active)').matches
    async function settleSelector() {
      if (!animate) return
      // The glass pane measures the checked button in a mutation observer.
      // Let it update before reading the outgoing selector's transitions.
      await Promise.resolve()
      const selector = shell.current?.querySelector('.eu-suite-libraries')
      const selection = selector?.getAnimations?.({ subtree: true }).filter(animation => {
        if (animation.playState !== 'running' || !('transitionProperty' in animation)) return false
        if (animation.transitionProperty === 'background-color' || animation.transitionProperty === 'opacity') return true
        const layer = (animation.effect as KeyframeEffect | null)?.target
        return animation.transitionProperty === 'transform' && layer?.matches('.eu-suite-segmented,.dk-selection-pane')
      })
      if (selection) await Promise.allSettled(selection.map(animation => animation.finished))
    }
    function applyWhenClosed() {
      if (stale || currentLibrary() !== requestedLibrary) return
      const root = shell.current?.closest('.eu-suite-root')
      // A user can open a panel in the displayed skin while the next chunk loads.
      // Retain that whole skin until its last dialog actually unmounts.
      if (root?.querySelector('[role="dialog"]')) {
        if (!observer) {
          observer = new MutationObserver(applyWhenClosed)
          observer.observe(root, { childList: true, subtree: true })
        }
        return
      }
      observer?.disconnect()
      const origin = focusOrigin.current
      if (origin?.dataset.galleryFocus) {
        restore.current = { selector: '[data-gallery-focus="' + CSS.escape(origin.dataset.galleryFocus) + '"]' }
      } else if (origin instanceof HTMLInputElement && origin.closest('.eu-reading-controls')) {
        const { selectionStart, selectionEnd, selectionDirection } = origin
        restore.current = { selector: '.eu-reading-controls input:not([type="hidden"])', selection: { selectionStart, selectionEnd, selectionDirection } }
      } else if (origin) {
        restore.current = { selector: '.eu-suite-libraries button:is([aria-pressed="true"],[aria-checked="true"])' }
      }
      const commit = () => startTransition(() => { setLibrary(requestedLibrary); setQuery('') })
      if (!animate || !document.startViewTransition || document.hidden) return commit()
      // Wait for the actual skin commit, including lazy children. Fading the
      // live shell itself would isolate every glass backdrop for a frame.
      const swap = document.startViewTransition(() => {
        if (stale || currentLibrary() !== requestedLibrary) return
        return new Promise<void>(resolve => {
          finishCapture = resolve
          commit()
        })
      })
      void swap.ready.catch(() => {}) // A reversal may skip the snapshot.
    }
    const loaded = requestedLibrary === 'glass' ? loadGlassSkin() : undefined
    void Promise.all([loaded, settleSelector()]).then(applyWhenClosed, () => {
      if (stale || currentLibrary() !== 'glass') return
      returnToDefault()
      setLibrary('default')
    })
    return () => {
      stale = true
      observer?.disconnect()
      finishCapture?.()
    }
  }, [library, requestedLibrary, returnToDefault, setLibrary, reduced])
  function choose(next: LibraryStyle) {
    if (next === requestedLibrary) return
    focusOrigin.current = document.activeElement instanceof HTMLElement ? document.activeElement : null
    setSearchOnArrival(false)
    requestLibrary(next)
    if (next === library) {
      restore.current = null
      setLibrary(next)
    }
  }
  const inspect = useCallback((item: ShowcaseItem, tab: InspectMode) => {
    setInspected(item)
    setInspectorTab(tab)
    setInspectorOpen(true)
  }, [])
  const openSearchResult = (item: ShowcaseItem) => inspect(item, 'preview')
  if (!library) return loading
  return <ActiveSkin library={library}><div ref={attachShell} className="eu-suite-shell" onFocusCapture={event => {
    if (requestedLibrary !== library && !event.target.closest('[role="dialog"]')) focusOrigin.current = event.target
  }}>
    <a className="eu-suite-skip" href="#components" onClick={event => {
      event.preventDefault()
      const section = document.getElementById('components')
      // A system preference change can precede React's media-query notification.
      const instant = reduced || window.matchMedia('(prefers-reduced-motion: reduce)').matches
      // A wrapped header can change height before ResizeObserver delivers its next notification.
      syncHeaderHeight.current?.()
      section?.focus({ preventScroll: true })
      section?.scrollIntoView({ behavior: instant ? 'instant' : 'smooth', block: 'start' })
    }}>跳到组件展示</a>
    <header ref={measureHeader} className="eu-suite-header" data-eu-glass-pair={library === 'glass' ? headerPairs.gallery.id : undefined} data-eu-glass-host={library === 'glass' ? 'group' : undefined}>{library === 'glass' && <ShellSurface aria-hidden="true" data-eu-glass-decoration="" className="eu-suite-header-material" />}<div className="eu-suite-header-inner">
      <a href="#default" className="eu-suite-brand" data-eu-glass-link={library === 'glass' ? headerPairs.gallery.id + ':' + headerPairs.gallery.sources.brand.mode : undefined} aria-label="Ethen UI 首页" onClick={event => { event.preventDefault(); choose('default'); window.scrollTo({ top: 0 }) }}><Brand /></a>
      <nav className="eu-suite-libraries" data-eu-glass-link={library === 'glass' ? headerPairs.gallery.id + ':' + headerPairs.gallery.sources.styles.mode : undefined} aria-label="组件库风格"><ShellSegmented label="组件库风格" value={requestedLibrary} options={collectionOptions} onChange={value => choose(value as LibraryStyle)} /></nav>
      <div className="eu-suite-header-actions">
        <ShellButton variant="secondary" data-gallery-focus="guide" className="eu-suite-doc-button" aria-haspopup="dialog" onPress={() => setGuideOpen(true)}>接入项目<BookOpen size={16} data-eu-icon-action="book" aria-hidden="true" /></ShellButton>
        <ShellButton isIconOnly data-eu-theme-toggle="" className="eu-suite-icon-button" aria-label={target === 'dark' ? '切换浅色模式' : '切换深色模式'} onPress={() => setMode(target === 'dark' ? 'light' : 'dark')}>{target === 'dark' ? <Sun size={18} data-eu-icon-action="day" aria-hidden="true" /> : <Moon size={18} data-eu-icon-action="night" aria-hidden="true" />}</ShellButton>
        <ShellTooltip label="GitHub 仓库" placement="bottom">
          <Link href={repository} target="_blank" rel="noreferrer" className="eu-suite-repository" aria-label="打开 GitHub 仓库">{repositoryIcon}</Link>
        </ShellTooltip>
      </div>
    </div></header>
    <main className="eu-suite-main" aria-busy={requestedLibrary !== library || undefined}>
      <section className="eu-suite-intro" aria-labelledby="collection-title">
        <div><h1 id="collection-title">{library === 'default' ? '默认风格' : '液态玻璃'}<span>组件库</span></h1>
          <div className="eu-suite-examples">
            <a className="eu-suite-sample-link" href={previewHref(library, true, { mode, reduced, scene })}><ArrowRight size={16} aria-hidden="true" data-eu-icon-direction="forward" />交互样板</a>
            {library === 'glass'
              ? <GlassGallerySearch onSelect={openSearchResult} defaultOpen={searchOnArrival} />
              : <GallerySearch items={foundationDemos} onSelect={openSearchResult} defaultOpen={searchOnArrival} />}
          </div>
        </div>
        {library === 'glass' && <div className="eu-suite-scenes" role="group" aria-label="玻璃背景">
          <span>背景</span>
          {[{ id: 'ribbon', label: '蓝灰' }, { id: 'blue', label: '海蓝' }, { id: 'neutral', label: '银灰' }].map(item =>
            <ShellTooltip label={item.label} key={item.id}>
              <ShellButton isIconOnly variant="secondary" className="eu-suite-scene"
                aria-label={item.label + '背景'} aria-pressed={scene === item.id} onPress={() => setScene(item.id)}>
                <span aria-hidden="true" className={'eu-suite-swatch eu-suite-scene-' + item.id}><ConfirmationGlyph size={14} className="eu-swatch-check" strokeWidth={2.5} /></span>
              </ShellButton>
            </ShellTooltip>)}
        </div>}
      </section>
      {library === 'default' && loadFailed && <SkinLoadNotice retry={() => choose('glass')} pending={requestedLibrary === 'glass'} freshHref={previewHref('glass', false, { mode, reduced, scene })} />}
      <ReadingStudio library={library} settings={reading} update={patch => setReading(previous => ({ ...previous, ...patch }))} />
      <section id="components" className="eu-suite-components" data-filtering={query.trim() ? '' : undefined} tabIndex={-1} aria-label={libraryNames[library]}>
        {library === 'glass'
          ? <GlassCollection query={query} onQueryChange={setQuery} onInspect={inspect} />
          : <CollectionBrowser library="default" items={foundationDemos} query={query} onQueryChange={setQuery} onInspect={inspect} />}
      </section>
      <footer className="eu-suite-footer"><span>Ethen UI <span>/</span> {library === 'default' ? '默认风格' : '液态玻璃'}</span><div><ShellToggle label="减少动态效果" checked={reduced} onChange={setReduced} /></div></footer>
    </main>
    <Inspector item={inspected} open={inspectorOpen} tab={inspectorTab} onTab={setInspectorTab} onOpenChange={setInspectorOpen} />
    <UsageGuide library={library} open={guideOpen} onOpenChange={setGuideOpen} />
  </div></ActiveSkin>
}
function PreviewApp() {
  const [library, setLibrary] = useState(initialDisplay)
  const [initial] = useState(initialPreferences)
  const [mode, setMode] = useState(initial.mode)
  const [reduced, setReduced] = useState(initial.reduced)
  const [scene, setScene] = useState(initial.scene)
  const appearance = usePreviewAppearance(mode, reduced)
  return <Theme className="eu-suite-root" data-library={library} data-scene={scene} mode={appearance.displayed} accent="blue" motion={reduced ? 'reduced' : 'system'}><Gallery library={library} setLibrary={setLibrary} target={appearance.target} mode={mode} setMode={setMode} reduced={reduced} setReduced={setReduced} scene={scene} setScene={setScene} /></Theme>
}
const query = new URLSearchParams(location.search)
const rail = query.get('rail')
if (rail === 'overlay' || rail === 'reserve') document.documentElement.dataset.euDocumentLayout = rail
const example = query.get('sample')
if (example === 'search' && (location.protocol === 'https:' || location.protocol === 'http:')) {
  const url = new URL(location.href)
  url.searchParams.delete('sample')
  history.replaceState(history.state, '', url)
}
createRoot(document.getElementById('root')!).render(<StrictMode>{example !== null && example !== 'search'
  ? <Suspense fallback={loading}><SampleApp /></Suspense> : <PreviewApp />}</StrictMode>)
