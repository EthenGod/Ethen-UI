import { lazy, Suspense, useRef, useState, useSyncExternalStore } from 'react'
import { DialogPanel } from '../../src/components/index.js'
import { Theme } from '../../src/theme.js'
import { SampleLayout, type OverlayProps, type SampleProps } from './layout.js'
import { CoverForm } from './default-form.js'
import type { ButtonState } from './model.js'
import { sampleSource } from '../../scripts/sample-source.mjs'
import form from './default-form.tsx?raw'
import model from './model.ts?raw'
import './samples.css'

const GlassSample = lazy(() => import('./glass.js'))
const code = sampleSource(form, model, 'default')
const currentLibrary = () => location.hash === '#glass' ? 'glass' : 'default'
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
  const library = useSyncExternalStore(subscribe, currentLibrary)
  const [title, setTitle] = useState('Tidal Atlas')
  const [format, setFormat] = useState('3:2')
  const [mode, setMode] = useState<'light' | 'dark'>('light')
  const [reduced, setReduced] = useState(false)
  const [buttonState, setButtonState] = useState<ButtonState>('ready')
  const restoreStyleFocus = useRef(false)
  const props: SampleProps = {
    library, title, format, buttonState, reduced, restoreStyleFocus,
    onTitleChange: setTitle, onFormatChange: setFormat, onButtonStateChange: setButtonState,
    onReducedChange: setReduced, onToggleMode: () => setMode(mode === 'dark' ? 'light' : 'dark'),
    onLibraryChange: value => { location.hash = value },
  }
  return <Theme className="eu-proof-root" mode={mode} motion={reduced ? 'reduced' : 'system'} data-library={library}>
    <Suspense fallback={<p className="eu-proof-loading" role="status">正在加载液态玻璃样板…</p>}>
      {library === 'glass' ? <GlassSample {...props} />
        : <SampleLayout {...props} Form={CoverForm} Overlay={DefaultOverlay} code={code} />}
    </Suspense>
  </Theme>
}
