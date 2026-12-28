import { useLayoutEffect, useMemo, useRef, type PointerEvent, type RefObject } from 'react'
import { useStaticMotion } from '../lib/theme-motion.js'
import { toastScroll } from './toast-scroll.js'

type Sample = { position: number; at: number }
type Contact = {
  row: HTMLDivElement; id: number; x: number; y: number
  width: number; carry: number; samples: Sample[]
  axis?: 'x' | 'y'; pan?: (dy: number) => number; cleanup: () => void
}
type Press = PointerEvent<HTMLDivElement>
const sampleWindow = 80
// Integrate the last part of the stroke by time, not by event count.
// A tiny last-pixel wobble must not restart a stopped throw. A deliberate
// reversal starts a new stroke, even without crossing the resting position.
function sample({ samples, axis }: Contact, event: Press) {
  const position = axis === 'y' ? event.clientY : event.clientX
  const at = event.timeStamp
  const last = samples[samples.length - 1]
  if (position === last.position || (event.type === 'pointerup' && Math.abs(position - last.position) <= 2)) return
  // Timestamps can be rounded, especially on the last move and pointerup.
  // Integrate one endpoint per timestamp. A zero-duration step would
  // otherwise discard the whole preceding stroke, including a reversal.
  if (at <= last.at) {
    if (at === last.at && samples.length > 1) last.position = position
    return
  }
  while (samples.length > 1 && samples[1].at < at - sampleWindow) samples.shift()
  samples.push({ position, at })
}

function releaseSpeed({ samples }: Contact, now: number) {
  const last = samples[samples.length - 1]
  const pause = Math.max(0, now - last.at)
  if (pause >= sampleWindow) return 0
  let delta = 0, weight = 0, end = last
  for (let i = samples.length - 2; i >= 0; i--) {
    const prev = samples[i]
    const step = end.position - prev.position
    const travel = last.position - end.position
    if (Math.abs(travel) > 3 && step * travel < 0 && Math.abs(step) > 2) break
    const duration = end.at - prev.at
    const span = Math.min(duration, end.at - (now - sampleWindow))
    if (span <= 0) break
    // Integrate a linear recency weight over the part inside the window.
    const influence = 1 - .75 * (now - end.at + span / 2) / sampleWindow
    delta += step * span / duration * influence
    weight += span * influence
    end = prev
    if (span < duration) break
  }
  if (last.at - end.at < 12 || Math.abs(last.position - end.position) <= 3 || !weight) return 0
  return delta / weight * (1 - pause / sampleWindow) ** 2
}

const returns = /* @__PURE__ */ new WeakMap<HTMLDivElement, Animation>()

// Keep the edge fade attached until the card and its shadow are home.
function springBack(row: HTMLDivElement) {
  if (!row.dataset.euSwipe) return
  row.dataset.euReturning = row.dataset.euSwipe
  delete row.dataset.euSwipe
  const motion = row.getAnimations?.().find(a => 'transitionProperty' in a && a.transitionProperty === '--eu-toast-offset')
  // A cancelled transition can settle after another return has started.
  if (!motion) {
    returns.delete(row)
    row.removeAttribute('data-eu-returning')
    return
  }
  returns.set(row, motion)
  const clear = () => {
    if (returns.get(row) !== motion) return
    returns.delete(row)
    row.removeAttribute('data-eu-returning')
  }
  void motion.finished.then(clear, clear)
}

// Base UI handles pause, focus and closing. Keep the gesture local so its
// threshold follows the card and the release position includes the first move.
export function useToastSwipe(glass: boolean, region: RefObject<HTMLDivElement | null>, empty: boolean, expanded: boolean, container: Element | null | undefined) {
  const reduced = useStaticMotion()
  const contact = useRef<Contact | null>(null)
  const suppressClick = useRef(false)
  const scroll = useRef<ReturnType<typeof toastScroll> | null>(null)
  const refreshEdge = useRef<(() => void) | null>(null)

  useLayoutEffect(() => {
    const node = region.current
    if (!node || empty) return
    // A rubber-band movement changes the optical plane without firing scroll.
    const light = glass ? () => node.dispatchEvent(new Event('eu-toast-pull')) : undefined
    // The live collection includes rows added while the stack is coasting.
    const shadows = glass ? node.getElementsByClassName('eu-toast-shadow') : null
    const controller = toastScroll(node, reduced, () => {
      refreshEdge.current?.()
      if (!shadows) return
      const pull = node.style.getPropertyValue('--eu-toast-pull')
      for (const shadow of shadows) (shadow as HTMLElement).style.setProperty('--eu-toast-pull', pull)
    }, light)
    scroll.current = controller
    return () => {
      scroll.current = null
      controller.destroy()
      cancel()
    }
  }, [region, empty, reduced, expanded, glass, container])

  function interrupt() {
    scroll.current?.interrupt()
  }

  function drag(row: HTMLDivElement, offset: number, width: number) {
    // Use unscaled CSS pixels. The same scalar drives travel, strain and
    // the feather on both sides of pointerup, including a caught return.
    const direction = offset < 0 ? 'left' : 'right'
    if (!row.dataset.euSwipe) {
      row.style.setProperty('--eu-toast-width', String(Math.max(width, 1)))
      row.setAttribute('data-eu-dragging', '')
    }
    if (row.dataset.euSwipe !== direction) row.dataset.euSwipe = direction
    row.style.setProperty('--eu-toast-offset', String(offset))
  }

  function release(dismiss = false, velocity = 0) {
    const start = contact.current
    if (!start) return
    contact.current = null
    const { row, id } = start
    start.cleanup()
    region.current?.removeAttribute('data-eu-moving')
    scroll.current?.release(velocity)
    row.removeAttribute('data-eu-pressed')
    row.removeAttribute('data-eu-dragging')
    row.style.removeProperty('--eu-toast-offset')
    if (glass) row.style.removeProperty('--eu-toast-strain')
    if (!dismiss) springBack(row)
    if (row.hasPointerCapture?.(id)) row.releasePointerCapture(id)
  }
  function cancel() {
    if (!contact.current) return interrupt()
    suppressClick.current = true
    release()
  }
  useLayoutEffect(() => {
    const row = contact.current?.row
    if (row && (!row.isConnected || row.hasAttribute('inert'))) cancel()
  })

  function reset(row: HTMLDivElement) {
    if (contact.current?.row === row) cancel()
    // A card can arrive during a stationary hold, with no more move events.
    const pull = glass && region.current?.style.getPropertyValue('--eu-toast-pull')
    if (pull) row.querySelector<HTMLElement>('.eu-toast-shadow')?.style.setProperty('--eu-toast-pull', pull)
    if (!row.dataset.euSwipe && !row.dataset.euReturning) return
    returns.delete(row)
    row.removeAttribute('data-eu-swipe')
    row.removeAttribute('data-eu-returning')
    for (const property of ['width', 'duration', 'launch', 'exit-height']) {
      row.style.removeProperty('--eu-toast-' + property)
    }
  }

  function begin(event: Press) {
    if (event.isPrimary === false) return cancel()
    if (event.button !== 0 || contact.current?.row.isConnected) return
    suppressClick.current = false
    if (event.target instanceof Element && event.target.closest('button,a,input,textarea,[role=button]')) return interrupt()
    const row = event.currentTarget
    const width = row.offsetWidth
    // Freeze a return at its painted position, not at the destination.
    const carry = row.dataset.euReturning ? parseFloat(getComputedStyle(row).translate) || 0 : 0
    const pan = scroll.current?.begin()
    returns.delete(row)
    row.removeAttribute('data-eu-returning')
    if (carry) {
      suppressClick.current = true
      drag(row, carry, width)
    }
    row.setAttribute('data-eu-pressed', '')
    const start: Contact = {
      row, id: event.pointerId, x: event.clientX, y: event.clientY, width, carry, pan,
      samples: [{ position: event.clientX, at: event.timeStamp }],
      cleanup() {
        row.ownerDocument.defaultView?.removeEventListener('blur', cancel)
      },
    }
    contact.current = start
    row.ownerDocument.defaultView?.addEventListener('blur', cancel)
    row.setPointerCapture?.(event.pointerId)
  }

  function move(event: Press) {
    const start = contact.current
    if (!start || start.row !== event.currentTarget || start.id !== event.pointerId) return
    const dx = event.clientX - start.x
    const dy = event.clientY - start.y
    if (!start.axis) {
      if (Math.hypot(dx, dy) < 6) return
      if (Math.abs(dy) > Math.abs(dx)) {
        if (!start.pan || !region.current) return cancel()
        start.axis = 'y'
        start.samples[0].position = start.y
        region.current.setAttribute('data-eu-moving', '')
        if (start.carry) {
          start.row.removeAttribute('data-eu-dragging')
          start.row.style.removeProperty('--eu-toast-offset')
          start.row.style.removeProperty('--eu-toast-strain')
          springBack(start.row)
        }
      } else start.axis = 'x'
      suppressClick.current = true
    }
    sample(start, event)
    if (start.axis === 'y') {
      const pull = start.pan?.(dy) ?? 0
      if (glass) start.row.style.setProperty('--eu-toast-strain', String(Math.min(1, Math.abs(pull) / 40)))
    } else drag(start.row, start.carry + dx, start.width)
  }

  function finish(event: Press) {
    const start = contact.current
    if (!start || start.row !== event.currentTarget || start.id !== event.pointerId) return false
    if (event.type !== 'pointerup') {
      cancel()
      return false
    }
    const dx = event.clientX - start.x
    const offset = start.carry + dx
    // Fast taps can reach pointerup with no intervening pointermove event.
    if (!start.axis && Math.hypot(dx, event.clientY - start.y) >= 6) suppressClick.current = true
    sample(start, event)
    const velocity = releaseSpeed(start, event.timeStamp)
    if (start.axis === 'y') {
      release(false, velocity)
      return false
    }
    const speed = Math.sign(offset) * velocity
    const distance = Math.abs(offset)
    const threshold = Math.min(96, Math.max(48, start.width * .24))
    // Continuous braking distance: a slow release adds very little;
    // medium and fast throws project progressively farther, in either direction.
    const projected = distance + speed * Math.min(135, 190 * Math.abs(speed))
    const dismiss = Math.abs(dx) >= 6 && Math.abs(dx) > Math.abs(event.clientY - start.y) &&
      distance >= Math.max(24, threshold * .4) && projected >= threshold
    if (dismiss) {
      const remaining = Math.max(1, 1.08 * start.width - distance)
      const duration = Math.round(Math.max(200, Math.min(345, 220 + remaining * .46 - Math.max(0, speed) * 75)))
      // Match the first slope of the exit curve to the pointer's release speed.
      const launch = Math.min(.82, Math.max(.05, .28 * duration * speed / remaining))
      // Read the unscaled height before writing any of the exit properties.
      const height = start.row.offsetHeight
      if (!start.row.dataset.euSwipe) start.row.style.setProperty('--eu-toast-width', String(Math.max(1, start.width)))
      start.row.style.setProperty('--eu-toast-duration', duration + 'ms')
      start.row.style.setProperty('--eu-toast-launch', String(launch))
      start.row.style.setProperty('--eu-toast-exit-height', height + 'px')
      start.row.dataset.euSwipe = offset < 0 ? 'left' : 'right'
      suppressClick.current = true
    }
    release(dismiss)
    return dismiss
  }

  // Each handler reads the current contact and scroll controller from refs.
  return useMemo(() => ({ begin, move, finish, suppressClick, cancel, interrupt, refreshEdge, reset }), [glass, region])
}
