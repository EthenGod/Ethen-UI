import { useLayoutEffect, useRef } from 'react'
import { flushSync } from 'react-dom'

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
  const bound = useRef<{ node: T; mode: typeof mode; detach: () => void } | null>(null)
  const gesture = useRef({ distance: 0, last: -Infinity, turned: false, direction: 0, step: 0 })
  useLayoutEffect(() => {
    latest.current = resolve
    const node = ref.current
    // The album can disappear and return without unmounting this hook.
    if (bound.current?.node === node && bound.current.mode === mode) return
    bound.current?.detach()
    bound.current = null
    gesture.current.direction = 0
    if (!node) return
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
      // Each accepted notch must update both the current value and the
      // bounds before the next event, even if no frame separates them.
      flushSync(change)
    }
    node.addEventListener('wheel', wheel, { passive: false })
    bound.current = { node, mode, detach: () => node.removeEventListener('wheel', wheel) }
  })
  useLayoutEffect(() => () => {
    bound.current?.detach()
    bound.current = null
  }, [])
  return ref
}
