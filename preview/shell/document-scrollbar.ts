import { observeRailBackdrop } from './document-rail-backdrop.js'
import { releaseDetachedTransitions } from '../../src/lib/detached-transitions.js'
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

  const host = header.closest<HTMLElement>('.eu-suite-root,.eu-proof-root')
  const backdrop = host && observeRailBackdrop(host, rail)
  const hover = win.matchMedia('(any-hover: hover)')
  const reduce = win.matchMedia('(prefers-reduced-motion: reduce)')
  let appReduced = host?.dataset.reduceMotion === 'true'
  const activity = scrollActivity(win, () => {
    scrollPresence = false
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
  let inside = active && hover.matches && root.matches(':hover')
  let keyboard = false
  let focused = false
  let scrollInputUntil = 0
  let pagingFrame: number | undefined
  let scrollPresence = false
  let previousScroll = win.scrollY
  let paintedOffset: number | undefined
  let paintedPercent: number | undefined
  let resizeFrame = 0
  let motionFrame = 0
  let motionAt = 0
  let seek: { from: number; to: number; at: number | null; duration: number; written: number } | null = null

  function canAnimate() { return !reduce.matches && !appReduced }

  function renderThumb(value: number) {
    if (paintedOffset !== value) {
      paintedOffset = value
      thumb.style.transform = 'translateY(' + value + 'px)'
    }
    backdrop?.update(top + value, size, height)
  }

  function stopSeek() { seek = null }

  function tick(now: number) {
    motionFrame = 0
    if (seek) {
      const move = seek
      move.at ??= now
      const t = Math.min(1, (now - move.at) / move.duration)
      const eased = t * t * (3 - 2 * t)
      win.scrollTo({ top: move.from + (move.to - move.from) * eased, behavior: 'instant' })
      move.written = win.scrollY
      paint(move.written, true)
      if (t < 1 && seek === move) motionFrame = win.requestAnimationFrame(tick)
      else stopSeek()
      return
    }
    const delta = (paintedOffset ?? offset) - offset
    // Only the visual handle trails. A bounded exponential is continuous
    // through reversals and doesn't queue future scroll positions.
    // A scroll can be delivered after the current frame's timestamp. Never
    // increase the lag or rewind its clock on that first frame.
    const sample = Math.max(now, motionAt)
    const tail = Math.max(-10, Math.min(10, delta * Math.exp(-(sample - motionAt) / 28)))
    renderThumb(Math.abs(tail) < .18 ? offset : offset + tail)
    if (paintedOffset !== offset) {
      motionAt = sample
      motionFrame = win.requestAnimationFrame(tick)
    }
  }

  function scheduleMotion() {
    if (motionFrame) return
    motionAt = win.performance.now()
    motionFrame = win.requestAnimationFrame(tick)
  }

  function stopMotion() {
    stopSeek()
    win.cancelAnimationFrame(motionFrame)
    motionFrame = 0
  }

  function seekTo(target: number, scroll: number) {
    stopSeek()
    if (!canAnimate() || Math.abs(target - scroll) < 2) {
      win.scrollTo({ top: target, behavior: 'instant' })
      paint(win.scrollY, true)
      return
    }
    const distance = Math.abs(target - scroll)
    seek = { from: scroll, to: target, at: null, written: scroll,
      duration: Math.min(330, 170 + 155 * Math.sqrt(distance / overflow)) }
    scheduleMotion()
  }

  function motionPreference() {
    appReduced = host?.dataset.reduceMotion === 'true'
    if (!canAnimate()) {
      if (seek) win.scrollTo({ top: seek.to, behavior: 'instant' })
      stopMotion()
      paint(win.scrollY, true)
    }
  }

  function hasLocalControl() {
    return pointer !== null || (active && (inside || keyboard || focused))
  }
  function releaseScrollPresence() {
    if (pagingFrame !== undefined) win.cancelAnimationFrame(pagingFrame)
    pagingFrame = undefined
    scrollInputUntil = 0
    scrollPresence = false
    activity.cancel()
    rail.removeAttribute('data-scrolling')
  }

  function headerBottom(scroll: number) {
    return stickyBottom ?? Math.max(0, flowBottom - scroll)
  }
  function paint(scroll: number, direct = false) {
    // The sticky origin and document range are cached until geometry changes.
    // A scrolling-out header follows the same native document offset.
    const nextTop = Math.min(height, Math.ceil(Math.max(heldHeader, headerBottom(scroll))) + inset)
    const length = Math.max(0, height - nextTop - inset)
    const available = !rail.hidden && overflow > 0 && length > 0
    const controlling = !doc.hidden && (hasLocalControl() || scrollPresence)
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
        setStyle('--eu-document-thumb-height', size + 'px')
      }
      if (direct || !shown || !visible || !canAnimate() || pointer !== null || seek) renderThumb(offset)
      else if (paintedOffset !== offset) {
        const delta = (paintedOffset ?? offset) - offset
        if (Math.abs(delta) > 10) renderThumb(offset + Math.sign(delta) * 10)
        scheduleMotion()
      }
      const percent = Math.round(progress * 100)
      if (paintedPercent !== percent) {
        paintedPercent = percent
        setStyle('--eu-thumb-anchor', String(percent / 100))
        rail.setAttribute('aria-valuenow', String(percent))
      }
    }
    if (visible === shown) return
    if (!visible) {
      // Preserve the last rendered thumb until the shared opacity exit is done.
      setStyle('--dk-last-size', size + 'px')
      setStyle('--dk-last-offset', thumb.style.transform)
      stopMotion()
      releaseScrollPresence()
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
    const geometryChanged = updateScrollRange(root.clientHeight)
    if (geometryChanged || locked || rail.hidden) stopMotion()
    backdrop?.layout()
    const headerStyle = win.getComputedStyle(header!)
    const scroll = win.scrollY
    stickyBottom = headerStyle.position === 'sticky' ? header!.offsetHeight + (parseFloat(headerStyle.top) || 0) : null
    if (stickyBottom === null) flowBottom = header!.getBoundingClientRect().bottom + scroll
    paint(scroll, true)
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
    if (seek && Math.abs(seek.written - scroll) > 1) stopSeek()
    // Out-of-flow content can change scrollHeight without resizing the body.
    // Recheck at gesture boundaries or when the old range is exceeded.
    if (!locked && (!rail.hasAttribute('data-scrolling') || scroll > overflow)) updateScrollRange()
    // A visible window can consume a real scroll without owning keyboard
    // focus. Arm from input, then grant presence only when the page moves.
    if (!doc.hidden && !locked && !rail.hidden && overflow > 0) {
      scrollPresence ||= pagingFrame !== undefined || win.performance.now() < scrollInputUntil
      if (scrollPresence || hasLocalControl()) {
        if (!rail.hasAttribute('data-scrolling')) rail.setAttribute('data-scrolling', '')
        activity.touch()
      }
    }
    paint(scroll)
  }
  function toPointer(event: PointerEvent) {
    if (event.pointerId !== pointer || !travel || locked) return
    const distance = event.clientY - top - grab * size
    win.scrollTo({ top: Math.min(1, Math.max(0, distance / travel)) * overflow, behavior: 'instant' })
    paint(win.scrollY, true)
  }
  function start(event: PointerEvent) {
    if (event.button !== 0 || !event.isPrimary || pointer !== null || !shown) return
    event.preventDefault() // Preserve the currently focused field, as a native scrollbar does.
    const scroll = win.scrollY
    updateScrollRange()
    paint(scroll)
    const local = event.clientY - top - (paintedOffset ?? offset)
    if (local < 0 || local > size) {
      if (travel) seekTo(Math.min(1, Math.max(0, (event.clientY - top - size / 2) / travel)) * overflow, scroll)
      return
    }
    stopMotion()
    grab = (event.clientY - top - offset) / size
    pointer = event.pointerId
    // A non-sticky title can scroll out from under the hand. Keep its origin while held.
    heldHeader = headerBottom(scroll)
    rail.setAttribute('data-eu-scroll-grabbed', '')
    rail.setPointerCapture(pointer)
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
  const motionObserver = new MutationObserver(motionPreference)
  if (host) motionObserver.observe(host, { attributes: true, attributeFilter: ['data-reduce-motion'] })
  reduce.addEventListener('change', motionPreference)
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
      if (pointerBeyondViewport(event, win)) leaveViewport(event)
      else setInside(true)
    }
    if (pointer === event.pointerId && pointerPressInterrupted(event, win)) finish(event)
  }
  function leaveViewport(event: PointerEvent) {
    inside = keyboard = false
    releaseScrollPresence()
    if (pointer === event.pointerId) finish(event)
    else paint(win.scrollY)
  }
  function checkExit(event: PointerEvent) {
    if (pointerLeftViewport(event, win)) leaveViewport(event)
  }
  function checkRootLeave(event: PointerEvent) {
    if (event.target === root && event.pointerType !== 'touch') leaveViewport(event)
  }
  function keydown(event: KeyboardEvent) {
    if (locked || !['Tab', 'ArrowUp', 'ArrowDown', 'PageUp', 'PageDown', 'Home', 'End', ' '].includes(event.key)) return
    const target = event.target
    // Space activates the popup. An already queued scroll (e.g. to its
    // trigger) must not start a gutter transition as the page locks.
    if (event.key === ' ' && target instanceof win.HTMLElement &&
        target.closest('button[aria-expanded], button[aria-haspopup]:not([aria-haspopup="false"])')) {
      stopSeek()
      return
    }
    // Text editing can consume Space, Home and the arrow keys without moving
    // the page. PageDown also moves the caret on some platforms. Let an
    // actual scroll reveal the rail, keeping the editor width steady otherwise.
    if (event.key !== 'Tab' && target instanceof win.HTMLElement &&
        (target.isContentEditable || target instanceof win.HTMLTextAreaElement ||
          (target instanceof win.HTMLInputElement && target.selectionStart !== null))) {
      noteScrollInput(event)
      return
    }
    stopSeek()
    if (!keyboard) {
      keyboard = true
      paint(win.scrollY)
    }
  }
  function armScrollInput() {
    scrollInputUntil = win.performance.now() + 220
  }
  function noteScrollInput(event: Event) {
    if (doc.hidden || locked || !event.isTrusted) return
    if (event.type === 'touchstart') {
      if (!rail.contains(event.target as Node)) stopSeek()
      return
    }
    stopSeek()
    if (event instanceof win.KeyboardEvent && (event.key === 'PageDown' || event.key === 'PageUp')) {
      // A busy first frame may only start native paging. Keep the key
      // eligible through the next paint, then use the normal input window.
      if (pagingFrame !== undefined) win.cancelAnimationFrame(pagingFrame)
      pagingFrame = win.requestAnimationFrame(() => {
        pagingFrame = event.defaultPrevented ? undefined : win.requestAnimationFrame(() => {
          pagingFrame = undefined
          if (!locked && !doc.hidden) armScrollInput()
        })
      })
    } else armScrollInput()
    // A touchscreen scroll takes over from keyboard or mouse presence. Focus
    // on the scrollbar itself still holds the rail through its focus listener.
    if (event.type === 'touchmove') setInside(false)
  }
  function setRailFocus(event: FocusEvent) {
    focused = event.type === 'focus'
    paint(win.scrollY)
  }
  function blur() {
    active = inside = keyboard = false
    releaseScrollPresence()
    stopMotion()
    if (pointer !== null) finish()
    else paint(win.scrollY)
  }
  function focus() {
    active = !doc.hidden
    paint(win.scrollY)
  }
  function hidden() { if (doc.hidden) blur(); else if (doc.hasFocus()) focus() }
  // Only arm the document-wide :has(select:open) rule while a native
  // picker can be active. Otherwise every focus/hover change in a card
  // invalidates all of the document's scrollbar pseudo-elements.
  function pickerCandidate(event?: Event) {
    const target = event?.target ?? doc.activeElement
    root.toggleAttribute('data-eu-picker-target', target instanceof win.Element && !!target.closest('select'))
  }
  pickerCandidate()
  doc.addEventListener('focusin', pickerCandidate, true)
  doc.addEventListener('pointerdown', pickerCandidate, true)
  win.addEventListener('pointermove', checkMove, { capture: true, passive: true })
  win.addEventListener('pointerover', checkMove, { capture: true, passive: true })
  win.addEventListener('pointerout', checkExit, { capture: true, passive: true })
  root.addEventListener('pointerleave', checkRootLeave, { passive: true })
  win.addEventListener('keydown', keydown, true)
  win.addEventListener('focus', focus)
  rail.addEventListener('focus', setRailFocus)
  rail.addEventListener('blur', setRailFocus)
  win.addEventListener('blur', blur)
  doc.addEventListener('visibilitychange', hidden)
  win.addEventListener('resize', queueResize)
  win.addEventListener('wheel', noteScrollInput, { capture: true, passive: true })
  win.addEventListener('touchstart', noteScrollInput, { capture: true, passive: true })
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
    motionObserver.disconnect()
    reduce.removeEventListener('change', motionPreference)
    backdrop?.dispose()
    stopMotion()
    releaseScrollPresence()
    win.cancelAnimationFrame(resizeFrame)
    doc.removeEventListener('focusin', pickerCandidate, true)
    doc.removeEventListener('pointerdown', pickerCandidate, true)
    root.removeAttribute('data-eu-picker-target')
    win.removeEventListener('pointermove', checkMove, true)
    win.removeEventListener('pointerover', checkMove, true)
    win.removeEventListener('pointerout', checkExit, true)
    root.removeEventListener('pointerleave', checkRootLeave)
    win.removeEventListener('keydown', keydown, true)
    win.removeEventListener('focus', focus)
    win.removeEventListener('blur', blur)
    doc.removeEventListener('visibilitychange', hidden)
    win.removeEventListener('resize', queueResize)
    win.removeEventListener('wheel', noteScrollInput, true)
    win.removeEventListener('touchstart', noteScrollInput, true)
    win.removeEventListener('touchmove', noteScrollInput, true)
    win.removeEventListener('scroll', onScroll)
    rail.removeEventListener('focus', setRailFocus)
    rail.removeEventListener('blur', setRailFocus)
    rail.removeEventListener('pointerdown', start)
    rail.removeEventListener('pointermove', toPointer)
    rail.removeEventListener('pointerup', finish)
    rail.removeEventListener('pointercancel', finish)
    rail.removeEventListener('lostpointercapture', finish)
    rail.remove()
    releaseDetachedTransitions(rail)
    root.removeAttribute('data-eu-document-gap')
    root.removeAttribute('data-eu-document-rail')
  }
}
