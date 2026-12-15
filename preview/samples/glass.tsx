import { GlassDialog, GlassTheme } from '../../src/glass/index.js'
import { useTheme } from '../../src/theme.js'
import { GallerySkinContext } from '../shell/skin.js'
import { glassSkin } from '../shell/glass-skin.js'
import { SampleLayout, type OverlayProps, type SampleProps } from './layout.js'
import { CoverForm } from './glass-form.js'
import { sampleSource } from '../../scripts/sample-source.mjs'
import form from './glass-form.tsx?raw'
import model from './model.ts?raw'
import '../../src/glass/collection.css'

const code = sampleSource(form, model, 'glass')

function GlassOverlay({ open, onOpenChange, sheet, title, children }: OverlayProps) {
  return <GlassDialog open={open} onOpenChange={onOpenChange} title={title} variant={sheet ? 'sheet' : 'dialog'}
    className={sheet ? 'eu-proof-drawer' : 'eu-proof-modal'} hideFooter closeButtonLabel={'关闭' + title}>
    {children}
  </GlassDialog>
}

export default function GlassSample(props: SampleProps) {
  const { resolvedMode, reducedMotion } = useTheme()
  return <GlassTheme mode={resolvedMode} motion={reducedMotion ? 'reduced' : 'system'} className="eu-proof-glass">
    <GallerySkinContext.Provider value={glassSkin}>
      <SampleLayout {...props} Form={CoverForm} Overlay={GlassOverlay} code={code} />
    </GallerySkinContext.Provider>
  </GlassTheme>
}
