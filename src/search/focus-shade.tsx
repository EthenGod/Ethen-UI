'use client'

import { useEffect, useId, useLayoutEffect, useRef, useState, type RefObject } from 'react'
import { createPortal } from 'react-dom'
import { placeSuggestions, watchPosition } from './suggestion-layout.js'

interface FocusShadeProps {
  active: boolean
  reduced: boolean
  field: RefObject<HTMLDivElement | null>
  popup: RefObject<HTMLDivElement | null>
  list: RefObject<HTMLDivElement | null>
  results?: RefObject<HTMLElement | null>
  popupOpen: boolean
  onDismiss: () => void
}

/** A fixed SVG veil with a feathered luminance opening. It never receives pointer events. */
export function FocusShade({ active, reduced, field, popup, list, results, popupOpen, onDismiss }: FocusShadeProps) {
  const id = useId()
  const shade = useRef<HTMLDivElement>(null)
  const blur = useRef<SVGFilterElement>(null)
  const opening = useRef<SVGRectElement>(null)
  const [host, setHost] = useState<HTMLElement | null>(null)
  const dismiss = useRef(onDismiss)
  dismiss.current = onDismiss
  useLayoutEffect(() => {
    const anchor = field.current
    if (active && anchor) setHost(anchor.closest<HTMLDialogElement>('dialog[open]') ?? anchor.ownerDocument.body)
  }, [active, field])
  // The menu and optional result are siblings. Subscribe after React has
  // attached their refs, including the first edit that opens a new menu.
  useEffect(() => {
    const anchor = field.current, veil = shade.current
    if (!active || !anchor || !veil) return
    const win = anchor.ownerDocument.defaultView
    if (!win) return
    const doc = anchor.ownerDocument, view = win.visualViewport
    const menu = popupOpen ? popup.current : null
    const scrollport = menu && list.current
    const region = results?.current
    const fieldPosition = watchPosition(anchor, queue)
    const regionPosition = region && watchPosition(region, queue)
    const theme = anchor.closest<HTMLElement>('[data-dk-mode],[data-eu-mode],[data-theme]')
    let frame = 0
    function position() {
      frame = 0
      const bounds = veil!.getBoundingClientRect()
      // Three standard deviations on either side retain the feather at the
      // edges without allocating a filter three times the viewport per axis.
      for (const [attr, extent] of [['width', bounds.width], ['height', bounds.height]] as const) {
        const value = String(Math.ceil(extent) + 168)
        if (blur.current!.getAttribute(attr) !== value) blur.current!.setAttribute(attr, value)
      }
      const left = view?.offsetLeft ?? 0, top = view?.offsetTop ?? 0
      const right = left + (view?.width ?? win!.innerWidth), bottom = top + (view?.height ?? win!.innerHeight)
      // A single contour connects the field, its positioned menu and the results,
      // even while one of them scrolls outside the visual viewport.
      const box = fieldPosition.measure()
      const result = regionPosition?.measure()
      const panel = menu && scrollport && placeSuggestions(menu, scrollport, box, result, { left, top, right, bottom })
      const regions = [box, panel, result].filter((r): r is DOMRect => !!r && r.width > 0 && r.height > 0)
      if (!regions.length) { dismiss.current(); return }
      const x1 = Math.min(...regions.map(r => r.left)), x2 = Math.max(...regions.map(r => r.right))
      const y1 = Math.min(...regions.map(r => r.top)), y2 = Math.max(...regions.map(r => r.bottom))
      if (y2 <= top || y1 >= bottom || x2 <= left || x1 >= right) { dismiss.current(); return }
      const padding = Math.min(48, (right - left) * .09)
      // Keep a three-sigma bleed beyond each visible edge without allocating
      // the full height of a long grid to the feather filter.
      const x = Math.max(x1 - padding, left - 100), y = Math.max(y1 - padding, top - 100)
      const endX = Math.min(x2 + padding, right + 100), endY = Math.min(y2 + padding, bottom + 100)
      const rect = opening.current!
      for (const [key, value] of Object.entries({ x: x - bounds.x, y: y - bounds.y, width: endX - x, height: endY - y })) {
        const text = String(value)
        if (rect.getAttribute(key) !== text) rect.setAttribute(key, text)
      }
      veil!.dataset.mode = theme?.dataset.dkMode ?? theme?.dataset.euMode ?? theme?.dataset.theme ??
        (win!.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light')
      // ResizeObserver skips compositor travel. Follow a moving result or menu
      // only while its visible entrance or filter reflow is running.
      if ([menu, region].some(node => node?.getAnimations?.().some(animation =>
        animation.playState === 'running' && animation.effect?.getComputedTiming().endTime !== Infinity))) queue()
    }
    function queue() { if (!frame) frame = win!.requestAnimationFrame(position) }
    function unwatch() { fieldPosition.disconnect(); regionPosition?.disconnect() }
    function resizeView() { unwatch(); queue() }
    function scroll(event: Event) { if (!menu?.contains(event.target as Node)) queue() }
    const resize = new ResizeObserver(queue)
    for (const node of [anchor, menu, scrollport?.firstElementChild, region]) if (node) resize.observe(node)
    const changes = new MutationObserver(queue)
    // Direction changes can move the menu while the anchor stays still.
    for (let node: HTMLElement | null = anchor; node; node = node.parentElement) {
      changes.observe(node, { attributes: true, attributeFilter: ['dir', 'style', 'class', 'data-dk-mode', 'data-eu-mode', 'data-theme'] })
    }
    if (region) changes.observe(region, { attributes: true, attributeFilter: ['dir', 'style', 'class'] })
    position()
    doc.addEventListener('scroll', scroll, { capture: true, passive: true })
    win.addEventListener('resize', resizeView)
    view?.addEventListener('resize', queue)
    view?.addEventListener('scroll', queue)
    return () => {
      win.cancelAnimationFrame(frame)
      unwatch()
      resize.disconnect()
      changes.disconnect()
      doc.removeEventListener('scroll', scroll, true)
      win.removeEventListener('resize', resizeView)
      view?.removeEventListener('resize', queue)
      view?.removeEventListener('scroll', queue)
    }
  }, [active, host, field, popup, list, popupOpen, results])
  // Release the full-screen filter tree after its last exit frame. A fast
  // re-focus cancels the timeout and reverses the existing CSS transition.
  useEffect(() => {
    if (active || !host) return
    const timer = setTimeout(() => setHost(null), reduced ? 0 : 210)
    return () => clearTimeout(timer)
  }, [active, host, reduced])

  if (!host) return null
  return createPortal(<div ref={shade} className="eu-focus-veil" aria-hidden="true"
    data-active={active || undefined} data-reduced={reduced || undefined}>
    <svg width="100%" height="100%" focusable="false">
      <defs>
        <filter ref={blur} id={id + '-soft'} filterUnits="userSpaceOnUse" x="-84" y="-84" colorInterpolationFilters="sRGB">
          <feGaussianBlur stdDeviation="28" />
        </filter>
        <mask id={id + '-window'} x="0" y="0" width="100%" height="100%" maskUnits="userSpaceOnUse" style={{ maskType: 'luminance' }}>
          <rect width="100%" height="100%" fill="white" />
          <g fill="black" filter={'url(#' + id + '-soft)'}>
            <rect ref={opening} rx="36" />
          </g>
        </mask>
      </defs>
      <rect className="eu-focus-tint" width="100%" height="100%" mask={'url(#' + id + '-window)'} />
    </svg>
  </div>, host)
}
