import { pointerLeftViewport, pointerPressInterrupted } from '../../src/lib/pointer-boundary.js'

/*! Document adaptation of Desktop UI Kit's scroll-area, 6e2c8a6 (GPL-3.0-only).
 * The shared rail and thumb paint against the native window's scroll offset. */
export function observeDocumentScrollbar(header: HTMLElement | null) {
  if (!header || typeof ResizeObserver === 'undefined') return
  const doc = header.ownerDocument
  const win = doc.defaultView!
  const root = doc.documentElement
  const island = header.matches('.eu-suite-glass .eu-suite-header') ? header : null
  const rail = doc.createElement('div')
  const thumb = doc.createElement('div')
  rail.className = 'eu-document-scrollbar eu-scrollbar'
  rail.toggleAttribute('data-eu-glass-rail', !!header.closest('[data-library="glass"]'))
  thumb.className = 'eu-scroll-thumb'
  rail.dataset.orientation = thumb.dataset.orientation = 'vertical'
  rail.setAttribute('role', 'scrollbar')
  rail.setAttribute('aria-label', '页面滚动')
  rail.setAttribute('aria-controls', 'root')
  rail.setAttribute('aria-valuemin', '0')
  rail.setAttribute('aria-valuemax', '100')
  rail.tabIndex = -1
  rail.inert = true
  rail.setAttribute('aria-orientation', 'vertical')
  rail.append(thumb)
  doc.body.append(rail)
  root.setAttribute('data-eu-document-rail', '')

  let activeTimer: number | undefined
  let settleTimer: number | undefined
  let pointer: number | null = null
  let grab = 0
  let heldHeader = 0
  let overflow = 0
  let travel = 0
  let inset = 0
  let locked = false

  function geometry() {
    const height = root.clientHeight
    const visibleHeader = Math.max(0, header!.getBoundingClientRect().bottom)
    const top = Math.min(height, Math.ceil(Math.max(heldHeader, visibleHeader)) + inset)
    const length = Math.max(0, height - top - inset)
    overflow = Math.max(0, root.scrollHeight - height)
    const shown = !rail.hidden && !locked && overflow > 0 && length > 0
    if (shown) {
      const size = Math.min(length, Math.max(24, length * height / root.scrollHeight))
      travel = length - size
      const offset = Math.min(1, Math.max(0, win.scrollY / overflow)) * travel
      setStyle('top', top + 'px')
      setStyle('--dk-last-size', size + 'px')
      setStyle('--dk-last-offset', 'translateY(' + offset + 'px)')
      const percent = String(Math.round(Math.min(1, Math.max(0, win.scrollY / overflow)) * 100))
      if (rail.getAttribute('aria-valuenow') !== percent) rail.setAttribute('aria-valuenow', percent)
    }
    // On overflow loss keep the last painted geometry until the shared rail finishes its fade.
    if (shown !== rail.hasAttribute('data-has-overflow-y')) {
      rail.toggleAttribute('data-has-overflow-y', shown)
      rail.tabIndex = shown ? 0 : -1
      rail.inert = !shown
    }
  }

  function setStyle(property: string, value: string) {
    if (rail.style.getPropertyValue(property) !== value) rail.style.setProperty(property, value)
  }
  function resize() {
    // Keep both native axes when zoom or wide content needs a horizontal scrollbar.
    locked = [root, doc.body].some(el => /^(hidden|clip)$/.test(win.getComputedStyle(el).overflowY))
    if (!locked) {
      const nativeAxes = doc.body.scrollWidth > root.clientWidth + 1
      root.toggleAttribute('data-eu-document-rail', !nativeAxes)
      rail.hidden = nativeAxes
    }
    if (island) {
      // Include a classic scrollbar in the island's center. Mobile browsers
      // can instead expand innerWidth to fit overflowing content after rotation.
      // WebKit can still include a real native gutter in 100vw on that branch.
      const inner = win.innerWidth
      const client = root.clientWidth
      const viewportUnit = parseFloat(win.getComputedStyle(island).maxWidth)
      const width = inner > client && !win.matchMedia(`(min-width: ${inner - .5}px)`).matches
        ? Math.min(inner, Math.max(client, viewportUnit)) : inner
      const reserved = parseFloat(win.getComputedStyle(root).marginInlineEnd) || 0
      const nativeInset = Math.max(0, width - root.offsetWidth - reserved)
      // The 100vw cap responds immediately to resizing. Some engines subtract a
      // stable native gutter from viewport units, so add back only that difference.
      island.style.setProperty('--eu-island-vw-gap', Math.max(0, width - viewportUnit) + 'px')
      island.style.setProperty('--eu-island-native-inset', nativeInset + 'px')
    }
    inset = parseFloat(win.getComputedStyle(rail).getPropertyValue('--dk-rail-inset')) || 0
    geometry()
  }
  function onScroll() {
    geometry()
    if (!rail.hasAttribute('data-has-overflow-y')) return
    rail.setAttribute('data-scrolling', '')
    win.clearTimeout(activeTimer)
    activeTimer = win.setTimeout(() => rail.removeAttribute('data-scrolling'), 500)
  }
  function toPointer(event: PointerEvent) {
    if (event.pointerId !== pointer || !travel || locked) return
    const distance = event.clientY - rail.getBoundingClientRect().top - grab * thumb.getBoundingClientRect().height
    win.scrollTo({ top: Math.min(1, Math.max(0, distance / travel)) * overflow, behavior: 'instant' })
  }
  function start(event: PointerEvent) {
    if (event.button !== 0 || !event.isPrimary || pointer !== null || locked || !overflow) return
    event.preventDefault() // Preserve the currently focused field, as a native scrollbar does.
    rail.removeAttribute('data-resuming')
    const box = thumb.getBoundingClientRect()
    const onThumb = event.clientY >= box.top && event.clientY <= box.bottom
    grab = onThumb ? (event.clientY - box.top) / box.height : .5
    pointer = event.pointerId
    // A non-sticky title can scroll out from under the hand. Keep this track origin while held.
    heldHeader = Math.max(0, header!.getBoundingClientRect().bottom)
    rail.setPointerCapture(pointer)
    if (!onThumb) toPointer(event)
  }
  function finish(event?: PointerEvent) {
    if (pointer === null || (event && pointer !== event.pointerId)) return
    const id = pointer
    pointer = null
    if (rail.hasPointerCapture(id)) rail.releasePointerCapture(id)
    if (heldHeader > Math.max(0, header!.getBoundingClientRect().bottom) + 1) {
      rail.setAttribute('data-resuming', '')
      win.clearTimeout(settleTimer)
      settleTimer = win.setTimeout(() => rail.removeAttribute('data-resuming'), 160)
    }
    heldHeader = 0
    geometry()
  }
  // Overlay primitives lock the page by changing overflow. A scene may also write
  // unrelated CSS variables to these nodes, so only remeasure when the lock changes.
  const lockStyle = () => [root, doc.body].map(el => el.style.overflowY).join('/')
  let previousLock = lockStyle()
  const locks = new MutationObserver(() => {
    const current = lockStyle()
    if (current !== previousLock) { previousLock = current; resize() }
  })
  for (const el of [root, doc.body]) locks.observe(el, { attributes: true, attributeFilter: ['style'] })
  const size = new ResizeObserver(resize)
  size.observe(header)
  size.observe(doc.body)
  function checkMove(event: PointerEvent) {
    if (pointer === event.pointerId && pointerPressInterrupted(event, win)) finish(event)
  }
  function checkExit(event: PointerEvent) {
    if (pointer === event.pointerId && pointerLeftViewport(event, win)) finish(event)
  }
  const blur = () => finish()
  function hidden() { if (doc.hidden) finish() }
  win.addEventListener('pointermove', checkMove, { capture: true, passive: true })
  win.addEventListener('pointerout', checkExit, { capture: true, passive: true })
  win.addEventListener('blur', blur)
  doc.addEventListener('visibilitychange', hidden)
  win.addEventListener('resize', resize)
  win.addEventListener('scroll', onScroll, { passive: true })
  rail.addEventListener('pointerdown', start)
  rail.addEventListener('pointermove', toPointer)
  rail.addEventListener('pointerup', finish)
  rail.addEventListener('pointercancel', finish)
  rail.addEventListener('lostpointercapture', finish)
  resize()
  return () => {
    size.disconnect()
    locks.disconnect()
    win.clearTimeout(activeTimer)
    win.clearTimeout(settleTimer)
    win.removeEventListener('pointermove', checkMove, true)
    win.removeEventListener('pointerout', checkExit, true)
    win.removeEventListener('blur', blur)
    doc.removeEventListener('visibilitychange', hidden)
    win.removeEventListener('resize', resize)
    win.removeEventListener('scroll', onScroll)
    rail.remove()
    root.removeAttribute('data-eu-document-rail')
  }
}
