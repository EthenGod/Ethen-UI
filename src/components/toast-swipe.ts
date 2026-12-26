import { useRef, type PointerEvent } from 'react'

type Contact = { row: HTMLDivElement; id: number; x: number; y: number; threshold: number; moved: boolean; vertical: boolean }
type Press = PointerEvent<HTMLDivElement>

// Base UI handles pause, focus and closing. Keep the gesture local so its
// threshold follows the card and the release position includes the first move.
export function useToastSwipe() {
  const contact = useRef<Contact | null>(null)
  const suppressClick = useRef(false)

  function begin(event: Press) {
    if (event.button !== 0 || event.isPrimary === false || contact.current?.row.isConnected) return
    suppressClick.current = false
    if (event.target instanceof Element && event.target.closest('button,a,input,textarea,[role=button]')) return
    const row = event.currentTarget
    const threshold = Math.min(96, Math.max(48, row.offsetWidth * .24))
    contact.current = { row, id: event.pointerId, x: event.clientX, y: event.clientY, threshold, moved: false, vertical: false }
    row.setPointerCapture?.(event.pointerId)
  }

  function move(event: Press) {
    const start = contact.current
    if (!start || start.row !== event.currentTarget || start.id !== event.pointerId) return
    const dx = event.clientX - start.x
    const dy = event.clientY - start.y
    if (!start.moved) {
      if (Math.hypot(dx, dy) < 6) return
      start.moved = true
      start.vertical = Math.abs(dy) > Math.abs(dx)
      suppressClick.current = true
    }
    if (start.vertical) return
    const row = event.currentTarget
    row.dataset.euSwipe = dx < 0 ? 'left' : 'right'
    row.toggleAttribute('data-eu-dragging', true)
    row.style.setProperty('--eu-toast-offset', Math.round(dx) + 'px')
  }

  function finish(event: Press) {
    const start = contact.current
    if (!start || start.row !== event.currentTarget || start.id !== event.pointerId) return false
    const dx = event.clientX - start.x
    const dismiss = event.type === 'pointerup' && !start.vertical &&
      Math.abs(dx) >= start.threshold && Math.abs(dx) > Math.abs(event.clientY - start.y)
    contact.current = null
    const row = event.currentTarget
    row.removeAttribute('data-eu-dragging')
    row.style.removeProperty('--eu-toast-offset')
    if (dismiss) {
      row.dataset.euSwipe = dx < 0 ? 'left' : 'right'
      suppressClick.current = true
    } else delete row.dataset.euSwipe
    return dismiss
  }

  return { begin, move, finish, suppressClick }
}
