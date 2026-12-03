'use client'

/*! Adapted from Desktop-UI-Kit theme.tsx and glass-surface.tsx, GPL-3.0-only.
 * Copyright EthenGod and contributors; revision 6e2c8a657069e7e8a73dc69a2fae6f25241def5b. */
import { createContext, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore, type ComponentPropsWithoutRef } from 'react'
import { UNSAFE_PortalProvider } from 'react-aria'
import { mountGlass } from './glass-runtime.js'
import { useTheme } from '../theme.js'

const darkQuery = '(prefers-color-scheme: dark)'
const motionQuery = '(prefers-reduced-motion: reduce)'
function subscribeToAppearance(notify: () => void) {
  const media = window.matchMedia?.(darkQuery)
  media?.addEventListener('change', notify)
  return () => media?.removeEventListener('change', notify)
}
const systemPrefersDark = () => window.matchMedia?.(darkQuery).matches ?? false
const serverSnapshot = () => false
function subscribeToMotion(notify: () => void) {
  const media = window.matchMedia?.(motionQuery)
  media?.addEventListener('change', notify)
  return () => media?.removeEventListener('change', notify)
}
const systemPrefersReduced = () => window.matchMedia?.(motionQuery).matches ?? false
const GlassMotionContext = createContext(false)
export function useGlassReducedMotion() { return useContext(GlassMotionContext) }

export interface GlassThemeProps extends ComponentPropsWithoutRef<'div'> {
  mode?: 'light' | 'dark' | 'system'
  /** Disable the optional optics/input runtime and retain the CSS material. */
  effects?: boolean
  /** Keep every glass interaction static while preserving its input behavior. */
  motion?: 'system' | 'reduced'
}

/** Independent material scope. Load @ethengod/ui/glass.css once with this entry. */
export function GlassTheme({ mode = 'system', effects = true, motion = 'system', className, children, ...props }: GlassThemeProps) {
  const [container, setContainer] = useState<HTMLDivElement | null>(null)
  const systemDark = useSyncExternalStore(subscribeToAppearance, systemPrefersDark, serverSnapshot)
  const systemReduced = useSyncExternalStore(subscribeToMotion, systemPrefersReduced, serverSnapshot)
  const app = useTheme()
  const reduced = motion === 'reduced' || systemReduced || app.reducedMotion
  const resolved = mode === 'system' ? (systemDark ? 'dark' : 'light') : mode
  const getContainer = useMemo(() => () => container ?? (typeof document === 'undefined' ? null : document.body), [container])
  useEffect(() => {
    if (container && effects) return mountGlass(container, !reduced)
  }, [container, effects, reduced])

  return (
    <div {...props} ref={setContainer} className={['eu-glass-theme', 'dk-theme', className].filter(Boolean).join(' ')}
      data-dk-theme="graphite-sky" data-dk-mode={resolved} data-eu-glass-reduced={reduced ? 'true' : undefined}>
      <GlassMotionContext.Provider value={reduced}>
        <UNSAFE_PortalProvider getContainer={getContainer}>{children}</UNSAFE_PortalProvider>
      </GlassMotionContext.Provider>
    </div>
  )
}

export type GlassSurfaceProps = ComponentPropsWithoutRef<'div'>
export function GlassSurface({ className, ...props }: GlassSurfaceProps) {
  return <div {...props} className={['dk-glass-surface', className].filter(Boolean).join(' ')} />
}

/** One physical selection pane follows a button marked aria-selected/aria-checked. */
export function GlassSelection() {
  const ref = useRef<HTMLSpanElement>(null)
  useLayoutEffect(() => {
    const surface = ref.current!
    const group = surface.parentElement!
    const win = group.ownerDocument.defaultView!
    function measure() {
      const selected = group.querySelector<HTMLElement>('button:is([aria-selected="true"],[aria-checked="true"])')
      surface.hidden = !selected
      if (!selected) return
      const { offsetLeft, offsetTop, offsetWidth, offsetHeight } = selected
      surface.style.width = offsetWidth + 'px'
      surface.style.height = offsetHeight + 'px'
      surface.style.transform = `translate(${offsetLeft}px,${offsetTop}px)`
      // Individual scale runs before transform. Pivot around the translated
      // button's center so its material and label stretch about the same point.
      surface.style.transformOrigin = `calc(50% + ${offsetLeft}px) calc(50% + ${offsetTop}px)`
    }
    measure()
    const ready = win.requestAnimationFrame(() => group.setAttribute('data-dk-selection-ready', ''))
    const resize = typeof win.ResizeObserver === 'function' ? new win.ResizeObserver(measure) : null
    function observeSizes() {
      resize?.disconnect()
      resize?.observe(group)
      group.querySelectorAll('button').forEach(item => resize?.observe(item))
      measure()
    }
    const changes = new win.MutationObserver(records => {
      if (records.some(change => change.type === 'childList')) observeSizes()
      else measure()
    })
    observeSizes()
    changes.observe(group, { childList: true, subtree: true, attributes: true, attributeFilter: ['aria-checked', 'aria-selected'] })
    if (!resize) win.addEventListener('resize', measure)
    return () => {
      changes.disconnect()
      resize?.disconnect()
      win.removeEventListener('resize', measure)
      win.cancelAnimationFrame(ready)
      group.removeAttribute('data-dk-selection-ready')
    }
  }, [])
  return <span ref={ref} className="dk-selection-pane" aria-hidden="true" />
}
