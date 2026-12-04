'use client'

import { useEffect, useId, useLayoutEffect, useRef, useState, type RefObject } from 'react'
import { createPortal } from 'react-dom'

interface FocusShadeProps {
  active: boolean
  reduced: boolean
  field: RefObject<HTMLDivElement | null>
  popup: RefObject<HTMLDivElement | null>
  results?: RefObject<HTMLElement | null>
  popupOpen: boolean
  onDismiss: () => void
}

/** A fixed SVG veil with a feathered luminance opening. It never receives pointer events. */
export function FocusShade({ active, reduced, field, popup, results, popupOpen, onDismiss }: FocusShadeProps) {
  const id = useId()
  const shade = useRef<HTMLDivElement>(null)
  const blur = useRef<SVGFilterElement>(null)
  const opening = useRef<SVGRectElement>(null)
  const resultOpening = useRef<SVGRectElement>(null)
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
      const a = anchor!.getBoundingClientRect(), b = menu?.getBoundingClientRect()
      // Flip and nested scrolling can move the menu independently of its trigger.
      const x1 = Math.min(a.left, b?.left ?? a.left), y1 = Math.min(a.top, b?.top ?? a.top)
      const x2 = Math.max(a.right, b?.right ?? a.right), y2 = Math.max(a.bottom, b?.bottom ?? a.bottom)
      if (y2 < top + 24 || y1 > bottom - 24 || x2 <= left || x1 >= right) {
        dismiss.current()
        return
      }
      const padding = Math.min(48, (right - left) * .09)
      function place(node: SVGRectElement, x: number, y: number, endX: number, endY: number) {
        // Limit the blurred paint to the visible viewport plus its feather, even for long result lists.
        const minX = Math.max(x - padding, left - 100), minY = Math.max(y - padding, top - 100)
        const maxX = Math.min(endX + padding, right + 100), maxY = Math.min(endY + padding, bottom + 100)
        for (const [key, value] of Object.entries({ x: minX - bounds.x, y: minY - bounds.y,
          width: Math.max(0, maxX - minX), height: Math.max(0, maxY - minY) })) {
          const text = String(value)
          if (node.getAttribute(key) !== text) node.setAttribute(key, text)
        }
      }
      place(opening.current!, x1, y1, x2, y2)
      const found = results?.current?.getBoundingClientRect()
      if (found && found.width && found.height && found.bottom >= top && found.top <= bottom) {
        place(resultOpening.current!, found.left, found.top, found.right, found.bottom)
      } else resultOpening.current!.setAttribute('width', '0')
      veil!.dataset.mode = theme?.dataset.dkMode ?? theme?.dataset.euMode ?? theme?.dataset.theme ??
        (win!.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light')
      // ResizeObserver skips compositor travel. Follow a moving result or menu
      // only while its visible entrance or filter reflow is running.
      if ([menu, results?.current].some(node => node?.getAnimations().some(animation =>
        animation.playState === 'running' && animation.effect?.getComputedTiming().endTime !== Infinity))) queue()
    }
    function queue() { if (!frame) frame = win!.requestAnimationFrame(position) }
    function scroll(event: Event) { if (!menu?.contains(event.target as Node)) queue() }
    const resize = new ResizeObserver(queue)
    for (const node of [anchor, menu, results?.current]) if (node) resize.observe(node)
    const changes = new MutationObserver(queue)
    if (theme) changes.observe(theme, { attributes: true, attributeFilter: ['data-dk-mode', 'data-eu-mode', 'data-theme'] })
    if (menu) changes.observe(menu, { attributes: true, attributeFilter: ['style', 'data-side'] })
    position()
    doc.addEventListener('scroll', scroll, { capture: true, passive: true })
    win.addEventListener('resize', queue)
    view?.addEventListener('resize', queue)
    view?.addEventListener('scroll', queue)
    return () => {
      win.cancelAnimationFrame(frame)
      resize.disconnect()
      changes.disconnect()
      doc.removeEventListener('scroll', scroll, true)
      win.removeEventListener('resize', queue)
      view?.removeEventListener('resize', queue)
      view?.removeEventListener('scroll', queue)
    }
  }, [active, host, field, popup, popupOpen, results])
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
            <rect ref={opening} rx="36" /><rect ref={resultOpening} rx="36" />
          </g>
        </mask>
      </defs>
      <rect className="eu-focus-tint" width="100%" height="100%" mask={'url(#' + id + '-window)'} />
    </svg>
  </div>, host)
}
