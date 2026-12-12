'use client'

/*! Adapted from Desktop-UI-Kit theme.tsx and glass-surface.tsx, GPL-3.0-only.
 * Copyright EthenGod and contributors; revision 6e2c8a657069e7e8a73dc69a2fae6f25241def5b. */
import { useContext, useEffect, useLayoutEffect, useMemo, useRef, useState, type ComponentPropsWithoutRef } from 'react'
import { UNSAFE_PortalProvider } from 'react-aria/PortalProvider'
import { mountGlass } from './glass-runtime.js'
import { useSystemDark, useSystemReducedMotion } from '../lib/media.js'
import { useSkeletonVisibility } from '../lib/skeleton-visibility.js'
import { useTheme } from '../theme.js'
import { GlassMotionContext } from './motion-context.js'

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
  const systemDark = useSystemDark(mode === 'system')
  const systemReduced = useSystemReducedMotion(motion !== 'reduced')
  const app = useTheme()
  const reduced = motion === 'reduced' || systemReduced || app.reducedMotion
  useSkeletonVisibility(container, reduced)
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
    let previous: { selected: HTMLElement; viewport: number; x: number; y: number; width: number; height: number } | undefined
    function measure() {
      const selected = group.querySelector<HTMLElement>('button:is([aria-selected="true"],[aria-checked="true"])')
      if (surface.hidden !== !selected) surface.hidden = !selected
      if (!selected) {
        previous = undefined
        return
      }
      const viewport = group.ownerDocument.documentElement.clientWidth
      const { offsetLeft, offsetTop, offsetWidth, offsetHeight } = selected
      // A direction change or reflow can move the same option. Follow it
      // immediately, but don't interrupt a value change when ResizeObserver
      // reports the geometry already measured by the selection observer.
      if (previous?.selected === selected && previous.viewport === viewport
        && previous.x === offsetLeft && previous.y === offsetTop
        && previous.width === offsetWidth && previous.height === offsetHeight) return
      const snap = (previous?.selected === selected || previous?.viewport !== viewport)
        && group.hasAttribute('data-dk-selection-ready')
      previous = { selected, viewport, x: offsetLeft, y: offsetTop, width: offsetWidth, height: offsetHeight }
      if (snap) group.removeAttribute('data-dk-selection-ready')
      // Before resize events are delivered, keep the previously measured end
      // inside the narrower track. At the measured size the adjustment is zero.
      surface.style.left = `clamp(${-offsetLeft}px, calc(100% - ${offsetLeft + offsetWidth}px), 0px)`
      surface.style.width = offsetWidth + 'px'
      surface.style.height = offsetHeight + 'px'
      surface.style.transform = `translate(${offsetLeft}px,${offsetTop}px)`
      // Individual scale runs before transform. Pivot around the translated
      // button's center so its material and label stretch about the same point.
      surface.style.transformOrigin = `calc(50% + ${offsetLeft}px) calc(50% + ${offsetTop}px)`
      if (snap) {
        // Commit the new geometry before enabling selection travel again.
        // Retaining the prior orientation's moving pane can zoom out a mobile page.
        void surface.offsetWidth
        group.setAttribute('data-dk-selection-ready', '')
      }
    }
    const resize = typeof win.ResizeObserver === 'function' ? new win.ResizeObserver(measure) : null
    resize?.observe(group)
    // Neither a fixed-width group nor its buttons resize when only an
    // ancestor's writing direction changes. Use the same probe as the switch.
    resize?.observe(surface.querySelector('.eu-glass-direction')!)
    if (resize) group.querySelectorAll('button').forEach(item => resize.observe(item))
    measure()
    const ready = win.requestAnimationFrame(() => group.setAttribute('data-dk-selection-ready', ''))
    const syncButtons = (nodes: NodeList, added: boolean) => {
      if (!resize) return
      for (const node of nodes) {
        if (node.nodeType !== 1 || group.contains(node) !== added) continue
        const element = node as Element
        const observe = (button: Element) => added ? resize.observe(button) : resize.unobserve(button)
        if (element.localName === 'button') observe(element)
        if (element.childElementCount) element.querySelectorAll('button').forEach(observe)
      }
    }
    const changes = new win.MutationObserver(records => {
      for (const record of records) {
        if (record.type !== 'childList') continue
        syncButtons(record.removedNodes, false)
        syncButtons(record.addedNodes, true)
      }
      measure()
    })
    changes.observe(group, { childList: true, subtree: true, attributes: true, attributeFilter: ['aria-checked', 'aria-selected', 'dir'] })
    win.addEventListener('resize', measure)
    return () => {
      changes.disconnect()
      resize?.disconnect()
      win.removeEventListener('resize', measure)
      win.cancelAnimationFrame(ready)
      group.removeAttribute('data-dk-selection-ready')
    }
  }, [])
  return <span ref={ref} className="dk-selection-pane" aria-hidden="true"><span className="eu-glass-direction" /></span>
}
