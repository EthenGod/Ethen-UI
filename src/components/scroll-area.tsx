'use client'

/*! Adapted from EthenGod/Desktop-UI-Kit, src/components/scroll-area, revision
 * 6e2c8a657069e7e8a73dc69a2fae6f25241def5b. GPL-3.0-only. */
import { DirectionContext } from '../primitives/direction.js'
import { DirectionProvider, useDirection, type TextDirection } from '@base-ui/react/direction-provider'
import { ScrollArea as BaseScrollArea } from '@base-ui/react/scroll-area'
import { Fragment, memo, useCallback, useContext, useLayoutEffect, useRef, useState, type CSSProperties, type ReactElement, type ReactNode, type RefObject } from 'react'
import { observeScrollTravel, scrollActivity } from '../lib/scroll-activity.js'
import { cn } from '../lib/cn.js'
import { pointerLeftViewport, pointerPressInterrupted } from '../lib/pointer-boundary.js'

// Selection changes inside a viewport do not change the rail props. Base UI
// still receives live geometry through context and the existing observers.
const Scrollbar = /* @__PURE__ */ memo(function Scrollbar({ orientation, viewport, resetKey }: {
  orientation: 'vertical' | 'horizontal'; viewport: RefObject<HTMLDivElement | null>; resetKey?: string
}) {
  const track = useRef<HTMLDivElement>(null)
  const thumb = useRef<HTMLDivElement>(null)
  const vertical = orientation === 'vertical'

  useLayoutEffect(() => {
    const rail = track.current!
    const handle = thumb.current!
    const view = viewport.current!
    const overflow = vertical ? 'data-has-overflow-y' : 'data-has-overflow-x'
    const sizeProperty = vertical ? '--scroll-area-thumb-height' : '--scroll-area-thumb-width'
    let wasVisible = false
    let size = ''
    let offset = 'none'

    // Base UI owns live geometry. Save its last non-empty coordinates in
    // memory, then paint the exit frame only when native overflow disappears.
    function remember() {
      const visible = rail.hasAttribute(overflow)
      if (visible) {
        const nextSize = handle.style.getPropertyValue(sizeProperty) || rail.style.getPropertyValue(sizeProperty)
        const nextOffset = handle.style.transform || 'none'
        // Ignore our own anchor variable and unrelated style mutations.
        if (wasVisible && nextSize === size && nextOffset === offset) return
        // A native clamp can reset the offset before Base UI commits overflow
        // loss. Check geometry only on this boundary, away from ordinary motion.
        const position = vertical ? view.scrollTop : Math.abs(view.scrollLeft)
        if (parseFloat(nextSize) > 0) {
          if (position === 0 || nextSize !== size) {
            const range = vertical ? view.scrollHeight - view.clientHeight : view.scrollWidth - view.clientWidth
            if (!position && range <= 0) return
            if (nextSize !== size) rail.style.setProperty('--eu-thumb-anchor', String(Math.min(1, Math.max(0, position / Math.max(1, range)))))
          }
          size = nextSize
          offset = nextOffset
        }
      } else if (wasVisible && size) {
        rail.style.setProperty('--dk-last-size', size)
        rail.style.setProperty('--dk-last-offset', offset)
      }
      wasVisible = visible
    }
    remember()
    const observer = new MutationObserver(remember)
    observer.observe(rail, { attributes: true, attributeFilter: ['style', overflow] })
    observer.observe(handle, { attributes: true, attributeFilter: ['style'] })
    return () => observer.disconnect()
  }, [vertical, viewport])

  useLayoutEffect(() => {
    const view = viewport.current!
    // Returning to a fresh set of results starts a new scroll gesture.
    // Establish the origin before the browser delivers its scroll event.
    if (resetKey !== undefined) view.scrollTop = 0
    return observeScrollTravel(view, track.current!, vertical)
  }, [resetKey, vertical, viewport])

  useLayoutEffect(() => {
    const rail = track.current!
    const handle = thumb.current!
    const win = rail.ownerDocument.defaultView ?? window
    const doc = win.document
    const hover = scrollActivity(win, () => rail.removeAttribute('data-pointer-moving'))
    let activePointer: number | null = null
    let listening: AbortController | undefined
    function stopListening() {
      activePointer = null
      rail.removeAttribute('data-eu-scroll-grabbed')
      listening?.abort()
      listening = undefined
    }
    function grab(event: PointerEvent) {
      if (event.button !== 0 || !event.isPrimary || activePointer !== null || !handle.contains(event.target as Node)) return
      activePointer = event.pointerId
      rail.setAttribute('data-eu-scroll-grabbed', '')
      listening = new win.AbortController()
      const options = { capture: true, passive: true, signal: listening.signal }
      win.addEventListener('pointerup', up, options)
      win.addEventListener('pointercancel', up, options)
      win.addEventListener('pointermove', checkMove, options)
      win.addEventListener('pointerout', checkExit, options)
      win.addEventListener('blur', blur, options)
      doc.addEventListener('visibilitychange', hidden, options)
      handle.addEventListener('lostpointercapture', cancel, options)
    }
    function up(event: PointerEvent) {
      if (event.pointerId === activePointer) stopListening()
    }
    // Let Base UI finish its own latch and restore scroll-snap. A capture loss
    // can happen without delivering pointerup to its thumb.
    function cancel(event?: PointerEvent) {
      const id = activePointer
      if (id === null || (event && event.pointerId !== id)) return
      stopListening()
      handle.dispatchEvent(new win.PointerEvent('pointercancel', { pointerId: id, bubbles: true }))
    }
    const blur = () => cancel()
    function hidden() { if (doc.hidden) cancel() }
    function checkMove(event: PointerEvent) {
      if (activePointer === event.pointerId && pointerPressInterrupted(event, win)) cancel(event)
    }
    function checkExit(event: PointerEvent) {
      if (activePointer === event.pointerId && pointerLeftViewport(event, win)) cancel(event)
    }
    rail.addEventListener('pointerdown', grab, true)

    function hoverRest() {
      hover.cancel()
      rail.removeAttribute('data-pointer-moving')
    }
    function move(event: PointerEvent) {
      if (event.pointerType === 'touch') return
      if (!rail.hasAttribute('data-pointer-moving')) rail.setAttribute('data-pointer-moving', '')
      hover.touch()
    }
    rail.addEventListener('pointermove', move)
    rail.addEventListener('pointerleave', hoverRest)
    return () => {
      hoverRest()
      rail.removeEventListener('pointerdown', grab, true)
      stopListening()
      rail.removeEventListener('pointermove', move)
      rail.removeEventListener('pointerleave', hoverRest)
    }
  }, [vertical, viewport])

  const start = 'var(--dk-rail-inset)'
  const end = vertical ? 'calc(var(--scroll-area-corner-height, 0px) + var(--dk-rail-inset))'
    : 'calc(var(--scroll-area-corner-width, 0px) + var(--dk-rail-inset))'
  return <BaseScrollArea.Scrollbar ref={track} keepMounted orientation={orientation}
    onPointerDown={event => {
      event.stopPropagation()
      if (event.button !== 0 || !event.isPrimary) return
      const rail = event.currentTarget, view = viewport.current, handle = thumb.current
      if (!view || !handle) return
      if (handle.contains(event.target as Node)) {
        // A real grab takes over any click animation at its current position.
        view.scrollTo({ top: view.scrollTop, left: view.scrollLeft, behavior: 'instant' })
        return
      }
      event.preventBaseUIHandler()
      event.preventDefault()
      const win = rail.ownerDocument.defaultView!
      const rect = rail.getBoundingClientRect()
      const span = vertical ? rect.height : rect.width
      const length = vertical ? rail.clientHeight : rail.clientWidth
      const thumbLength = vertical ? handle.offsetHeight : handle.offsetWidth
      const max = vertical ? view.scrollHeight - view.clientHeight : view.scrollWidth - view.clientWidth
      if (span <= 0 || max <= 0) return
      const rtl = !vertical && win.getComputedStyle(view).direction === 'rtl'
      const point = vertical ? event.clientY - rect.top : rtl ? rect.right - event.clientX : event.clientX - rect.left
      const style = win.getComputedStyle(rail), handleStyle = win.getComputedStyle(handle)
      const lengthValue = (v: string) => parseFloat(v) || 0
      const start = lengthValue(vertical ? style.paddingBlockStart : style.paddingInlineStart) +
        lengthValue(vertical ? handleStyle.marginBlockStart : handleStyle.marginInlineStart)
      const end = lengthValue(vertical ? style.paddingBlockEnd : style.paddingInlineEnd) +
        lengthValue(vertical ? handleStyle.marginBlockEnd : handleStyle.marginInlineEnd)
      const travel = length - thumbLength - start - end
      if (travel <= 0) return
      const fraction = Math.max(0, Math.min(1, (point * length / span - start - thumbLength / 2) / travel))
      const reduced = win.matchMedia('(prefers-reduced-motion: reduce)').matches ||
        rail.closest('[data-reduce-motion="true"],[data-eu-glass-reduced="true"]')
      const behavior = reduced ? 'instant' : 'smooth'
      if (vertical) view.scrollTo({ top: fraction * max, behavior })
      else view.scrollTo({ left: (rtl ? -1 : 1) * fraction * max, behavior })
    }} className="eu-scrollbar"
    style={vertical ? { top: start, bottom: end } : { insetInlineStart: start, insetInlineEnd: end }}>
    <BaseScrollArea.Thumb ref={thumb} className="eu-scroll-thumb" />
  </BaseScrollArea.Scrollbar>
})

const noAnimations = () => []

export interface ScrollAreaProps {
  /** Name the keyboard-scrollable region. Omit only when a child owns keyboard navigation. */
  label?: string
  children: ReactNode
  className?: string
  /** Also updates the thumb when the application changes direction at runtime. */
  dir?: TextDirection
  /** Constrain the frame, for example with maxHeight or maxBlockSize. */
  style?: CSSProperties
  /** Custom elements must forward the viewport/content props and ref. */
  viewport?: ReactElement
  content?: ReactElement
  /** Reset vertical travel and position when opening or changing a result set. */
  resetKey?: string
}

export function ScrollArea({ label, children, className, dir, style, content, viewport: renderViewport, resetKey }: ScrollAreaProps) {
  // Base UI binds wheel handling on each rail and observes the viewport
  // at mount. Keep these together across a custom element replacement,
  // but preserve them for ordinary rerenders of the same type and key.
  const type = renderViewport?.type ?? 'div'
  const key = renderViewport?.key ?? null
  const [mounted, setMounted] = useState({ type, key, revision: 0 })
  if (type !== mounted.type || key !== mounted.key) {
    setMounted({ type, key, revision: mounted.revision + 1 })
  }
  const viewport = useRef<HTMLDivElement>(null)
  const fallback = useDirection()
  const scope = useContext(DirectionContext)
  const [inherited, setInherited] = useState<TextDirection>()
  const bindViewport = useCallback((node: HTMLDivElement | null) => {
    // Base UI queries the viewport for finite animations before remeasuring
    // its thumb. Keep the empty fallback local to this mounted node.
    const previous = viewport.current
    if (previous?.getAnimations === noAnimations) Reflect.deleteProperty(previous, 'getAnimations')
    if (node && !node.getAnimations) node.getAnimations = noAnimations
    viewport.current = node
    if (node && !dir) {
      // Native RTL uses negative scrollLeft. Base UI needs the same direction
      // to move its thumb and route wheel input. No layout read or observer.
      const host = node.closest<HTMLElement>('[dir]')?.dir
      setInherited(host === 'rtl' || host === 'ltr' ? host : undefined)
    }
  }, [dir, scope])
  return <DirectionProvider direction={dir ?? inherited ?? fallback}>
    <BaseScrollArea.Root className={cn('eu-scroll-frame', className)} style={style} dir={dir}>
      <Fragment key={mounted.revision}>
        <BaseScrollArea.Viewport ref={bindViewport} render={renderViewport} className="eu-scroll-viewport" role={label ? 'region' : undefined} aria-label={label}
          {...(!label && { tabIndex: -1 })}>
          <BaseScrollArea.Content render={content} className="eu-scroll-content" style={{ minWidth: 0 }}>{children}</BaseScrollArea.Content>
        </BaseScrollArea.Viewport>
        <Scrollbar orientation="vertical" viewport={viewport} resetKey={resetKey} />
        <Scrollbar orientation="horizontal" viewport={viewport} />
        <BaseScrollArea.Corner />
      </Fragment>
    </BaseScrollArea.Root>
  </DirectionProvider>
}
