import { observePosition } from './observe-position.js'

/** Pointer capture can retarget events, so use viewport coordinates and the
 * document boundary, independent of which control last received the move. */
export function pointerBeyondViewport(event: PointerEvent, win: Window) {
  return event.pointerType !== 'touch' && (event.clientX < 0 || event.clientY < 0 ||
    event.clientX >= win.innerWidth || event.clientY >= win.innerHeight)
}

export function pointerLeftViewport(event: PointerEvent, win: Window) {
  return event.pointerType !== 'touch' && event.relatedTarget === null &&
    (event.target === win.document.documentElement || pointerBeyondViewport(event, win))
}

export function pointerPressInterrupted(event: PointerEvent, win: Window) {
  return event.pointerType !== 'touch' &&
    ((event.buttons & 1) === 0 || pointerBeyondViewport(event, win))
}

type ClientPoint = Pick<PointerEvent, 'clientX' | 'clientY'>

// Share one anchor across the trigger's physical press and a glass spring.
// The document and the glass root can both receive the same pointerdown.
const anchors = new WeakMap<ClientPoint, ReturnType<typeof createAnchor>>()

export function pressRegion(button: HTMLElement, start: ClientPoint,
  onLeave = () => button.removeAttribute('data-held')) {
  let anchor = anchors.get(start)
  if (anchor?.button !== button) {
    anchor = createAnchor(button, start)
    anchors.set(start, anchor)
  }
  anchor.leave.add(onLeave)
  return anchor.region
}

function createAnchor(button: HTMLElement, start: ClientPoint) {
  let { clientX: x, clientY: y } = start
  const leave = new Set<() => void>()
  const win = button.ownerDocument.defaultView
  let rect: DOMRectReadOnly | undefined = button.getBoundingClientRect()
  function contains(point?: ClientPoint) {
    if (point) { x = point.clientX; y = point.clientY }
    rect ??= button.getBoundingClientRect()
    return x >= rect.left && x < rect.right && y >= rect.top && y < rect.bottom
  }
  if (win?.IntersectionObserver && 'pointerId' in start && contains()) {
    const id = start.pointerId
    const abort = new win.AbortController()
    const options = { capture: true, passive: true, signal: abort.signal }
    let watch = observePosition(button, rect, moved)
    function moved(next: DOMRectReadOnly, current: IntersectionObserver) {
      if (watch !== current) return
      current.disconnect()
      rect = next
      watch = button.isConnected ? observePosition(button, next, moved) : undefined
      if (!button.isConnected || !contains()) {
        for (const release of leave) release()
      }
      if (!watch) close()
    }
    function close() {
      watch?.disconnect()
      watch = undefined
      leave.clear()
      abort.abort()
    }
    const end = (event: PointerEvent) => { if (event.pointerId === id) close() }
    win.addEventListener('pointerup', end, options)
    win.addEventListener('pointercancel', end, options)
    win.addEventListener('pointerdown', end, options)
    win.addEventListener('blur', close, { signal: abort.signal })
    win.addEventListener('pointermove', event => {
      if (event.pointerId === id && pointerPressInterrupted(event, win)) close()
    }, options)
    win.addEventListener('pointerout', event => {
      if (event.pointerId === id && pointerLeftViewport(event, win)) close()
    }, options)
  }
  return { button, leave, region: { contains, invalidate() { rect = undefined } } }
}
