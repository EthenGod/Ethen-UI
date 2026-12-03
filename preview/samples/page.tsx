import { lazy, startTransition, Suspense, useEffect, useRef, useState } from 'react'
import { DialogPanel } from '../../src/components/index.js'
import { Theme } from '../../src/theme.js'
import { usePreviewAppearance } from '../shell/appearance.js'
import { initialPreferences, previewHref } from '../shell/preferences.js'
import { currentLibrary, initialDisplay, SkinLoadNotice, useLibraryRequest } from '../shell/library-request.js'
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

function DefaultOverlay({ open, onOpenChange, title, sheet, children }: OverlayProps) {
  return <DialogPanel open={open} onOpenChange={onOpenChange} title={title} variant={sheet ? 'sheet' : 'dialog'}
    className={sheet ? 'eu-proof-drawer' : 'eu-proof-modal'} closeLabel={sheet ? '关闭实现与来源' : '关闭封面预览'}>
    {children}
  </DialogPanel>
}

export default function SampleApp() {
  const { requested: selectedLibrary, choose, loadFailed, returnToDefault } = useLibraryRequest('push')
  const [library, setLibrary] = useState(initialDisplay)
  const [title, setTitle] = useState('Tidal Atlas')
  const [format, setFormat] = useState('3:2')
  const [initial] = useState(initialPreferences)
  const [mode, setMode] = useState(initial.mode)
  const [reduced, setReduced] = useState(initial.reduced)
  const appearance = usePreviewAppearance(mode, reduced)
  const [buttonState, setButtonState] = useState<ButtonState>('ready')
  const savedFocus = useRef<SampleFocus | null>(null)
  useEffect(() => {
    if (library === selectedLibrary) return
    let stale = false
    let observer: MutationObserver | undefined
    function applyWhenClosed() {
      if (stale || currentLibrary() !== selectedLibrary) return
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
    if (selectedLibrary === 'glass') void loadGlassSample().then(applyWhenClosed, () => {
      if (stale || currentLibrary() !== 'glass') return
      returnToDefault()
      setLibrary('default')
    })
    else applyWhenClosed()
    return () => { stale = true; observer?.disconnect() }
  }, [library, selectedLibrary, returnToDefault])
  const loading = <p className="eu-preview-loading" role="status">正在加载液态玻璃样板…</p>
  if (!library) return loading
  const props: SampleProps = {
    library, selectedLibrary, title, format, buttonState, reduced, savedFocus,
    onTitleChange: setTitle, onFormatChange: setFormat, onButtonStateChange: setButtonState,
    onReducedChange: setReduced, onToggleMode: setMode, targetMode: appearance.target,
    galleryHref: previewHref(library, false, { mode, reduced, scene: initial.scene }),
    onLibraryChange: choose,
    recovery: library === 'default' && loadFailed && <SkinLoadNotice retry={() => { savedFocus.current = 'style'; choose('glass') }} pending={selectedLibrary === 'glass'}
      freshHref={previewHref('glass', true, { mode, reduced, scene: initial.scene })} />,
  }
  return <Theme className="eu-proof-root" mode={appearance.displayed} motion={reduced ? 'reduced' : 'system'} data-library={library}>
    <Suspense fallback={loading}>
      {library === 'glass' ? <GlassSample {...props} />
        : <SampleLayout {...props} Form={CoverForm} Overlay={DefaultOverlay} code={code} />}
    </Suspense>
  </Theme>
}
