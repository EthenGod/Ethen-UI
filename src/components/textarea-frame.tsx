'use client'

import { useCallback, useLayoutEffect, useRef, type MouseEvent, type PointerEvent, type ReactNode, type RefObject } from 'react'

type Drag = { id: number; y: number; start: number; factor: number; resize: boolean }

// Keep the native textarea as the only scrollport. Wrapping the text in a
// second scrollport would break caret following, selection and IME scrolling.
export function TextAreaFrame({ input, value, children }: {
  input: RefObject<HTMLTextAreaElement | null>
  value: unknown
  children: ReactNode
}) {
  const rail = useRef<HTMLSpanElement>(null)
  const thumb = useRef<HTMLSpanElement>(null)
  const drag = useRef<Drag | null>(null)
  const measure = useCallback(() => {
    const node = input.current
    const track = rail.current
    const handle = thumb.current
    if (!node || !track || !handle) return
    const range = node.scrollHeight - node.clientHeight
    const length = track.clientHeight
    const show = range > 1 && length > 0
    track.toggleAttribute('data-overflow', show)
    if (!show) return
    const height = Math.min(length, Math.max(18, Math.round(length * node.clientHeight / node.scrollHeight)))
    const top = Math.round(Math.min(1, Math.max(0, node.scrollTop / range)) * (length - height))
    handle.style.height = height + 'px'
    handle.style.transform = 'translateY(' + top + 'px)'
  }, [input])

  useLayoutEffect(measure, [measure, value])
  useLayoutEffect(() => {
    const node = input.current!
    const form = node.form
    const resize = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(measure) : undefined
    resize?.observe(node)
    const reset = () => queueMicrotask(measure)
    node.addEventListener('scroll', measure, { passive: true })
    node.addEventListener('input', measure)
    form?.addEventListener('reset', reset)
    node.ownerDocument.fonts?.addEventListener('loadingdone', measure)
    return () => {
      resize?.disconnect()
      node.removeEventListener('scroll', measure)
      node.removeEventListener('input', measure)
      form?.removeEventListener('reset', reset)
      node.ownerDocument.fonts?.removeEventListener('loadingdone', measure)
    }
  }, [input, measure])

  function start(event: PointerEvent<HTMLSpanElement>) {
    if (event.button !== 0 || !event.isPrimary || drag.current) return
    const node = input.current!
    const control = event.currentTarget
    const resize = control !== rail.current
    if (resize && node.disabled) return
    const box = node.getBoundingClientRect()
    const factor = node.offsetHeight / box.height
    let start = node.offsetHeight
    let scale = factor
    if (!resize) {
      const handle = thumb.current!
      const travel = control.clientHeight - handle.offsetHeight
      if (travel <= 0) return
      scale *= (node.scrollHeight - node.clientHeight) / travel
      if (event.target !== handle) {
        node.scrollTop = (event.clientY - control.getBoundingClientRect().top - handle.getBoundingClientRect().height / 2) * scale
      }
      start = node.scrollTop
    }
    event.preventDefault()
    control.setPointerCapture(event.pointerId)
    drag.current = { id: event.pointerId, start, y: event.clientY, factor: scale, resize }
    control.setAttribute('data-dragging', '')
  }
  function move(event: PointerEvent<HTMLSpanElement>) {
    const action = drag.current
    if (!action || event.pointerId !== action.id) return
    const node = input.current!
    const next = Math.round(action.start + (event.clientY - action.y) * action.factor)
    if (action.resize) node.style.height = Math.max(0, next) + 'px'
    else node.scrollTop = next
  }
  function stop(event: PointerEvent<HTMLSpanElement>) {
    if (drag.current?.id !== event.pointerId) return
    event.currentTarget.removeAttribute('data-dragging')
    drag.current = null
  }
  const handlers = {
    // Give each grip its own tap target. Chromium otherwise redirects touch
    // input to the textarea beneath it or activates the surrounding card.
    onClick: (event: MouseEvent) => event.stopPropagation(),
    onPointerDown: start, onPointerMove: move, onLostPointerCapture: stop, onPointerCancel: stop, onPointerUp: stop,
  }
  return <span className="eu-textarea-frame">
    {children}
    <span className="eu-textarea-rail" aria-hidden="true" data-eu-glass-static="" ref={rail} {...handlers}>
      <span ref={thumb} />
    </span>
    <span className="eu-textarea-grip" aria-hidden="true" data-eu-glass-static="" {...handlers}>
      <svg viewBox="0 0 16 16" width="16" height="16" fill="none">
        <path d="M3.5 12.5A9 9 0 0 0 12.5 3.5" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
      </svg>
    </span>
  </span>
}
