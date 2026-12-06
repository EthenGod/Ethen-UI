import { scrollActivity } from '../../src/lib/scroll-activity.js'
import { pointerBeyondViewport, pointerLeftViewport, pointerPressInterrupted } from '../../src/lib/pointer-boundary.js'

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

  const hover = win.matchMedia('(any-hover: hover)')
  const activity = scrollActivity(win, () => {
    rail.removeAttribute('data-scrolling')
    if (!locked) updateScrollRange()
    paint(win.scrollY)
  })
  let pointer: number | null = null
  let grab = 0
  let heldHeader = 0
  let height = 0
  let documentHeight = 0
  let flowBottom = 0
  let stickyBottom: number | null = null
  let overflow = 0
  let travel = 0
  let top = 0
  let size = 0
  let inset = 0
  let offset = 0
  let locked = false
  let shown = false
  let active = !doc.hidden && doc.hasFocus()
  let inside = active && hover.matches
  let keyboard = false
  let focused = false
  let scrollInputUntil = 0
  let previousScroll = win.scrollY
  let paintedOffset: number | undefined
  let paintedPercent: number | undefined
  let resizeFrame = 0

  function headerBottom(scroll: number) {
    return stickyBottom ?? Math.max(0, flowBottom - scroll)
  }
  function paint(scroll: number) {
    // The sticky origin and document range are cached until geometry changes.
    // A scrolling-out header follows the same native document offset.
    const nextTop = Math.min(height, Math.ceil(Math.max(heldHeader, headerBottom(scroll))) + inset)
    const length = Math.max(0, height - nextTop - inset)
    const available = !rail.hidden && overflow > 0 && length > 0
    const controlling = active && (inside || keyboard || focused || pointer !== null || rail.hasAttribute('data-scrolling'))
    const visible = available && !locked && controlling
    // Overlays lock the document. Retain its last gutter so opening a portal
    // cannot bump the content or its fixed backdrop sideways.
    if (!locked) root.toggleAttribute('data-eu-document-gap', visible)
    if (available && !locked) {
      const nextSize = Math.min(length, Math.max(24, length * height / documentHeight))
      travel = length - nextSize
      const progress = Math.min(1, Math.max(0, scroll / overflow))
      offset = progress * travel
      if (top !== nextTop) {
        top = nextTop
        setStyle('top', top + 'px')
      }
      if (size !== nextSize) {
        size = nextSize
        thumb.style.height = size + 'px'
      }
      if (paintedOffset !== offset) {
        paintedOffset = offset
        thumb.style.transform = 'translateY(' + offset + 'px)'
      }
      const percent = Math.round(progress * 100)
      if (paintedPercent !== percent) {
        paintedPercent = percent
        rail.setAttribute('aria-valuenow', String(percent))
      }
    }
    if (visible === shown) return
    if (!visible) {
      // Preserve the last rendered thumb until the shared opacity exit is done.
      setStyle('--dk-last-size', size + 'px')
      setStyle('--dk-last-offset', thumb.style.transform)
      activity.cancel()
      rail.removeAttribute('data-scrolling')
    }
    shown = visible
    rail.toggleAttribute('data-has-overflow-y', visible)
    rail.tabIndex = visible ? 0 : -1
    rail.inert = !visible
  }

  function updateScrollRange(viewport = height) {
    const next = root.scrollHeight
    if (next === documentHeight && viewport === height) return false
    height = viewport
    documentHeight = next
    overflow = Math.max(0, documentHeight - height)
    return true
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
      const nativeInset = Math.max(0, width - client)
      // The 100vw cap responds immediately to resizing. Some engines subtract a
      // stable native gutter from viewport units, so add back only that difference.
      const gap = Math.max(0, width - viewportUnit) + 'px'
      if (island.style.getPropertyValue('--eu-island-vw-gap') !== gap) island.style.setProperty('--eu-island-vw-gap', gap)
      if (island.style.getPropertyValue('--eu-island-native-inset') !== nativeInset + 'px') island.style.setProperty('--eu-island-native-inset', nativeInset + 'px')
    }
    inset = parseFloat(win.getComputedStyle(rail).getPropertyValue('--dk-rail-inset')) || 0
    updateScrollRange(root.clientHeight)
    const headerStyle = win.getComputedStyle(header!)
    const scroll = win.scrollY
    stickyBottom = headerStyle.position === 'sticky' ? header!.offsetHeight + (parseFloat(headerStyle.top) || 0) : null
    if (stickyBottom === null) flowBottom = header!.getBoundingClientRect().bottom + scroll
    paint(scroll)
  }
  function queueResize() {
    if (resizeFrame) return
    resizeFrame = win.requestAnimationFrame(() => {
      resizeFrame = 0
      resize()
    })
  }
  function onScroll() {
    const scroll = win.scrollY
    if (scroll === previousScroll) return
    previousScroll = scroll
    // Out-of-flow content can change scrollHeight without resizing the body.
    // Recheck at gesture boundaries or when the old range is exceeded.
    if (!locked && (!rail.hasAttribute('data-scrolling') || scroll > overflow)) updateScrollRange()
    // On touch-only pages, scrollIntoView and focus restoration must not
    // change the gutter. Actual touch/wheel input can keep the rail visible
    // through native momentum, even after the last input event.
    const inMotion = rail.hasAttribute('data-scrolling')
    if (active && !locked && !rail.hidden && overflow > 0 &&
      (inside || keyboard || focused || pointer !== null || inMotion || win.performance.now() < scrollInputUntil)) {
      if (!inMotion) rail.setAttribute('data-scrolling', '')
      activity.touch()
    }
    paint(scroll)
  }
  function toPointer(event: PointerEvent) {
    if (event.pointerId !== pointer || !travel || locked) return
    const distance = event.clientY - top - grab * size
    win.scrollTo({ top: Math.min(1, Math.max(0, distance / travel)) * overflow, behavior: 'instant' })
  }
  function start(event: PointerEvent) {
    if (event.button !== 0 || !event.isPrimary || pointer !== null || !shown) return
    event.preventDefault() // Preserve the currently focused field, as a native scrollbar does.
    const scroll = win.scrollY
    updateScrollRange()
    paint(scroll)
    const local = event.clientY - top - offset
    const onThumb = local >= 0 && local <= size
    grab = onThumb ? local / size : .5
    pointer = event.pointerId
    // A non-sticky title can scroll out from under the hand. Keep its origin while held.
    heldHeader = headerBottom(scroll)
    rail.setAttribute('data-eu-scroll-grabbed', '')
    rail.setPointerCapture(pointer)
    if (!onThumb) toPointer(event)
  }
  function finish(event?: PointerEvent) {
    if (pointer === null || (event && pointer !== event.pointerId)) return
    const id = pointer
    pointer = null
    rail.removeAttribute('data-eu-scroll-grabbed')
    if (rail.hasPointerCapture(id)) rail.releasePointerCapture(id)
    heldHeader = 0
    paint(win.scrollY)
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
  const dimensions = new ResizeObserver(queueResize)
  dimensions.observe(header)
  dimensions.observe(doc.body)
  function setInside(value: boolean) {
    if (inside === value && !keyboard) return
    inside = value
    keyboard = false
    paint(win.scrollY)
  }
  function checkMove(event: PointerEvent) {
    // A touch-only page can receive an initial synthesized mouseover. Once
    // an actual mouse moves, mixed-input devices can control the rail too.
    if (event.pointerType !== 'touch' &&
      (hover.matches || (event.type === 'pointermove' && (event.movementX || event.movementY || event.buttons)))) {
      setInside(!pointerBeyondViewport(event, win))
    }
    if (pointer === event.pointerId && pointerPressInterrupted(event, win)) finish(event)
  }
  function checkExit(event: PointerEvent) {
    if (!pointerLeftViewport(event, win)) return
    setInside(false)
    if (pointer === event.pointerId) finish(event)
  }
  function keydown(event: KeyboardEvent) {
    if (!['Tab', 'ArrowUp', 'ArrowDown', 'PageUp', 'PageDown', 'Home', 'End', ' '].includes(event.key)) return
    if (!keyboard) {
      keyboard = true
      paint(win.scrollY)
    }
  }
  function noteScrollInput(event: Event) {
    if (!active || locked) return
    scrollInputUntil = win.performance.now() + 150
    // A touchscreen scroll takes over from keyboard or mouse presence. Focus
    // on the scrollbar itself still holds the rail through its focus listener.
    if (event.type === 'touchmove' && event.isTrusted) setInside(false)
  }
  function setRailFocus(event: FocusEvent) {
    focused = event.type === 'focus'
    paint(win.scrollY)
  }
  function blur() {
    active = inside = keyboard = false
    scrollInputUntil = 0
    if (pointer !== null) finish()
    else paint(win.scrollY)
  }
  function focus() {
    active = !doc.hidden
    paint(win.scrollY)
  }
  function hidden() { if (doc.hidden) blur(); else if (doc.hasFocus()) focus() }
  win.addEventListener('pointermove', checkMove, { capture: true, passive: true })
  win.addEventListener('pointerover', checkMove, { capture: true, passive: true })
  win.addEventListener('pointerout', checkExit, { capture: true, passive: true })
  win.addEventListener('keydown', keydown, true)
  win.addEventListener('focus', focus)
  rail.addEventListener('focus', setRailFocus)
  rail.addEventListener('blur', setRailFocus)
  win.addEventListener('blur', blur)
  doc.addEventListener('visibilitychange', hidden)
  win.addEventListener('resize', queueResize)
  win.addEventListener('wheel', noteScrollInput, { capture: true, passive: true })
  win.addEventListener('touchmove', noteScrollInput, { capture: true, passive: true })
  win.addEventListener('scroll', onScroll, { passive: true })
  rail.addEventListener('pointerdown', start)
  rail.addEventListener('pointermove', toPointer)
  rail.addEventListener('pointerup', finish)
  rail.addEventListener('pointercancel', finish)
  rail.addEventListener('lostpointercapture', finish)
  resize()
  return () => {
    dimensions.disconnect()
    locks.disconnect()
    activity.cancel()
    win.cancelAnimationFrame(resizeFrame)
    win.removeEventListener('pointermove', checkMove, true)
    win.removeEventListener('pointerover', checkMove, true)
    win.removeEventListener('pointerout', checkExit, true)
    win.removeEventListener('keydown', keydown, true)
    win.removeEventListener('focus', focus)
    win.removeEventListener('blur', blur)
    doc.removeEventListener('visibilitychange', hidden)
    win.removeEventListener('resize', queueResize)
    win.removeEventListener('wheel', noteScrollInput, true)
    win.removeEventListener('touchmove', noteScrollInput, true)
    win.removeEventListener('scroll', onScroll)
    rail.remove()
    root.removeAttribute('data-eu-document-gap')
    root.removeAttribute('data-eu-document-rail')
  }
}
