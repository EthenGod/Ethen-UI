import { useLayoutEffect, useRef, type RefObject } from 'react'
import { observePosition } from '../lib/observe-position.js'
import { pointerBeyondViewport, pointerLeftViewport, pointerPressInterrupted } from '../lib/pointer-boundary.js'

function clearFollow(row: HTMLElement) {
  if (!row.hasAttribute('data-follow')) return
  row.removeAttribute('data-follow')
  row.style.removeProperty('--eu-command-from')
}

// A mouse press can start on the opener, which lives outside the menu portal.
// Leaving the list allows re-entry. Leaving the window cancels this press.
export function useMenuPress(menu: RefObject<HTMLElement | null>, exiting: boolean) {
  const previous = useRef<HTMLElement | null>(null)
  const cancelRelease = useRef(false)
  useLayoutEffect(() => {
    const list = menu.current
    const doc = list?.ownerDocument
    const win = doc?.defaultView
    if (exiting || !list || !doc || !win) return
    let interrupted = false
    let held: HTMLElement | null = null
    // Scrolling or rerendering an open menu can move an item without
    // sending pointerout until release. Recheck only during a mouse hold
    // on layout changes, never on every pointermove or animation frame.
    let point: { x: number; y: number } | null = null
    const recheck = () => {
      if (point && held && (held.hasAttribute('data-disabled') ||
          !held.contains(doc.elementFromPoint(point.x, point.y)))) release()
    }
    // Popup motion and stylesheet changes can move a command without
    // mutating the list or dispatching pointerout. Track only the held
    // row, and keep watching small shifts that stay under the pointer.
    let position: IntersectionObserver | undefined
    function moved(box: DOMRectReadOnly, current: IntersectionObserver) {
      if (position !== current) return
      current.disconnect()
      recheck()
      position = held ? observePosition(held, box, moved) : undefined
    }
    const changes = new win.MutationObserver(recheck)
    const release = () => {
      if (!held) return
      changes.disconnect()
      position?.disconnect()
      position = undefined
      point = null
      held.removeAttribute('data-held')
      held = null
    }
    const forget = () => {
      if (previous.current) clearFollow(previous.current)
      previous.current = null
    }
    const interrupt = () => {
      release()
      forget()
      interrupted = true
    }
    const reset = () => {
      interrupted = false
      cancelRelease.current = false
    }
    const rowFor = (target: EventTarget | null) => {
      const row = target instanceof win.Element ? target.closest<HTMLElement>('.eu-command') : null
      return row && list.contains(row) && !row.hasAttribute('data-disabled') ? row : null
    }
    const track = (event: PointerEvent) => {
      if (!event.isPrimary || (event.pointerType !== 'mouse' && event.type !== 'pointerdown')) return
      const row = rowFor(event.target)
      if (interrupted || event.buttons !== 1 || !row) return release()
      if (held === row) {
        if (point) { point.x = event.clientX; point.y = event.clientY }
        return
      }
      release()
      held = row
      if (event.pointerType === 'mouse') {
        if (win.IntersectionObserver) position = observePosition(row, row.getBoundingClientRect(), moved)
        changes.observe(list, { childList: true, attributeFilter: ['style'] })
        changes.observe(row, { attributeFilter: ['data-disabled'] })
        point = { x: event.clientX, y: event.clientY }
      }
      row.setAttribute('data-held', '')
    }
    function leave(event: PointerEvent) {
      const from = rowFor(event.target)
      const to = rowFor(event.relatedTarget)
      if (!from || from === to) return
      if (from === held) release()
      if (!to) forget()
    }
    const controller = new win.AbortController()
    const options = { capture: true, signal: controller.signal }
    doc.addEventListener('pointerdown', event => {
      if (event.isPrimary) { release(); reset() }
    }, options)
    doc.addEventListener('keydown', event => {
      if (event.key === 'Enter' || event.key === ' ') reset()
      // React Aria moves focus on Home and End, but can leave the browser's
      // scroll armed. A second scroll can undo the move on the next frame.
      if ((event.key === 'Home' || event.key === 'End') && !event.altKey && !event.metaKey &&
          !event.isComposing && rowFor(event.target)) event.preventDefault()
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
    list.closest('.eu-collection-popup')?.addEventListener('scroll', recheck, options)
    list.addEventListener('pointerdown', track, options)
    // A popup can move under a stationary pointer while opening, scrolling
    // or repositioning. Only a press or a real move may arm a command.
    list.addEventListener('pointermove', track, options)
    list.addEventListener('pointerout', leave, options)
    doc.addEventListener('pointerup', event => {
      if (!event.isPrimary) return
      // React Aria can synthesize a click on the release target. WebKit
      // may report the boundary change only at pointerup.
      const row = rowFor(event.target)
      if (pointerBeyondViewport(event, win) || (event.pointerType === 'mouse' && row && row !== held)) interrupt()
      else release()
      // Only suppress the action associated with this physical release.
      // A later virtual click has no corresponding pointerdown to reset it.
      cancelRelease.current = interrupted && event.button === 0 && !!row
    }, options)
    doc.addEventListener('pointercancel', event => { if (event.isPrimary) interrupt() }, options)
    win.addEventListener('blur', interrupt, { signal: controller.signal })
    doc.addEventListener('visibilitychange', () => { if (doc.hidden) interrupt() }, options)
    // The portal can return without a fresh mount. Its old slide must
    // not replay when the outgoing pseudo-element is restored.
    return () => {
      controller.abort()
      release()
      forget()
      cancelRelease.current = false
    }
  }, [menu, exiting])
  function follow(row: HTMLElement) {
    const prior = previous.current
    previous.current = row
    if (!prior || row === prior) return
    // Home and End can cross an entire scrolled menu. Only hand off
    // between neighbours, starting where the wash is actually painted.
    if (prior !== row.previousElementSibling && prior !== row.nextElementSibling) return clearFollow(prior)
    const wash = getComputedStyle(prior, '::before')
    const pose = wash.animationName === 'eu-command-follow' && wash.transform !== 'none'
      ? new DOMMatrixReadOnly(wash.transform) : null
    const y = prior.offsetTop - row.offsetTop + (prior.offsetHeight - row.offsetHeight) / 2 + (pose?.m42 ?? 0)
    // A wrapped label can be taller than the entire remaining menu.
    // Match both edges without stretching the label or the hit area.
    const from = parseFloat(wash.height) * (pose?.m22 ?? 1)
    const to = parseFloat(getComputedStyle(row, '::before').height)
    const scale = from > 0 && to > 0 ? from / to : 1
    clearFollow(prior)
    if (y || scale !== 1) {
      row.style.setProperty('--eu-command-from', `translateY(${y}px) scaleY(${scale})`)
      row.setAttribute('data-follow', '')
    }
  }
  return { follow, cancelRelease }
}
