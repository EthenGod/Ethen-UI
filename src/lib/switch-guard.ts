import type { PointerEvent } from 'react'

// A disabled input may still receive pointer events, but no native click.
// Don't arm React Aria's delayed click fallback if the switch becomes
// available again between pointerup and that fallback.
export function guardDisabledSwitch(event: PointerEvent) {
  if ((event.target as Element).matches('input:disabled')) event.stopPropagation()
}
