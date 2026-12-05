'use client'

/*! Adapted from EthenGod/Desktop-UI-Kit, src/components/scroll-area, revision
 * 6e2c8a657069e7e8a73dc69a2fae6f25241def5b. GPL-3.0-only. */
import { ScrollArea as BaseScrollArea } from '@base-ui/react/scroll-area'
import { useLayoutEffect, useRef, type ReactElement, type ReactNode, type RefObject } from 'react'
import { secondaryScrollDistance } from '../lib/scroll-distance.js'
import { cn } from '../lib/cn.js'
import { pointerLeftViewport, pointerPressInterrupted } from '../lib/pointer-boundary.js'

function Scrollbar({ orientation, viewport }: {
  orientation: 'vertical' | 'horizontal'; viewport: RefObject<HTMLDivElement | null>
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
    let previouslyOverflowing = rail.hasAttribute(overflow)
    let settle: number | undefined

    // Base UI recalculates the thumb when overflow ends. Keep its last visible frame for the exit.
    function remember() {
      const overflowing = rail.hasAttribute(overflow)
      if (overflowing !== previouslyOverflowing) {
        previouslyOverflowing = overflowing
        // If a resize reverses during the fade, ease from the frozen frame to the live native offset.
        if (!overflowing && Number(getComputedStyle(rail).opacity) > 0) rail.setAttribute('data-resuming', '')
        if (rail.hasAttribute('data-resuming')) {
          window.clearTimeout(settle)
          const duration = getComputedStyle(rail).getPropertyValue('--dk-exit').trim()
          const fadeMs = parseFloat(duration) * (duration.endsWith('ms') ? 1 : 1000)
          settle = window.setTimeout(() => rail.removeAttribute('data-resuming'), fadeMs)
        }
      }
      if (!overflowing) return
      // Native scroll offsets can reset before React commits the new overflow attribute.
      if (vertical ? view.scrollHeight <= view.clientHeight : view.scrollWidth <= view.clientWidth) return
      const size = rail.style.getPropertyValue(sizeProperty)
      if (!(parseFloat(size) > 0)) return
      const offset = handle.style.transform || 'none'
      if (rail.style.getPropertyValue('--dk-last-size') !== size) rail.style.setProperty('--dk-last-size', size)
      if (rail.style.getPropertyValue('--dk-last-offset') !== offset) rail.style.setProperty('--dk-last-offset', offset)
    }
    remember()
    const observer = new MutationObserver(remember)
    observer.observe(rail, { attributes: true, attributeFilter: ['style', overflow] })
    observer.observe(handle, { attributes: true, attributeFilter: ['style'] })
    // A native clamp also sets data-scrolling. Only a new input should interrupt the handoff.
    const frame = rail.parentElement!
    const directInput = () => rail.removeAttribute('data-resuming')
    frame.addEventListener('wheel', directInput, { passive: true })
    frame.addEventListener('pointerdown', directInput)
    frame.addEventListener('keydown', directInput)
    return () => {
      observer.disconnect()
      window.clearTimeout(settle)
      frame.removeEventListener('wheel', directInput)
      frame.removeEventListener('pointerdown', directInput)
      frame.removeEventListener('keydown', directInput)
    }
  }, [vertical, viewport])

  useLayoutEffect(() => {
    const rail = track.current!
    const view = viewport.current!
    const offset = () => vertical ? view.scrollTop : view.scrollLeft
    const range = () => vertical ? view.scrollHeight - view.clientHeight : view.scrollWidth - view.clientWidth
    let origin = offset()
    let previous = origin
    let travelTimer: number | undefined
    let hoverTimer: number | undefined

    function travelRest() {
      origin = offset()
      rail.removeAttribute('data-scroll-travel')
    }
    function scrolled() {
      // Count the native distance in this scrollport. Wheel deltas at a boundary
      // and movement inside a nested scrollport do not consume this gutter.
      const current = offset()
      if (current === previous) return
      previous = current
      if (range() >= secondaryScrollDistance && Math.abs(current - origin) >= secondaryScrollDistance && !rail.hasAttribute('data-resuming'))
        rail.setAttribute('data-scroll-travel', '')
      window.clearTimeout(travelTimer)
      travelTimer = window.setTimeout(travelRest, 500)
    }
    const handle = thumb.current!
    const win = rail.ownerDocument.defaultView ?? window
    const doc = win.document
    let activePointer: number | null = null
    let listening: AbortController | undefined
    function stopListening() {
      activePointer = null
      listening?.abort()
      listening = undefined
    }
    function grab(event: PointerEvent) {
      if (event.button !== 0 || !event.isPrimary || activePointer !== null) return
      activePointer = event.pointerId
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
      window.clearTimeout(hoverTimer)
      rail.removeAttribute('data-pointer-moving')
    }
    function move(event: PointerEvent) {
      if (event.pointerType === 'touch') return
      rail.setAttribute('data-pointer-moving', '')
      window.clearTimeout(hoverTimer)
      hoverTimer = window.setTimeout(hoverRest, 500)
    }
    view.addEventListener('scroll', scrolled, { passive: true })
    rail.addEventListener('pointermove', move)
    rail.addEventListener('pointerleave', hoverRest)
    return () => {
      window.clearTimeout(travelTimer)
      hoverRest()
      rail.removeEventListener('pointerdown', grab, true)
      stopListening()
      view.removeEventListener('scroll', scrolled)
      rail.removeEventListener('pointermove', move)
      rail.removeEventListener('pointerleave', hoverRest)
    }
  }, [vertical, viewport])

  const start = 'var(--dk-rail-inset)'
  const end = vertical ? 'calc(var(--scroll-area-corner-height, 0px) + var(--dk-rail-inset))'
    : 'calc(var(--scroll-area-corner-width, 0px) + var(--dk-rail-inset))'
  return <BaseScrollArea.Scrollbar ref={track} keepMounted orientation={orientation}
    onPointerDown={event => event.stopPropagation()} className="eu-scrollbar"
    style={vertical ? { top: start, bottom: end } : { insetInlineStart: start, insetInlineEnd: end }}>
    <BaseScrollArea.Thumb ref={thumb} className="eu-scroll-thumb" />
  </BaseScrollArea.Scrollbar>
}

export function ScrollArea({ label, children, className, content, viewport: renderViewport }: {
  label?: string; children: ReactNode; className?: string; content?: ReactElement; viewport?: ReactElement
}) {
  const viewport = useRef<HTMLDivElement>(null)
  return <BaseScrollArea.Root className={cn('eu-scroll-frame', className)}>
    <BaseScrollArea.Viewport ref={viewport} render={renderViewport} className="eu-scroll-viewport" role={label ? "region" : undefined} aria-label={label}
      {...(!label && { tabIndex: -1 })}>
      <BaseScrollArea.Content render={content} className="eu-scroll-content" style={{ minWidth: 0 }}>{children}</BaseScrollArea.Content>
    </BaseScrollArea.Viewport>
    <Scrollbar orientation="vertical" viewport={viewport} />
    <Scrollbar orientation="horizontal" viewport={viewport} />
    <BaseScrollArea.Corner />
  </BaseScrollArea.Root>
}
