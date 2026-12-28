'use client'

/*! Adapted from Desktop-UI-Kit theme.tsx and glass-surface.tsx, GPL-3.0-only.
 * Copyright EthenGod and contributors; revision 6e2c8a657069e7e8a73dc69a2fae6f25241def5b. */
import { useContext, useEffect, useLayoutEffect, useRef, useState, type ComponentPropsWithoutRef } from 'react'
import { PortalHost } from '../lib/portal-host.js'
import { mountGlass } from './glass-runtime.js'
import { useTouchHoverGuard } from '../lib/touch-hover.js'
import { useSystemDark } from '../lib/media.js'
import { useLoadingVisibility } from '../lib/loading-visibility.js'
import { ThemeMotionContext, useFinishTransitions, useThemeReducedMotion } from '../lib/theme-motion.js'

export function useGlassReducedMotion() { return useContext(ThemeMotionContext) }

export interface GlassThemeProps extends ComponentPropsWithoutRef<'div'> {
  mode?: 'light' | 'dark' | 'system'
  /** Disable the optional optics/input runtime and retain the CSS material. */
  effects?: boolean
  /** Keep every glass interaction static while preserving its input behavior. */
  motion?: 'system' | 'reduced'
}

/** Independent material scope. Load @ethengod/ui/glass.css once with this entry. */
export function GlassTheme({ mode = 'dark', effects = true, motion = 'system', className, children, ...props }: GlassThemeProps) {
  const [container, setContainer] = useState<HTMLDivElement | null>(null)
  const systemDark = useSystemDark(mode === 'system')
  const reduced = useThemeReducedMotion(motion === 'reduced')
  useTouchHoverGuard(container)
  useLoadingVisibility(container, reduced)
  useFinishTransitions(container, reduced, '.dk-dialog, .dk-tooltip, .eu-glass-shade, .dk-segments > button, .dk-tab-list > :is(button,[role=tab]), .eu-glass-tab-panel, .eu-toast')
  const resolved = mode === 'system' ? (systemDark ? 'dark' : 'light') : mode
  useEffect(() => {
    if (container && effects) return mountGlass(container, !reduced)
  }, [container, effects, reduced])

  return (
    <div {...props} ref={setContainer} className={['eu-glass-theme', 'dk-theme', className].filter(Boolean).join(' ')}
      data-dk-theme="graphite-sky" data-dk-mode={resolved} data-eu-glass-reduced={reduced ? 'true' : undefined}>
      <ThemeMotionContext.Provider value={reduced}>
        <PortalHost dir={props.dir} container={container}>{children}</PortalHost>
      </ThemeMotionContext.Provider>
    </div>
  )
}

export type GlassSurfaceProps = ComponentPropsWithoutRef<'div'>
export function GlassSurface({ className, ...props }: GlassSurfaceProps) {
  return <div {...props} className={['dk-glass-surface', className].filter(Boolean).join(' ')} />
}

/** One physical selection pane follows a button or tab marked aria-selected/aria-checked. */
export function GlassSelection() {
  return <SelectionPane watchLayout />
}

// Segmented controls and tabs own a fixed track. Only consumer-defined groups
// need to observe style changes that can move a button without resizing.
export function SelectionPane({ watchLayout = false }: { watchLayout?: boolean }) {
  const ref = useRef<HTMLSpanElement>(null)
  useLayoutEffect(() => {
    const surface = ref.current!
    const group = surface.parentElement!
    const win = group.ownerDocument.defaultView!
    const choice = 'button,[role=tab]'
    let previous: { selected: HTMLElement; viewport: number; x: number; y: number; width: number; height: number } | undefined
    function measure() {
      const selected = group.querySelector<HTMLElement>(':is(button,[role=tab]):is([aria-selected="true"],[aria-checked="true"])')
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
      if (previous?.selected === selected
        && previous.x === offsetLeft && previous.y === offsetTop
        && previous.width === offsetWidth && previous.height === offsetHeight) {
        // Fixed tracks can keep the same coordinates across viewport changes.
        // Leave in-flight travel alone and avoid a forced width read.
        previous.viewport = viewport
        return
      }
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
    if (resize) group.querySelectorAll(choice).forEach(item => resize.observe(item))
    measure()
    const ready = win.requestAnimationFrame(() => group.setAttribute('data-dk-selection-ready', ''))
    const syncButtons = (nodes: NodeList, added: boolean) => {
      if (!resize) return
      for (const node of nodes) {
        if (node.nodeType !== 1 || group.contains(node) !== added) continue
        const element = node as Element
        const observe = (button: Element) => added ? resize.observe(button) : resize.unobserve(button)
        if (element.matches(choice)) observe(element)
        if (element.childElementCount) element.querySelectorAll(choice).forEach(observe)
      }
    }
    // Fixed-width controls can move without resizing, for example when
    // their group changes gap or alignment. Ignore the pane's own writes
    // and the runtime's per-frame transforms on a pressed control.
    const relevant = (record: MutationRecord) => {
      if (record.attributeName !== 'style' && record.attributeName !== 'class') return true
      const element = record.target as Element
      if (element !== group && !element.matches(choice)) return false
      return record.attributeName === 'class' || !element.hasAttribute('data-dk-glass-motion')
    }
    const attributeFilter = ['aria-checked', 'aria-selected', 'dir']
    if (watchLayout) attributeFilter.push('class', 'style')
    const changes = new win.MutationObserver(records => {
      if (watchLayout && !records.some(relevant)) return
      for (const record of records) {
        if (record.type !== 'childList') continue
        syncButtons(record.removedNodes, false)
        syncButtons(record.addedNodes, true)
      }
      measure()
    })
    changes.observe(group, { childList: true, subtree: true, attributes: true, attributeFilter })
    win.addEventListener('resize', measure)
    return () => {
      changes.disconnect()
      resize?.disconnect()
      win.removeEventListener('resize', measure)
      win.cancelAnimationFrame(ready)
      group.removeAttribute('data-dk-selection-ready')
    }
  }, [watchLayout])
  return <span ref={ref} className="dk-selection-pane" aria-hidden="true"><span className="eu-glass-direction" /></span>
}
