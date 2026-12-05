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
