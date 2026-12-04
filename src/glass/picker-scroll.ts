import { secondaryScrollDistance } from '../lib/scroll-distance.js'

/** The enhanced picker lives in the browser's top layer. Its own scrollTop is
 * inaccessible; the first option moves by the actual consumed scroll distance. */
export function observePickerScroll(anchor: HTMLDivElement) {
  const select = anchor.querySelector('select')!
  const win = select.ownerDocument.defaultView!
  let idle = 0, frame = 0, until = 0
  let origin: number | undefined
  function stop() {
    win.clearTimeout(idle)
    win.cancelAnimationFrame(frame)
    origin = undefined
    frame = 0
    anchor.removeAttribute('data-scroll-active')
  }
  function restSoon() {
    win.clearTimeout(idle)
    idle = win.setTimeout(() => {
      stop()
      if (select.matches(':open') && select.options.length) origin = offset()
    }, 500)
  }
  function offset() {
    return select.options[0].getBoundingClientRect().top - select.getBoundingClientRect().top
  }
  function measure() {
    frame = 0
    if (origin === undefined || !select.matches(':open') || !select.options.length) return
    if (Math.abs(offset() - origin) >= secondaryScrollDistance) {
      anchor.setAttribute('data-scroll-active', '')
    } else if (performance.now() < until) frame = win.requestAnimationFrame(measure)
  }
  function activity(event: Event) {
    if (!select.matches(':open') || !select.options.length) return
    if (!(event.target instanceof HTMLOptionElement) && event.target !== select) return
    if (event.type === 'pointermove' && event instanceof PointerEvent &&
        event.pointerType !== 'touch' && !event.movementX && !event.movementY) return
    const touch = event instanceof PointerEvent && event.pointerType === 'touch'
    if (event.type === 'wheel' || touch) {
      if (!anchor.hasAttribute('data-scroll-active')) {
        origin ??= offset()
        until = performance.now() + 150
        if (!frame) frame = win.requestAnimationFrame(measure)
      }
    } else {
      anchor.setAttribute('data-scroll-active', '')
    }
    restSoon()
  }
  const events = ['focusin', 'pointerdown', 'pointermove', 'wheel', 'keydown']
  for (const event of events) anchor.addEventListener(event, activity, { passive: true })
  return () => {
    stop()
    for (const event of events) anchor.removeEventListener(event, activity)
  }
}
