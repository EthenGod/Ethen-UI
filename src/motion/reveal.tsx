'use client'

import { Children, useLayoutEffect, useRef, type ComponentPropsWithoutRef, type ReactNode } from 'react'
import { useReducedMotionPreference } from './provider.js'

export interface RevealProps extends ComponentPropsWithoutRef<'div'> {
  delay?: number
  distance?: number
  once?: boolean
  onViewportEnter?: (entry: IntersectionObserverEntry) => void
  onViewportLeave?: (entry: IntersectionObserverEntry) => void
}

type Entrance = Pick<RevealProps, 'delay' | 'distance' | 'once' | 'onViewportEnter' | 'onViewportLeave'>

// Content stays visible without hydration, observation or Web Animations.
// Animate only our own effect; leave the caller's inline style untouched.
function useEntrance<T extends HTMLElement>(reduced: boolean, options: Entrance) {
  const ref = useRef<T>(null)
  const latest = useRef(options)
  const revealed = useRef(false)
  const player = useRef<Animation | undefined>(undefined)
  const once = options.once ?? true
  useLayoutEffect(() => { latest.current = options })
  function show() {
    revealed.current = true
    player.current?.cancel()
    player.current = undefined
  }
  useLayoutEffect(() => {
    const el = ref.current!
    if (reduced || typeof IntersectionObserver !== 'function' || el.matches(':focus-within')) return show()
    if (revealed.current && once) return
    let inside = false
    let live = true
    const observer = new IntersectionObserver(entries => {
      if (!live) return
      for (const entry of entries) {
        // A tall article in a short scrollport may never reach a fixed ratio.
        const visible = entry.isIntersecting
        if (visible === inside) continue
        inside = visible
        if (visible) {
          latest.current.onViewportEnter?.(entry)
          if (el.matches(':focus-within')) show()
          else if (!revealed.current) {
            revealed.current = true
            player.current?.play()
          }
          if (once) { observer.disconnect(); break }
        } else if (!once) {
          if (!el.matches(':focus-within')) {
            revealed.current = false
            prepare()
          }
          latest.current.onViewportLeave?.(entry)
        }
      }
    })
    function prepare() {
      if (!el.animate) return
      const {distance = 12, delay = 0} = latest.current
      player.current?.cancel()
      const effect = el.animate([
        { opacity: 0, transform: 'translateY(' + distance + 'px)' },
        { opacity: 1, transform: 'translateY(0)' },
      ], { duration: 250, delay: Math.max(0, delay * 1000), easing:'cubic-bezier(.22,1,.36,1)', fill:'backwards' })
      effect.pause()
      effect.currentTime = 0
      player.current = effect
    }
    if (!revealed.current) prepare()
    observer.observe(el)
    return () => { live = false; observer.disconnect(); player.current?.cancel() }
  }, [once, reduced])
  return {ref, show}
}

export function Reveal({ children, className, delay, distance, once,
  onFocusCapture, onViewportEnter, onViewportLeave, ...props }: RevealProps) {
  const {ref, show} = useEntrance<HTMLDivElement>(useReducedMotionPreference(), {
    delay, distance, once, onViewportEnter, onViewportLeave,
  })
  return <div {...props} ref={ref} className={['eu-reveal', className].filter(Boolean).join(' ')}
    onFocusCapture={event => { show(); onFocusCapture?.(event) }}>{children}</div>
}

export interface StaggerListProps {
  children: ReactNode
  className?: string
  delay?: number
  interval?: number
  'aria-label'?: string
}

function StaggerItem({ children, reduced, delay }: { children: ReactNode, reduced: boolean, delay: number }) {
  const {ref, show} = useEntrance<HTMLLIElement>(reduced, {distance:8, delay})
  return <li ref={ref} onFocusCapture={show}>{children}</li>
}

/** Measure all rows before painting any movement. Offsets exclude transforms. */
export function StaggerList({ children, className, delay = 0, interval = 0.04, ...props }: StaggerListProps) {
  const reduced = useReducedMotionPreference()
  const list = useRef<HTMLUListElement>(null)
  const previous = useRef(new Map<HTMLElement, [number,number]>())
  const moves = useRef(new Map<HTMLElement, Animation>())
  useLayoutEffect(() => {
    const next = new Map<HTMLElement, [number,number]>()
    if (!reduced) for (const el of Array.from(list.current!.children) as HTMLElement[]) {
      next.set(el, [el.offsetLeft,el.offsetTop])
    }
    for (const [el, move] of moves.current) if (!next.has(el)) {
      move.cancel()
      moves.current.delete(el)
    }
    for (const [el, [x,y]] of next) {
      const last = previous.current.get(el)
      if (!last || (last[0] === x && last[1] === y) || !el.animate) continue
      moves.current.get(el)?.cancel()
      if (el.matches(':focus-within')) continue
      const move = el.animate([{ transform:'translate(' + (last[0]-x) + 'px,' + (last[1]-y) + 'px)' },
        { transform:'translate(0,0)' }], {duration:180, easing:'ease-out'})
      moves.current.set(el,move)
      move.onfinish = () => { if (moves.current.get(el) === move) moves.current.delete(el) }
    }
    previous.current = next
  })
  useLayoutEffect(() => {
    const running = moves.current
    return () => { for (const move of running.values()) move.cancel(); running.clear() }
  }, [])
  return (
    <ul {...props} ref={list} data-eu-motion={reduced ? 'reduced' : undefined} className={['eu-stagger-list', className].filter(Boolean).join(' ')}>
      {Children.toArray(children).map((child, index) => (
        <StaggerItem key={typeof child === 'object' && child && 'key' in child ? child.key : index}
          reduced={reduced} delay={Math.max(0, delay) + Math.min(0.24, index * Math.max(0, interval))}>
          {child}
        </StaggerItem>
      ))}
    </ul>
  )
}
