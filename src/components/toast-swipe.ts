import { useLayoutEffect, useRef, type PointerEvent } from 'react'

type Contact = {
  row: HTMLDivElement; id: number; x: number; y: number
  threshold: number; carry: number; moved: boolean; onBlur: () => void
}
type Press = PointerEvent<HTMLDivElement>

function drag(row: HTMLDivElement, offset: number) {
  row.dataset.euSwipe = offset < 0 ? 'left' : 'right'
  row.toggleAttribute('data-eu-dragging', true)
  row.style.setProperty('--eu-toast-offset', offset + 'px')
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
export function useToastSwipe() {
  const contact = useRef<Contact | null>(null)
  const suppressClick = useRef(false)

  function release(dismiss = false) {
    const start = contact.current
    if (!start) return
    contact.current = null
    const { row, id } = start
    row.ownerDocument.defaultView?.removeEventListener('blur', start.onBlur)
    row.removeAttribute('data-eu-pressed')
    row.removeAttribute('data-eu-dragging')
    row.style.removeProperty('--eu-toast-offset')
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
    const threshold = Math.min(96, Math.max(48, row.offsetWidth * .24))
    // Freeze a return at its painted position, not at the destination.
    const carry = row.dataset.euReturning ? parseFloat(getComputedStyle(row).translate) || 0 : 0
    row.removeAttribute('data-eu-returning')
    if (carry) {
      suppressClick.current = true
      drag(row, carry)
    }
    row.setAttribute('data-eu-pressed', '')
    contact.current = { row, id: event.pointerId, x: event.clientX, y: event.clientY, threshold, carry, moved: false, onBlur: cancel }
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
    drag(start.row, start.carry + dx)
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
    const dismiss = Math.abs(dx) >= 6 && Math.abs(dx) > Math.abs(event.clientY - start.y) &&
      Math.abs(offset) >= start.threshold
    if (dismiss) {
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
