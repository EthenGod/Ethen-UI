'use client'

import { useCallback, useLayoutEffect, useRef, type MouseEvent, type PointerEvent, type ReactNode, type RefObject } from 'react'
import { useTextAreaReflow } from './textarea-reflow.js'

export type ResizeMode = 'vertical' | 'horizontal' | 'both' | 'none'
type ScrollAnchor = { width: number; height: number; length: number; progress: number | null; top: number }
type Drag = {
  id: number; x: number; y: number
  start: number; factor: number; width: number; scaleX: number; resize: boolean
  origin: DOMRect
}

// In a centered container only half the change in size reaches the grip.
// Use the measured anchor movement for other layouts, including RTL.
function travel(delta: number, shift: number, growth: number) {
  if (Math.abs(growth) > 1 && Math.abs(shift + growth / 2) < .5) return delta * 2
  return delta - shift
}

function thumbSize(length: number, node: HTMLTextAreaElement) {
  return Math.min(length, Math.max(18, length * node.clientHeight / node.scrollHeight))
}

function sizingBox(node: HTMLTextAreaElement) {
  const frame = node.parentElement!
  const group = frame.parentElement
  // The count and label should stay aligned with the resized field.
  return group?.matches('.textfield,.dk-field') ? group : frame
}

function resetWidth(box: HTMLElement) {
  box.style.removeProperty('--eu-textarea-width')
  box.removeAttribute('data-eu-sized')
}

// Keep the native textarea as the only scrollport. Wrapping the text in a
// second scrollport would break caret following, selection and IME scrolling.
export function TextAreaFrame({ input, value, children, resize = 'vertical' }: {
  resize?: ResizeMode
  input: RefObject<HTMLTextAreaElement | null>
  value: unknown
  children: ReactNode
}) {
  const composing = useRef(false)
  const viewport = useRef<ScrollAnchor | null>(null)
  const horizontal = resize === 'horizontal' || resize === 'both'
  const vertical = resize === 'vertical' || resize === 'both'
  const rail = useRef<HTMLSpanElement>(null)
  const thumb = useRef<HTMLSpanElement>(null)
  const drag = useRef<Drag | null>(null)
  const initialHeight = useRef<string | null>(null)
  useLayoutEffect(() => {
    if (drag.current?.resize) drag.current = null
  }, [resize])
  const measure = useCallback(() => {
    const node = input.current
    const track = rail.current
    const handle = thumb.current
    if (!node || !track || !handle) return
    const width = node.clientWidth
    const height = node.clientHeight
    const range = Math.max(0, node.scrollHeight - height)
    const textLength = node.textLength
    const last = viewport.current
    const resized = last && (last.width !== width || last.height !== height)
    // Keep the reader's place across line wrapping. Reuse the unrounded
    // fraction until the user scrolls so repeated reversals don't drift.
    let progress = range > 1 ? Math.min(1, Math.max(0, node.scrollTop / range)) : null
    if (last && last.length === textLength && !composing.current && node.selectionStart === node.selectionEnd) {
      if (resized) {
        // Before the first overflow there is no scroll position. Follow a
        // focused caret at the end, or start at the top for an idle field.
        progress = last.progress ?? (range > 1 ? Number(node.matches(':focus') && node.selectionEnd === textLength) : null)
        if (progress !== null && Math.abs(node.scrollTop - progress * range) > .5) node.scrollTop = progress * range
      } else if (last.top === node.scrollTop && last.progress !== null && Math.abs(last.progress * range - node.scrollTop) < 1) {
        progress = last.progress
      }
    }
    viewport.current = { width, height, length: textLength, progress, top: node.scrollTop }
    const length = track.clientHeight
    const show = range > 1 && length > 0
    track.toggleAttribute('data-overflow', show)
    // Interpolate the two free spaces, rather than stretching the end caps.
    // A pinned end stays pinned even when its track is resizing too.
    const free = show ? 100 * (1 - thumbSize(length, node) / length) : 0
    const top = (progress ?? 0) * free
    handle.style.top = top + '%'
    handle.style.bottom = (free - top) + '%'
  }, [composing, input])

  useLayoutEffect(measure, [measure, value, resize])
  useLayoutEffect(() => {
    const node = input.current!
    const box = sizingBox(node)
    const form = node.form
    const track = rail.current!
    let timer: ReturnType<typeof setTimeout> | undefined
    function idle() {
      clearTimeout(timer)
      track.removeAttribute('data-scrolling')
    }
    function scroll() {
      measure()
      if (!node.matches(':focus') || !track.hasAttribute('data-overflow')) return
      track.setAttribute('data-scrolling', '')
      clearTimeout(timer)
      timer = setTimeout(idle, 360)
    }
    // Only forward wheel input from the gutter and grip. Native wheel
    // input over the editable surface must not be applied twice.
    const frame = track.parentElement!
    function wheel(event: WheelEvent) {
      if (event.target === node || !event.deltaY || event.ctrlKey || event.defaultPrevented) return
      const unit = event.deltaMode === 1 ? parseFloat(getComputedStyle(node).lineHeight) || 16 :
        event.deltaMode === 2 ? node.clientHeight : 1
      const before = node.scrollTop
      node.scrollTop += event.deltaY * unit
      if (event.cancelable && node.scrollTop !== before) event.preventDefault()
    }
    const resize = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(measure) : undefined
    resize?.observe(node)
    resize?.observe(track)
    const reset = () => queueMicrotask(measure)
    node.addEventListener('scroll', scroll, { passive: true })
    node.addEventListener('focus', measure)
    node.addEventListener('blur', idle)
    frame.addEventListener('wheel', wheel, { passive: false })
    node.addEventListener('input', measure)
    form?.addEventListener('reset', reset)
    node.ownerDocument.fonts?.addEventListener('loadingdone', measure)
    return () => {
      resize?.disconnect()
      resetWidth(box)
      idle()
      node.removeEventListener('scroll', scroll)
      node.removeEventListener('focus', measure)
      node.removeEventListener('blur', idle)
      frame.removeEventListener('wheel', wheel)
      node.removeEventListener('input', measure)
      form?.removeEventListener('reset', reset)
      node.ownerDocument.fonts?.removeEventListener('loadingdone', measure)
    }
  }, [input, measure])

  // Restore the scroll anchor before positioning temporary text.
  useTextAreaReflow(input, value, composing)

  function start(event: PointerEvent<HTMLSpanElement>) {
    if (event.button !== 0 || !event.isPrimary || drag.current) return
    const node = input.current!
    const control = event.currentTarget
    const resizing = control !== rail.current
    if (node.disabled || (resizing ? resize === 'none' : !node.matches(':focus'))) return
    const box = node.getBoundingClientRect()
    const factor = node.offsetHeight / box.height
    let start = node.offsetHeight
    let scale = factor
    if (!resizing) {
      const handle = thumb.current!
      // Hit-test the painted thumb but use its destination for scroll gain.
      const travel = control.clientHeight - thumbSize(control.clientHeight, node)
      if (travel <= 0) return
      scale *= (node.scrollHeight - node.clientHeight) / travel
      // The entire gutter alongside the thumb is grabbable, including
      // its rounded ends. Only a press beyond them recenters the thumb.
      const bounds = handle.getBoundingClientRect()
      if (event.clientY < bounds.top - 1 || event.clientY > bounds.bottom + 1) {
        node.scrollTop = (event.clientY - control.getBoundingClientRect().top - bounds.height / 2) * scale
      }
      start = node.scrollTop
    }
    event.preventDefault()
    control.setPointerCapture(event.pointerId)
    const direction = getComputedStyle(node).direction === 'rtl' ? -1 : 1
    drag.current = {
      id: event.pointerId, start, y: event.clientY, factor: scale, resize: resizing, origin: box,
      x: event.clientX, width: node.offsetWidth, scaleX: direction * node.offsetWidth / box.width,
    }
    control.setAttribute('data-dragging', '')
  }
  function move(event: PointerEvent<HTMLSpanElement>) {
    const action = drag.current
    if (!action || event.pointerId !== action.id) return
    const node = input.current!
    if (!action.resize) {
      // Discard overshoot at both ends. Reverse on the very next move,
      // retaining fractional travel between events inside the track.
      const next = action.start + (event.clientY - action.y) * action.factor
      action.start = Math.max(0, Math.min(next, node.scrollHeight - node.clientHeight))
      action.y = event.clientY
      node.scrollTop = action.start
      return
    }
    // Account for a moving origin, e.g. when the parent centers its children.
    const box = node.getBoundingClientRect()
    const edge = action.scaleX < 0 ? 'right' : 'left'
    const dx = travel(event.clientX - action.x, box[edge] - action.origin[edge],
      Math.sign(action.scaleX) * (box.width - action.origin.width))
    const dy = travel(event.clientY - action.y, box.top - action.origin.top, box.height - action.origin.height)
    if (vertical && (dy || initialHeight.current != null)) {
      initialHeight.current ??= node.style.height
      node.style.height = Math.max(0, Math.round(action.start + dy * action.factor)) + 'px'
    }
    if (horizontal) {
      const host = sizingBox(node)
      if (!dx && !host.hasAttribute('data-eu-sized')) return
      const width = Math.round(action.width + dx * action.scaleX)
      host.style.setProperty('--eu-textarea-width', width + 'px')
      host.setAttribute('data-eu-sized', '')
    }
  }
  function stop(event: PointerEvent<HTMLSpanElement>) {
    if (drag.current?.id !== event.pointerId) return
    if (event.type === 'pointerup') move(event)
    event.currentTarget.removeAttribute('data-dragging')
    drag.current = null
  }
  function resetSize() {
    const node = input.current!
    if (horizontal) resetWidth(sizingBox(node))
    if (vertical && initialHeight.current != null) {
      node.style.height = initialHeight.current
      initialHeight.current = null
    }
  }
  const handlers = {
    // Give each grip its own tap target. Chromium otherwise redirects touch
    // input to the textarea beneath it or activates the surrounding card.
    onClick: (event: MouseEvent) => event.stopPropagation(),
    onPointerDown: start, onPointerMove: move, onLostPointerCapture: stop, onPointerCancel: stop, onPointerUp: stop,
  }
  return <span className="eu-textarea-frame" data-resize={resize}>
    {children}
    <span className="eu-textarea-rail" aria-hidden="true" data-eu-glass-static="" ref={rail} {...handlers}>
      <span ref={thumb}>
        <svg width="3" height="100%" fill="none">
          <line x1="1.5" x2="1.5" y2="100%" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
        </svg>
      </span>
    </span>
    {resize !== 'none' && <span key={resize} className="eu-textarea-grip" onDoubleClick={resetSize} aria-hidden="true" data-eu-glass-static="" {...handlers}>
      <svg viewBox="0 0 16 16" width="16" height="16" fill="none">
        <path d="M3.5 12.5A9 9 0 0 0 12.5 3.5" stroke="currentColor" strokeLinecap="round" />
      </svg>
    </span>}
  </span>
}
