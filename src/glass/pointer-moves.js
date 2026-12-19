/*! Desktop-UI-Kit glass-runtime.js, GPL-3.0-only. Copyright EthenGod and contributors.
 * From commit 6e2c8a657069e7e8a73dc69a2fae6f25241def5b. Press targets and edge reflection adapted; see SOURCES.md. */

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
