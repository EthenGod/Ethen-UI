import { useCallback, useContext, useId, useRef, useState, type ComponentPropsWithoutRef, type ReactNode } from 'react'
import { Search, X } from 'lucide-react'
import { UNSAFE_PortalProvider } from 'react-aria'
import { GlassTheme, GlassButton, GlassField, GlassSegmented, GlassSurface, GlassSwitch, GlassDialog } from '../../src/glass/index.js'
import { GallerySkinContext, type GallerySkin, type ShellButtonProps, type ShellSegmentedProps, type ShellSearchProps, type ShellToggleProps, type ShellDialogProps } from './skin.js'
import { GalleryOverlayHostContext, InspectorPortalBoundary } from './inspector-portals.js'
import '../../src/glass/glass.css'
import '../gallery/glass-collection.css'

function MaterialButton({ size = 'sm', variant = 'ghost', isIconOnly, ...props }: ShellButtonProps) {
  return <GlassButton {...props} size={isIconOnly ? 'icon' : size === 'sm' ? 'small' : 'default'}
    variant={variant === 'secondary' ? 'outline' : variant} />
}
function MaterialSegmented({ className = '', ...props }: ShellSegmentedProps) {
  return <GlassSegmented {...props} className={'eu-suite-segmented eu-suite-glass-segmented ' + className} />
}
function MaterialSearch({ value, onChange, inputRef }: ShellSearchProps) {
  const localInput = useRef<HTMLInputElement | null>(null)
  return <div className="eu-suite-search eu-suite-glass-search">
    <Search size={16} aria-hidden="true" />
    <GlassField label="搜索组件" type="search" placeholder="搜索组件…" value={value} onChange={event => onChange(event.target.value)}
      ref={(element: HTMLInputElement | null) => { localInput.current = element; if (typeof inputRef === 'function') inputRef(element); else if (inputRef) inputRef.current = element }} />
    {value && <GlassButton size="icon" variant="ghost" aria-label="清空组件搜索" onPress={() => { onChange(''); localInput.current?.focus() }}><X size={14} /></GlassButton>}
  </div>
}
function MaterialToggle({ label, checked, onChange }: ShellToggleProps) {
  const id = useId()
  return <div className="eu-suite-glass-toggle"><label htmlFor={id}>{label}</label><GlassSwitch id={id} label={label} checked={checked} onCheckedChange={onChange} /></div>
}
function MaterialSurface({ children, ...props }: ComponentPropsWithoutRef<'div'>) {
  // The real material is a sibling behind the content. Its z-index:0 lens must
  // never become an ancestor of the example's fixed, theme-local portals.
  return <div {...props}><GlassSurface className="eu-suite-material-layer" aria-hidden="true" />{children}</div>
}
function MaterialDialog({ open, onOpenChange, title, description, closeLabel, children }: ShellDialogProps) {
  const host = useContext(GalleryOverlayHostContext)
  const getContainer = useCallback(() => host, [host])
  // Both dialog levels use the same portal root. React Aria can then keep the
  // host visible while making only the inactive dialog inert during nesting.
  return <UNSAFE_PortalProvider getContainer={getContainer}>
    <GlassDialog open={open} onOpenChange={onOpenChange} title={title} description={description}
      className="eu-suite-inspector eu-suite-glass-inspector" hideFooter closeButtonLabel={closeLabel}>
      <InspectorPortalBoundary>{children}</InspectorPortalBoundary>
    </GlassDialog>
  </UNSAFE_PortalProvider>
}
export const glassSkin: GallerySkin = { Button: MaterialButton, Segmented: MaterialSegmented, Search: MaterialSearch, Surface: MaterialSurface, Toggle: MaterialToggle, Dialog: MaterialDialog }

/** One persistent scene sits behind the material, including portalled dialogs. */
function Wallpaper() {
  return <div className="eu-suite-wallpaper" aria-hidden="true">
    <svg viewBox="0 0 1600 1100" preserveAspectRatio="xMidYMid slice">
      <defs>
        <linearGradient id="suite-glass-ground" x1="0" y1="0" x2="1" y2="1"><stop stopColor="var(--lg-a)" /><stop offset=".48" stopColor="var(--lg-b)" /><stop offset="1" stopColor="var(--lg-d)" /></linearGradient>
        <linearGradient id="suite-glass-fold" x1="0" y1="0" x2=".9" y2="1"><stop stopColor="var(--lg-c)" /><stop offset="1" stopColor="var(--lg-a)" /></linearGradient>
      </defs>
      <rect width="1600" height="1100" fill="url(#suite-glass-ground)" />
      <path d="M-240 810C125 530 330 780 620 514S1120 230 1770 390L1770 1180H-240Z" fill="var(--lg-d)" fillOpacity=".28" />
      <path d="M-200 1030C170 650 420 960 775 560S1240 260 1800 20L1800 360C1230 590 1205 460 890 780S310 1010-200 1300Z" fill="url(#suite-glass-fold)" fillOpacity=".62" />
      <path d="M-200 1030C170 650 420 960 775 560S1240 260 1800 20" fill="none" stroke="var(--lg-c)" strokeWidth="2" strokeOpacity=".75" />
      <g fill="none" stroke="var(--lg-a)" strokeWidth="1" strokeOpacity=".24">
        {[0, 1, 2, 3, 4, 5].map(index => <path key={index} d={`M-140 ${760 + index * 25}C210 ${430 + index * 29} 405 ${785 + index * 15} 770 ${390 + index * 29}S1280 ${140 + index * 27} 1760 ${-10 + index * 30}`} />)}
      </g>
    </svg>
  </div>
}

export default function GlassSkin({ children, mode, reduced }: { children: ReactNode; mode: 'light' | 'dark'; reduced: boolean }) {
  const [portalTarget, setPortalTarget] = useState<HTMLDivElement | null>(null)
  return <GlassTheme className="eu-suite-glass" mode={mode} motion={reduced ? 'reduced' : 'system'} effects={false}>
    <Wallpaper />
    <GalleryOverlayHostContext.Provider value={portalTarget}>
      <GallerySkinContext.Provider value={glassSkin}>{children}</GallerySkinContext.Provider>
      {/* Nested example overlays share real glass tokens and optics without an
          inspector's transform / backdrop-filter becoming their containing block. */}
      <GlassTheme className="eu-suite-overlay-host" mode={mode} motion={reduced ? 'reduced' : 'system'}>
        <div ref={setPortalTarget} className="eu-suite-overlay-target" />
      </GlassTheme>
    </GalleryOverlayHostContext.Provider>
  </GlassTheme>
}
