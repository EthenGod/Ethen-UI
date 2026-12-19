import { useLayoutEffect, useRef } from 'react'

// Page navigation filters trackpad inertia. Editable numbers instead consume
// successive steps of the same gesture, including variable pixel deltas.
export function useWheelStep<T extends HTMLElement>(
  resolve: (direction: number, event: WheelEvent) => (() => void) | null,
  mode: 'page' | 'continuous' = 'page',
) {
  const ref = useRef<T>(null)
  // The resolver closes over current bounds. Keep it fresh without replacing
  // the non-passive listener or losing the ongoing trackpad gesture.
  const latest = useRef(resolve)
  useLayoutEffect(() => { latest.current = resolve }, [resolve])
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
      const change = latest.current(sign, event)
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
      if (mode === 'page' && state.turned) return
      state.distance += discrete ? 40 : Math.min(pixels, 40)
      if (state.distance < 40) return
      state.distance -= 40
      state.turned = mode === 'page'
      change()
    }
    node.addEventListener('wheel', wheel, { passive: false })
    return () => node.removeEventListener('wheel', wheel)
  }, [mode])
  return ref
}
