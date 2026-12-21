/*! Desktop-UI-Kit glass-runtime.js, GPL-3.0-only. Copyright EthenGod and contributors.
 * From commit 6e2c8a657069e7e8a73dc69a2fae6f25241def5b. Press targets and edge reflection adapted; see SOURCES.md. */

// A synchronous .matches read during a press can consume a pending
// Chromium change notification. Read live values and listen on separate
// lists, shared by all theme roots in this document.
const mediaByDocument = new WeakMap()
/** @param {Document} document */
export function glassMedia(document) {
  const cached = mediaByDocument.get(document)
  if (cached) return cached
  const win = document.defaultView
  function observe(query) {
    const value = win.matchMedia(query)
    return { get matches() { return value.matches }, changes: win.matchMedia(query) }
  }
  const media = {
    fine: observe('(any-pointer:fine) and (any-hover:hover)'),
    reduced: observe('(prefers-reduced-motion:reduce)'),
    contrast: observe('(prefers-contrast:more)'),
    forced: observe('(forced-colors:active)'),
    opaque: observe('(prefers-reduced-transparency:reduce)'),
    transparent: win.matchMedia('(prefers-reduced-transparency:no-preference)'),
  }
  mediaByDocument.set(document, media)
  return media
}
