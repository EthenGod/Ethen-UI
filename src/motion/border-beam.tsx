'use client'

/*! Adapted from Magic UI border-beam.tsx, MIT, Copyright (c) Magic UI.
 * Upstream revision 1278d872938a718a27fd026da314f3c0f48d85e6; see SOURCES.md. */
import { useEffect, useRef, useSyncExternalStore, type CSSProperties } from 'react'
import { motion, useAnimation, useInView, type MotionStyle } from 'motion/react'
import { useReducedMotionPreference } from './provider.js'

function subscribeVisibility(notify: () => void) {
  document.addEventListener('visibilitychange', notify)
  return () => document.removeEventListener('visibilitychange', notify)
}
const visible = () => !document.hidden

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
  const inView = useInView(ref)
  const pageVisible = useSyncExternalStore(subscribeVisibility, visible, () => false)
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
