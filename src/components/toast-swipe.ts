import { useLayoutEffect, useRef, type PointerEvent, type RefObject } from 'react'
import { useStaticMotion } from '../lib/theme-motion.js'

type Sample = { position: number; at: number }
type Contact = {
  row: HTMLDivElement; id: number; x: number; y: number
  width: number; carry: number; samples: Sample[]
  axis?: 'x' | 'y'; armed?: boolean; lift?: Lift; cleanup: () => void
}
type Press = PointerEvent<HTMLDivElement>
type Lift = {
  region: HTMLDivElement; start: number; max: number; scroll: boolean; current: number
}

const holdTime = 260
const sampleWindow = 80
const clamp = (value: number, max: number) => Math.max(0, Math.min(max, value))

// Integrate the last part of the stroke by time, not by event count.
// A tiny last-pixel wobble must not restart a stopped throw. A deliberate
// reversal starts a new stroke, even without crossing the resting position.
function sample({ samples, axis }: Contact, event: Press) {
  const position = axis === 'y' ? event.clientY : event.clientX
  const at = event.timeStamp
  const last = samples[samples.length - 1]
  if (position === last.position || (event.type === 'pointerup' && Math.abs(position - last.position) <= 2)) return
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

// Short lists can be placed anywhere in the free space. Once the list
// fills the screen, pull its native, bottom-anchored scrollport instead.
function grabList(region: HTMLDivElement): Lift {
  const style = getComputedStyle(region)
  const overflow = region.scrollHeight - region.clientHeight
  const scroll = overflow > 1
  const max = scroll ? overflow : Math.max(0, (parseFloat(style.maxBlockSize) || 0) - region.offsetHeight)
  const start = clamp(scroll ? -region.scrollTop : parseFloat(style.getPropertyValue('--eu-toast-lift')) || 0, max)
  region.setAttribute('data-eu-moving', '')
  return { region, scroll, start, current: start, max }
}

function placeList(lift: Lift, distance: number) {
  lift.current = clamp(distance, lift.max)
  if (lift.scroll) lift.region.scrollTop = -lift.current
  else lift.region.style.setProperty('--eu-toast-lift', lift.current + 'px')
}

// Keep the edge fade attached until the card is home. At rest a mask
// would clip the shadow and change how the glass samples its backdrop.
function springBack(row: HTMLDivElement) {
  if (!row.dataset.euSwipe) return
  row.dataset.euReturning = row.dataset.euSwipe
  delete row.dataset.euSwipe
  const motion = row.getAnimations?.().find(a => 'transitionProperty' in a && a.transitionProperty === '--eu-toast-offset')
  const clear = () => row.removeAttribute('data-eu-returning')
  if (motion) void motion.finished.then(clear, clear)
  else clear()
}

// Base UI handles pause, focus and closing. Keep the gesture local so its
// threshold follows the card and the release position includes the first move.
export function useToastSwipe(glass: boolean, region: RefObject<HTMLDivElement | null>, empty: boolean) {
  const reduced = useStaticMotion()
  const contact = useRef<Contact | null>(null)
  const suppressClick = useRef(false)
  const coastFrame = useRef<number | null>(null)

  function stopCoast() {
    if (coastFrame.current !== null) cancelAnimationFrame(coastFrame.current)
    coastFrame.current = null
  }

  function coast(lift: Lift, velocity: number) {
    if (reduced || Math.abs(velocity) <= .08) return
    const from = lift.current
    const ratio = lift.region.ownerDocument.defaultView?.devicePixelRatio || 1
    const travel = Math.sign(velocity) * Math.min(120, Math.abs(velocity) * 92)
    const goal = Math.round((from + (lift.scroll ? travel : -travel)) * ratio) / ratio
    const to = clamp(goal, lift.max)
    if (from === to) return
    // Time from release, even if the first paint of the glass is late.
    // The first derivative matches the throw. The last frame comes to
    // rest on a physical pixel. Any new contact can take over in place.
    const start = performance.now()
    const duration = Math.max(90, Math.min(280, 3 * Math.abs((to - from) / velocity)))
    function advance() {
      const t = Math.min(1, (performance.now() - start) / duration)
      placeList(lift, to + (from - to) * (1 - t) ** 3)
      coastFrame.current = t < 1 ? requestAnimationFrame(advance) : null
    }
    coastFrame.current = requestAnimationFrame(advance)
  }

  function drag(row: HTMLDivElement, offset: number, width: number) {
    row.dataset.euSwipe = offset < 0 ? 'left' : 'right'
    row.toggleAttribute('data-eu-dragging', true)
    row.style.setProperty('--eu-toast-offset', offset + 'px')
    // Couple the material to the current drag, including a caught return.
    // Use the original width so the strain never feeds back into the throw.
    if (glass) row.style.setProperty('--eu-toast-strain', String(Math.min(1, 2.5 * Math.abs(offset) / Math.max(width, 1))))
  }

  function release(dismiss = false) {
    const start = contact.current
    if (!start) return
    contact.current = null
    const { row, id } = start
    start.cleanup()
    start.lift?.region.removeAttribute('data-eu-moving')
    row.removeAttribute('data-eu-grab')
    row.removeAttribute('data-eu-pressed')
    row.removeAttribute('data-eu-dragging')
    row.style.removeProperty('--eu-toast-offset')
    if (glass) row.style.removeProperty('--eu-toast-strain')
    if (!dismiss) springBack(row)
    if (row.hasPointerCapture?.(id)) row.releasePointerCapture(id)
  }
  function cancel() {
    stopCoast()
    if (!contact.current) return
    suppressClick.current = true
    release()
  }
  useLayoutEffect(() => {
    if (empty || reduced) stopCoast()
    if (empty) region.current?.style.removeProperty('--eu-toast-lift')
    const row = contact.current?.row
    if (row && (!row.isConnected || row.hasAttribute('inert'))) cancel()
  })
  useLayoutEffect(() => cancel, [])

  function begin(event: Press) {
    if (event.button !== 0 || event.isPrimary === false || contact.current?.row.isConnected) return
    suppressClick.current = false
    if (event.target instanceof Element && event.target.closest('button,a,input,textarea,[role=button]')) return
    const row = event.currentTarget
    const width = row.offsetWidth
    // Freeze a return at its painted position, not at the destination.
    const carry = row.dataset.euReturning ? parseFloat(getComputedStyle(row).translate) || 0 : 0
    row.removeAttribute('data-eu-returning')
    if (carry) {
      suppressClick.current = true
      drag(row, carry, width)
    }
    row.setAttribute('data-eu-pressed', '')
    const start: Contact = {
      row, id: event.pointerId, x: event.clientX, y: event.clientY, width, carry,
      samples: [{ position: event.clientX, at: event.timeStamp }],
      cleanup() {
        clearTimeout(timer)
        row.removeEventListener('touchmove', keepDrag)
        row.ownerDocument.defaultView?.removeEventListener('blur', cancel)
      },
    }
    contact.current = start
    const timer = setTimeout(() => {
      if (start.axis || start.carry) return
      start.armed = true
      row.setAttribute('data-eu-grab', '')
    }, holdTime)
    // A quick vertical pan still belongs to native scrolling. Claim one
    // finger only after the stationary hold, leaving pinch zoom alone.
    function keepDrag(event: TouchEvent) {
      if (event.touches.length !== 1) return cancel()
      if (start.armed && event.cancelable) event.preventDefault()
    }
    if (event.pointerType === 'touch') row.addEventListener('touchmove', keepDrag, { passive: false })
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
        if (!start.armed || !region.current) return cancel()
        start.axis = 'y'
        start.samples[0].position = start.y
        start.lift = grabList(region.current)
      } else start.axis = 'x'
      suppressClick.current = true
    }
    sample(start, event)
    if (start.lift) {
      const { start: from, scroll } = start.lift
      placeList(start.lift, from + (scroll ? dy : -dy))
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
    sample(start, event)
    const velocity = releaseSpeed(start, event.timeStamp)
    if (start.lift) {
      const lift = start.lift
      release()
      coast(lift, velocity)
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
      start.row.style.setProperty('--eu-toast-duration', duration + 'ms')
      start.row.style.setProperty('--eu-toast-launch', String(launch))
      // Layout height excludes the hover/press scale and includes wrapped actions.
      start.row.style.setProperty('--eu-toast-exit-height', start.row.offsetHeight + 'px')
      start.row.dataset.euSwipe = offset < 0 ? 'left' : 'right'
      suppressClick.current = true
    }
    release(dismiss)
    return dismiss
  }

  return { begin, move, finish, suppressClick, cancel, stopCoast }
}
