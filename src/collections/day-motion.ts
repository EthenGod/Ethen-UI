import { useContext, useLayoutEffect, useRef, type RefObject } from 'react'
import { ThemeMotionContext } from '../lib/theme-motion.js'

// Slide only the selection surface. The date text and today's dot stay put.
// The popup can finish the same motion during its non-interactive exit.
export function useDayMotion(header: RefObject<HTMLElement | null>, value: string | undefined, title: string) {
  const reduced = useContext(ThemeMotionContext)
  const last = useRef<HTMLSpanElement | null>(null)
  useLayoutEffect(() => {
    const prior = last.current
    const next = header.current?.parentElement?.querySelector<HTMLSpanElement>('.eu-day[data-selected] > span') ?? null
    last.current = next
    if (!prior || !next || prior === next || !prior.isConnected || reduced ||
      window.matchMedia?.('(prefers-reduced-motion: reduce), (forced-colors: active)').matches) return
    const from = prior.getBoundingClientRect()
    const to = next.getBoundingClientRect()
    next.style.setProperty('--eu-day-x', from.left - to.left + 'px')
    next.style.setProperty('--eu-day-y', from.top - to.top + 'px')
    next.dataset.daySlide = ''
    // An inline calendar stays mounted. Restore ordinary hover transitions
    // after the slide, but keep a closing popup's exit animation intact.
    const finish = (event: AnimationEvent) => {
      if (event.animationName === 'eu-day-slide' && !next.closest('[data-exiting]')) delete next.dataset.daySlide
    }
    next.addEventListener('animationend', finish)
    return () => {
      next.removeEventListener('animationend', finish)
      delete next.dataset.daySlide
      next.style.removeProperty('--eu-day-x')
      next.style.removeProperty('--eu-day-y')
    }
  }, [header, value, title, reduced])
}
