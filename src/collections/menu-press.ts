import { useLayoutEffect, useRef, type RefObject } from 'react'
import { pointerBeyondViewport, pointerLeftViewport, pointerPressInterrupted } from '../lib/pointer-boundary.js'

// A mouse press can start on the opener, which lives outside the menu portal.
// Leaving the list allows re-entry. Leaving the window cancels this press.
export function useMenuPress(menu: RefObject<HTMLElement | null>) {
  const previous = useRef<HTMLElement | null>(null)
  const interrupted = useRef(false)
  useLayoutEffect(() => {
    const list = menu.current
    const doc = list?.ownerDocument
    const win = doc?.defaultView
    if (!list || !doc || !win) return
    let held: HTMLElement | null = null
    const release = () => {
      held?.removeAttribute('data-held')
      held = null
    }
    const interrupt = () => {
      release()
      previous.current = null
      interrupted.current = true
    }
    const reset = () => { interrupted.current = false }
    const rowFor = (target: EventTarget | null) => {
      const row = target instanceof win.Element ? target.closest<HTMLElement>('.eu-command') : null
      return row && list.contains(row) && !row.hasAttribute('data-disabled') ? row : null
    }
    function track(event: PointerEvent) {
      if (!event.isPrimary || (event.pointerType !== 'mouse' && event.type !== 'pointerdown')) return
      const row = rowFor(event.target)
      if (interrupted.current || event.buttons !== 1 || !row) return release()
      if (held === row) return
      release()
      held = row
      row.setAttribute('data-held', '')
    }
    function leave(event: PointerEvent) {
      const from = rowFor(event.target)
      const to = rowFor(event.relatedTarget)
      if (!from || from === to) return
      if (from === held) release()
      from.removeAttribute('data-follow')
      from.style.removeProperty('--eu-command-from')
      if (!to) previous.current = null
    }
    const controller = new win.AbortController()
    const options = { capture: true, signal: controller.signal }
    doc.addEventListener('pointerdown', event => {
      if (event.isPrimary) { release(); reset() }
    }, options)
    doc.addEventListener('keydown', event => {
      if (event.key === 'Enter' || event.key === ' ') reset()
    }, options)
    win.addEventListener('pointermove', event => {
      if (!event.isPrimary || event.pointerType !== 'mouse') return
      // Firefox can send the boundary sample with no buttons, followed by
      // a button-down sample on return. An ordinary hover is not a cancel.
      if (event.buttons ? pointerPressInterrupted(event, win) : pointerBeyondViewport(event, win)) interrupt()
      else if (!event.buttons) release()
    }, options)
    win.addEventListener('pointerout', event => {
      if (event.isPrimary && pointerLeftViewport(event, win)) interrupt()
    }, options)
    list.addEventListener('pointerdown', track, options)
    list.addEventListener('pointerover', track, options)
    list.addEventListener('pointermove', track, options)
    list.addEventListener('pointerout', leave, options)
    doc.addEventListener('pointerup', event => {
      if (!event.isPrimary) return
      if (pointerBeyondViewport(event, win)) interrupt()
      release()
    }, options)
    doc.addEventListener('pointercancel', event => { if (event.isPrimary) interrupt() }, options)
    win.addEventListener('blur', interrupt, { signal: controller.signal })
    doc.addEventListener('visibilitychange', () => { if (doc.hidden) interrupt() }, options)
    return () => { controller.abort(); release() }
  }, [menu])
  return { previous, interrupted }
}
