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

// The menu underlay can own the event even when the opener is under the
// mouse. Remember coordinates, never the event or its original target.
export function pressRegion(button: HTMLElement, start: ClientPoint) {
  let { clientX: x, clientY: y } = start
  let rect: DOMRect | undefined = button.getBoundingClientRect()
  return {
    invalidate() { rect = undefined },
    contains(point?: ClientPoint) {
      if (point) { x = point.clientX; y = point.clientY }
      rect ??= button.getBoundingClientRect()
      return x >= rect.left && x < rect.right && y >= rect.top && y < rect.bottom
    },
  }
}
