'use client'

/*! Adapted from Magic UI border-beam.tsx, MIT, Copyright (c) Magic UI.
 * Upstream revision 1278d872938a718a27fd026da314f3c0f48d85e6; see SOURCES.md. */
import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore, type CSSProperties } from 'react'
import { useReducedMotionPreference } from './provider.js'

const visibilityListeners = new Set<() => void>()
const updateVisibility = () => { for (const notify of visibilityListeners) notify() }
function subscribeVisibility(notify: () => void) {
  if (!visibilityListeners.size) document.addEventListener('visibilitychange', updateVisibility)
  visibilityListeners.add(notify)
  return () => {
    visibilityListeners.delete(notify)
    if (!visibilityListeners.size) document.removeEventListener('visibilitychange', updateVisibility)
  }
}
const visible = () => !document.hidden
const notVisible = () => false

const viewTargets = new Map<Element, (visible: boolean) => void>()
let viewObserver: IntersectionObserver | undefined

// All beams use the same viewport and zero threshold. Keep targets independent,
// but share the browser observer rather than allocating one per decoration.
function observeBeam(element: Element, update: (visible: boolean) => void) {
  const observer = viewObserver ??= new IntersectionObserver(entries => {
    for (const entry of entries) viewTargets.get(entry.target)?.(entry.isIntersecting)
  })
  viewTargets.set(element, update)
  observer.observe(element)
  return () => {
    viewTargets.delete(element)
    observer.unobserve(element)
    if (!viewTargets.size) {
      observer.disconnect()
      viewObserver = undefined
    }
  }
}

export interface BorderBeamProps {
  size?: number
  duration?: number
  delay?: number
  colorFrom?: string
  colorTo?: string
  className?: string
  style?: CSSProperties
  reverse?: boolean
  initialOffset?: number
  borderWidth?: number
}

/** Decorative only. Use inside a positioned parent; work stops offscreen or when hidden. */
export function BorderBeam({ className, size = 50, delay = 0, duration = 6, colorFrom = 'var(--accent, #6366f1)', colorTo = '#a78bfa', style, reverse = false, initialOffset = 0, borderWidth = 1 }: BorderBeamProps) {
  const ref = useRef<HTMLDivElement>(null)
  const light = useRef<HTMLDivElement>(null)
  const held = useRef<number | null>(null)
  const [inView, setInView] = useState(false)
  useEffect(() => {
    if (ref.current && typeof light.current?.animate === 'function' && typeof IntersectionObserver === 'function') {
      return observeBeam(ref.current, setInView)
    }
  }, [])
  const pageVisible = useSyncExternalStore(subscribeVisibility, visible, notVisible)
  const reduced = useReducedMotionPreference()
  const running = inView && pageVisible && !reduced
  useLayoutEffect(() => {
    held.current = null
    if (light.current) light.current.style.offsetDistance = `${initialOffset}%`
  }, [delay, initialOffset])
  useLayoutEffect(() => {
    const node = light.current
    if (!running || !node) return
    const start = held.current ?? initialOffset
    const travel = reverse ? -100 : 100
    const loop = node.animate([
      { offsetDistance: `${start}%` },
      { offsetDistance: `${start + travel}%` },
    ], {
      iterations: Infinity, duration: Math.max(0.5, duration) * 1000,
      delay: held.current === null ? -Math.max(0, delay) * 1000 : 0,
    })
    return () => {
      // Freeze the rendered point before stopping. Resuming or reversing
      // never jumps across the card or reapplies the initial time offset.
      const fraction = loop.effect?.getComputedTiming().progress ?? 0
      held.current = (start + travel * fraction) % 100
      node.style.offsetDistance = `${held.current}%`
      loop.cancel()
    }
  }, [delay, duration, initialOffset, reverse, running])

  return (
    <div ref={ref} aria-hidden="true" className={['eu-border-beam', className].filter(Boolean).join(' ')}
      data-running={running ? 'true' : 'false'} style={{ '--eu-border-beam-width': `${borderWidth}px`, ...style } as CSSProperties}>
      <div ref={light} className="eu-border-beam-light"
        style={{ width: size, offsetDistance: `${initialOffset}%`, offsetPath: `rect(0 auto auto 0 round ${size}px)`, '--eu-beam-from': colorFrom, '--eu-beam-to': colorTo } as CSSProperties} />
    </div>
  )
}
