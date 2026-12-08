'use client'

/*! Adapted from Magic UI border-beam.tsx, MIT, Copyright (c) Magic UI.
 * Upstream revision 1278d872938a718a27fd026da314f3c0f48d85e6; see SOURCES.md. */
import { useEffect, useRef, useState, useSyncExternalStore, type CSSProperties } from 'react'
import { motion, useAnimation, type MotionStyle } from 'motion/react'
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
  const [inView, setInView] = useState(false)
  useEffect(() => {
    if (ref.current && typeof IntersectionObserver !== 'undefined') return observeBeam(ref.current, setInView)
  }, [])
  const pageVisible = useSyncExternalStore(subscribeVisibility, visible, notVisible)
  const reduced = useReducedMotionPreference()
  const controls = useAnimation()
  const running = inView && pageVisible && !reduced
  useEffect(() => {
    if (running) {
      void controls.start({
        offsetDistance: reverse ? [`${100 - initialOffset}%`, `${-initialOffset}%`] : [`${initialOffset}%`, `${100 + initialOffset}%`],
        transition: { repeat: Infinity, ease: 'linear', duration: Math.max(0.5, duration), delay: -Math.max(0, delay) },
      })
    } else {
      controls.stop()
      controls.set({ offsetDistance: `${initialOffset}%` })
    }
    return () => controls.stop()
  }, [controls, delay, duration, initialOffset, reverse, running])

  return (
    <div ref={ref} aria-hidden="true" className={['eu-border-beam', className].filter(Boolean).join(' ')}
      data-running={running ? 'true' : 'false'} style={{ '--eu-border-beam-width': `${borderWidth}px`, ...style } as CSSProperties}>
      <motion.div className="eu-border-beam-light" initial={{ offsetDistance: `${initialOffset}%` }} animate={controls}
        style={{ width: size, offsetPath: `rect(0 auto auto 0 round ${size}px)`, '--eu-beam-from': colorFrom, '--eu-beam-to': colorTo } as MotionStyle} />
    </div>
  )
}
