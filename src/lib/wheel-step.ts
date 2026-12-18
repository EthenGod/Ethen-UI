import { useLayoutEffect, useRef } from 'react'

// Only claim an actionable vertical wheel gesture. Preserve independent mouse
// notches, but don't apply a change for each frame of trackpad inertia.
export function useWheelStep<T extends HTMLElement>(resolve: (direction: number, event: WheelEvent) => (() => void) | null) {
  const ref = useRef<T>(null)
  const gesture = useRef({ distance: 0, last: -Infinity, turned: false, direction: 0, step: 0 })
  useLayoutEffect(() => {
    const node = ref.current
    if (!node) {
      gesture.current.direction = 0
      return
    }
    function wheel(event: WheelEvent) {
      if (!event.cancelable || event.defaultPrevented || event.ctrlKey || event.metaKey ||
        event.altKey || event.shiftKey || Math.abs(event.deltaX) >= Math.abs(event.deltaY)) return
      const sign = Math.sign(event.deltaY)
      const change = resolve(sign, event)
      if (!change) return
      const now = event.timeStamp
      const state = gesture.current
      const pixels = Math.abs(event.deltaY)
      // A pixel wheel repeats the same full notch from the first event.
      // Two equal samples within a variable trackpad stream are still inertia.
      const fresh = sign !== state.direction || now - state.last > 150
      const discrete = event.deltaMode !== WheelEvent.DOM_DELTA_PIXEL
      if (fresh || discrete) {
        state.step = !discrete && pixels >= 40 && Number.isInteger(pixels) ? pixels : 0
      } else if (pixels !== state.step) {
        state.step = 0
      }
      if (fresh || discrete || state.step) {
        state.distance = 0
        state.turned = false
      }
      state.direction = sign
      state.last = now
      event.preventDefault()
      if (state.turned) return
      state.distance += discrete ? 40 : pixels
      if (state.distance < 40) return
      state.turned = true
      change()
    }
    node.addEventListener('wheel', wheel, { passive: false })
    return () => node.removeEventListener('wheel', wheel)
  }, [resolve])
  return ref
}
