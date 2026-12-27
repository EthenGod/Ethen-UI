// The viewport is column-reverse. Positive travel moves the cards down
// towards the oldest message. Only the distance beyond a stop is elastic.
export function toastScroll(region: HTMLDivElement, reduced: boolean, refresh: () => void, light?: () => void) {
  let frame = 0, wheelEnd = 0, pull = 0, held = false
  let drag: { max: number; position: number; frame: number; dirty: boolean } | undefined
  const range = () => Math.max(0, region.scrollHeight - region.clientHeight)
  const position = () => Math.max(0, -region.scrollTop)
  // Keep a short stack within reach even when pulled towards the home bar.
  const limit = (direction: number) => direction > 0 ? 36 : 64
  function soften(distance: number) {
    return distance * .55 / (1 + Math.abs(distance) * .55 / limit(distance))
  }
  function unbend() {
    return pull / (.55 * Math.max(.03, 1 - Math.abs(pull) / limit(pull)))
  }
  function paint(y: number) {
    if (pull === y) return
    pull = y
    if (y) region.style.setProperty('--eu-toast-pull', y + 'px')
    else region.style.removeProperty('--eu-toast-pull')
    // Keep the physical gesture and light immediate. The veil needs the
    // final geometry only once before paint, including a burst of moves.
    if (drag) drag.dirty = true
    else refresh()
    light?.()
  }
  function finishFrame() {
    const dirty = drag?.dirty
    drag = undefined
    if (dirty) refresh()
  }
  function place(value: number, max: number) {
    const next = Math.max(0, Math.min(value, max))
    if (max && (drag?.position ?? -region.scrollTop) !== next) {
      region.scrollTop = -next
      if (drag) drag.position = next
    }
    if (!reduced) paint(soften(value - next))
    return pull
  }
  function stop() {
    cancelAnimationFrame(frame)
    window.clearTimeout(wheelEnd)
    frame = wheelEnd = 0
  }
  // Closed form of a critically damped spring. Match the visible release
  // speed, including the declining slope of the rubber band. No fixed dt.
  function spring(speed = 0) {
    stop()
    if (!pull) return
    const y = pull, k = .019, start = performance.now()
    const slope = .55 * (1 - Math.abs(y) / limit(y)) ** 2
    const velocity = Math.sign(y) * Math.max(-k * Math.abs(y), Math.min(.65, Math.sign(y) * speed * slope))
    function tick() {
      const t = performance.now() - start
      const next = (y + (velocity + k * y) * t) * Math.exp(-k * t)
      if (Math.abs(next) < .08 && t > 55) {
        paint(0)
        frame = 0
      } else {
        paint(next)
        frame = requestAnimationFrame(tick)
      }
    }
    frame = requestAnimationFrame(tick)
  }
  function release(speed = 0) {
    held = false
    if (drag) {
      cancelAnimationFrame(drag.frame)
      finishFrame()
    }
    if (pull) return spring(speed)
    if (reduced || Math.abs(speed) < .08 || !range()) return
    // Let the last movement continue. Crossing an end transfers the
    // remaining velocity to the same spring used by a direct pull.
    const from = position(), start = performance.now()
    const v = Math.max(-3.5, Math.min(speed, 3.5))
    const duration = Math.min(510, 225 + Math.abs(v) * 140)
    function tick() {
      const remaining = Math.max(0, 1 - (performance.now() - start) / duration)
      const next = from + v * duration / 3 * (1 - remaining ** 3)
      const max = range()
      if (!max) return stop()
      place(next, max)
      if (pull) spring(v * remaining ** 2)
      else frame = remaining ? requestAnimationFrame(tick) : 0
    }
    frame = requestAnimationFrame(tick)
  }
  function begin() {
    stop()
    held = true
    const start = position() + unbend()
    return (dy: number) => {
      // Pull and strain affect paint, not the scroll range. Re-read the
      // range next frame in case the viewport or a row changed size.
      drag ??= { max: range(), position: position(), frame: requestAnimationFrame(finishFrame), dirty: false }
      return place(start + dy, drag.max)
    }
  }
  function interrupt() {
    if (!held) spring()
  }
  // Let native wheel/trackpad scrolling handle the whole interior. Only
  // take the residual delta at an edge; do not generate extra wheel inertia.
  function wheel(event: WheelEvent) {
    if (held || event.ctrlKey || event.shiftKey || !event.deltaY || Math.abs(event.deltaX) > Math.abs(event.deltaY)) return
    stop()
    const unit = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? region.parentElement!.clientHeight : 1
    const max = range()
    const value = position() + unbend() - event.deltaY * unit
    if (!pull && value >= 0 && value <= max) return
    if (!event.cancelable) return spring()
    event.preventDefault()
    place(value, max)
    if (pull) wheelEnd = window.setTimeout(spring, 65)
  }
  region.addEventListener('wheel', wheel, { passive: false })
  return {
    begin, release, interrupt,
    destroy() {
      region.removeEventListener('wheel', wheel)
      stop()
      // The last move may already have returned the stack to zero while
      // its shadow update is queued. Flush that frame even on interruption.
      if (drag) cancelAnimationFrame(drag.frame)
      paint(0)
      if (drag) finishFrame()
    },
  }
}
