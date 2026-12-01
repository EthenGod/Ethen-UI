import { lazy, startTransition, Suspense, useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { DialogPanel } from '../../src/components/index.js'
import { Theme } from '../../src/theme.js'
import { initialPreferences, previewHref } from '../shell/preferences.js'
import type { LibraryStyle } from '../gallery/cards.js'
import { SampleLayout, type OverlayProps, type SampleFocus, type SampleProps } from './layout.js'
import { CoverForm } from './default-form.js'
import type { ButtonState } from './model.js'
import { sampleSource } from '../../scripts/sample-source.mjs'
import form from './default-form.tsx?raw'
import model from './model.ts?raw'
import './samples.css'

const loadGlassSample = () => import('./glass.js')
const GlassSample = lazy(loadGlassSample)
const code = sampleSource(form, model, 'default')
const currentLibrary = (): LibraryStyle => location.hash === '#glass' ? 'glass' : 'default'
function subscribe(notify: () => void) {
  window.addEventListener('hashchange', notify)
  return () => window.removeEventListener('hashchange', notify)
}

function DefaultOverlay({ open, onOpenChange, title, sheet, children }: OverlayProps) {
  return <DialogPanel open={open} onOpenChange={onOpenChange} title={title} variant={sheet ? 'sheet' : 'dialog'}
    className={sheet ? 'eu-proof-drawer' : 'eu-proof-modal'} closeLabel={sheet ? '关闭实现与来源' : '关闭封面预览'}>
    {children}
  </DialogPanel>
}

export default function SampleApp() {
  const selectedLibrary = useSyncExternalStore(subscribe, currentLibrary)
  const [library, setLibrary] = useState(currentLibrary)
  const [title, setTitle] = useState('Tidal Atlas')
  const [format, setFormat] = useState('3:2')
  const [initial] = useState(initialPreferences)
  const [mode, setMode] = useState(initial.mode)
  const [reduced, setReduced] = useState(initial.reduced)
  const [buttonState, setButtonState] = useState<ButtonState>('ready')
  const savedFocus = useRef<SampleFocus | null>(null)
  useEffect(() => {
    if (library === selectedLibrary) return
    let stale = false
    let observer: MutationObserver | undefined
    function applyWhenClosed() {
      if (stale) return
      const root = document.querySelector('.eu-proof-root')
      const dialog = root?.querySelector('[role="dialog"]')
      // Keep the current skin through the actual exit of a preview, source
      // drawer or format picker opened while its replacement was loading.
      if (root && dialog) {
        if (dialog.querySelector('[role="listbox"]')) savedFocus.current = 'format'
        if (!observer) {
          observer = new MutationObserver(applyWhenClosed)
          observer.observe(root, { childList: true, subtree: true })
        }
        return
      }
      observer?.disconnect()
      startTransition(() => setLibrary(selectedLibrary))
    }
    if (selectedLibrary === 'glass') void loadGlassSample().then(applyWhenClosed, applyWhenClosed)
    else applyWhenClosed()
    return () => { stale = true; observer?.disconnect() }
  }, [library, selectedLibrary])
  const props: SampleProps = {
    library, selectedLibrary, title, format, buttonState, reduced, savedFocus,
    onTitleChange: setTitle, onFormatChange: setFormat, onButtonStateChange: setButtonState,
    onReducedChange: setReduced, onToggleMode: setMode,
    galleryHref: previewHref(library, false, { mode, reduced, scene: initial.scene }),
    onLibraryChange: value => { location.hash = value },
  }
  return <Theme className="eu-proof-root" mode={mode} motion={reduced ? 'reduced' : 'system'} data-library={library}>
    <Suspense fallback={<p className="eu-proof-loading" role="status">正在加载液态玻璃样板…</p>}>
      {library === 'glass' ? <GlassSample {...props} />
        : <SampleLayout {...props} Form={CoverForm} Overlay={DefaultOverlay} code={code} />}
    </Suspense>
  </Theme>
}
