/*! Desktop-UI-Kit glass-runtime.js, GPL-3.0-only. Copyright EthenGod and contributors.
 * From commit 6e2c8a657069e7e8a73dc69a2fae6f25241def5b. Press targets and edge reflection adapted; see SOURCES.md. */

import { pointerPressInterrupted } from '../lib/pointer-boundary.js'

// A menu and its opener can live in separate theme roots. Share just the
// primary mouse drag, scoped to its document. Native release still picks the action.
export const menuDrags = new WeakMap()
function menuDragTarget(drag, event) {
  const { button } = drag
  if (button) {
    if (!button.isConnected || button.getAttribute('aria-expanded') !== 'true') return null
    const box = drag.box ??= button.getBoundingClientRect()
    if (event.clientX >= box.left && event.clientX < box.right &&
      event.clientY >= box.top && event.clientY < box.bottom) return button
    if (!drag.popup) {
      const id = button.getAttribute('aria-controls')
      const menu = id && button.ownerDocument.getElementById(id)
      if (menu && menu.matches('.eu-commands')) drag.popup = menu.closest('.eu-collection-popup')
    }
  }
  const { popup } = drag
  if (!popup?.isConnected || popup.hasAttribute('data-exiting')) return null
  const row = event.target.closest?.('.eu-command')
  if (row && popup.contains(row)) return row.hasAttribute('data-disabled') ? null : row
  return popup
}

// One ownership lookup per document per event. Independent themes still
// observe exits and cross-root drags, including panels rendered in portals.
const byDocument = new WeakMap()

export function subscribePointerMoves(root, handler) {
  const doc = root.ownerDocument
  let group = byDocument.get(doc)
  if (!group) {
    const listeners = new Map()
    const dispatch = event => {
      const owner = event.target?.closest?.('[data-dk-theme]')
      for (const [callback, theme] of listeners) callback(event, theme === owner)
    }
    group = { listeners, dispatch }
    byDocument.set(doc, group)
    doc.addEventListener('pointermove', dispatch, { passive: true })
  }
  group.listeners.set(handler, root)
  return () => {
    if (!group.listeners.delete(handler) || group.listeners.size) return
    doc.removeEventListener('pointermove', group.dispatch)
    byDocument.delete(doc)
  }
}

// Resolve one target before any theme changes its spring. An undefined
// target is an unrelated move. Null releases a held command in a theme
// that the pointer has left, without ending a drag into a portal.
const captures = new WeakMap()
export function subscribeDragMoves(root, signal, handler) {
  if (signal.aborted) return
  const doc = root.ownerDocument
  const win = doc.defaultView
  let group = captures.get(doc)
  if (!group) {
    const listeners = new Map()
    const dispatch = event => {
      const interrupted = pointerPressInterrupted(event, win)
      const drag = menuDrags.get(doc)
      let next, owner
      if (drag && drag.id === event.pointerId) {
        if (interrupted) menuDrags.delete(doc)
        else if (event.buttons === 1 && event.isPrimary) {
          next = menuDragTarget(drag, event)
          owner = next?.closest('[data-dk-theme]')
        }
      }
      for (const [callback, theme] of listeners) {
        callback(event, interrupted, next && theme !== owner ? null : next, drag?.popup)
      }
    }
    group = { listeners, dispatch }
    captures.set(doc, group)
    win.addEventListener('pointermove', dispatch, { capture: true, passive: true })
  }
  group.listeners.set(handler, root)
  signal.addEventListener('abort', () => {
    if (!group.listeners.delete(handler) || group.listeners.size) return
    win.removeEventListener('pointermove', group.dispatch, true)
    captures.delete(doc)
    // The opener may already have been detached from its theme by React.
    menuDrags.delete(doc)
  }, { once: true })
}
