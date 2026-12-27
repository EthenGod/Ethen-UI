import { useLayoutEffect, useRef, type PointerEvent } from 'react'

type Contact = {
  row: HTMLDivElement; id: number; x: number; y: number
  width: number; carry: number; moved: boolean; onBlur: () => void
  samples: { x: number; at: number }[]
}
type Press = PointerEvent<HTMLDivElement>

// Keep the final part of the stroke. A pause spends the momentum, and
// reversing direction starts a new throw even before crossing the origin.
const sampleWindow = 80
function sample({ samples }: Contact, { clientX: x, timeStamp: at }: Press) {
  const last = samples[samples.length - 1]
  if (x === last.x) return
  while (samples.length > 1 && samples[0].at < at - sampleWindow) samples.shift()
  samples.push({ x, at })
}

function releaseSpeed({ samples }: Contact, now: number) {
  const last = samples[samples.length - 1]
  const pause = now - last.at
  if (pause >= sampleWindow) return 0
  let origin = last
  for (let i = samples.length - 2; i >= 0; i--) {
    const prev = samples[i]
    if (origin !== last && now - prev.at > sampleWindow) break
    const travel = last.x - origin.x
    if (Math.abs(travel) > 3 && travel * (origin.x - prev.x) < 0) break
    origin = prev
  }
  const elapsed = now - origin.at
  // Ignore duplicate timestamps and jitter immediately before lifting.
  if ((elapsed < 12 && origin === samples[0]) || Math.abs(last.x - origin.x) <= 3) return 0
  return (last.x - origin.x) / Math.max(12, elapsed) * (1 - pause / sampleWindow)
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
export function useToastSwipe(glass: boolean) {
  const contact = useRef<Contact | null>(null)
  const suppressClick = useRef(false)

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
    row.ownerDocument.defaultView?.removeEventListener('blur', start.onBlur)
    row.removeAttribute('data-eu-pressed')
    row.removeAttribute('data-eu-dragging')
    row.style.removeProperty('--eu-toast-offset')
    if (glass) row.style.removeProperty('--eu-toast-strain')
    if (!dismiss) springBack(row)
    if (row.hasPointerCapture?.(id)) row.releasePointerCapture(id)
  }
  function cancel() {
    if (!contact.current) return
    suppressClick.current = true
    release()
  }
  useLayoutEffect(() => {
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
    contact.current = {
      row, id: event.pointerId, x: event.clientX, y: event.clientY, width, carry, moved: false, onBlur: cancel,
      samples: [{ x: event.clientX, at: event.timeStamp }],
    }
    row.ownerDocument.defaultView?.addEventListener('blur', cancel)
    row.setPointerCapture?.(event.pointerId)
  }

  function move(event: Press) {
    const start = contact.current
    if (!start || start.row !== event.currentTarget || start.id !== event.pointerId) return
    const dx = event.clientX - start.x
    const dy = event.clientY - start.y
    if (!start.moved) {
      if (Math.hypot(dx, dy) < 6) return
      if (Math.abs(dy) > Math.abs(dx)) return cancel()
      start.moved = true
      suppressClick.current = true
    }
    sample(start, event)
    drag(start.row, start.carry + dx, start.width)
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
    const speed = Math.sign(offset) * releaseSpeed(start, event.timeStamp)
    const distance = Math.abs(offset)
    const threshold = Math.min(96, Math.max(48, start.width * .24))
    // Project 120 ms ahead in the current direction. A deliberate minimum
    // travel protects taps. An inward flick subtracts from the release distance.
    const projected = distance + (Math.abs(speed) < .28 ? 0 : speed * 120)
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

  return { begin, move, finish, suppressClick }
}
