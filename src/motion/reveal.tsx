'use client'

import { Children, useEffect, useState, useSyncExternalStore, type ReactNode } from 'react'
import type { HTMLMotionProps } from 'framer-motion'
import { motion } from '../vendor/motion/index.js'
import { useReducedMotionPreference } from './provider.js'

export interface RevealProps extends Omit<HTMLMotionProps<'div'>, 'initial' | 'animate' | 'whileInView' | 'transition' | 'viewport'> {
  delay?: number
  distance?: number
  once?: boolean
}

const shown = { opacity: 1, y: 0 }
const canObserve = () => typeof IntersectionObserver === 'function'
const noSubscription = () => () => {}
const serverSupportsEntrance = () => true

function useStaticEntrance() {
  // Match server markup during hydration. Never attach a viewport feature
  // without its browser API, even in that initial render.
  const supported = useSyncExternalStore(noSubscription, canObserve, serverSupportsEntrance)
  return useReducedMotionPreference() || !supported
}

// A delayed entrance must yield to keyboard focus and live user preferences.
// Keep the item visible when focus moves on or the preference changes back.
function useEntrance(reduced: boolean, distance: number) {
  const [skip, setSkip] = useState(reduced)
  const immediate = reduced || skip || !canObserve()
  useEffect(() => { if (reduced) setSkip(true) }, [reduced])
  return {
    immediate, setSkip,
    props: {
      initial: reduced ? false as const : { opacity: 0, y: distance },
      animate: immediate ? shown : undefined,
      whileInView: immediate ? undefined : shown,
    },
  }
}

/** A short entrance for optional presentation content; never gate app actions on it. */
export function Reveal({ children, className, delay = 0, distance = 12, once = true,
  onFocusCapture, onViewportEnter, onViewportLeave, ...props }: RevealProps) {
  const { immediate, setSkip, props: entrance } = useEntrance(useStaticEntrance(), distance)
  return (
    <motion.div {...props} {...entrance} className={['eu-reveal', className].filter(Boolean).join(' ')}
      viewport={{ once, amount: 0.08 }}
      onFocusCapture={event => { setSkip(true); onFocusCapture?.(event) }}
      onViewportEnter={canObserve() ? entry => {
        if (entry?.target.matches(':focus-within')) setSkip(true)
        onViewportEnter?.(entry)
      } : undefined}
      onViewportLeave={canObserve() ? entry => {
        if (!once && !entry?.target.matches(':focus-within')) setSkip(false)
        onViewportLeave?.(entry)
      } : undefined}
      transition={{ duration: immediate ? 0 : 0.25, delay: immediate ? 0 : Math.max(0, delay), ease: [0.22, 1, 0.36, 1] }}>
      {children}
    </motion.div>
  )
}

export interface StaggerListProps {
  children: ReactNode
  className?: string
  delay?: number
  interval?: number
  'aria-label'?: string
}

function StaggerItem({ children, reduced, delay }: { children: ReactNode, reduced: boolean, delay: number }) {
  const { immediate, setSkip, props } = useEntrance(reduced, 8)
  return (
    <motion.li {...props} viewport={{ once: true, amount: 0.08 }} layout={reduced ? false : 'position'}
      onFocusCapture={() => setSkip(true)}
      transition={{ duration: immediate ? 0 : 0.2, delay: immediate ? 0 : delay, ease: 'easeOut',
        layout: { duration: reduced ? 0 : 0.18, ease: 'easeOut' } }}>
      {children}
    </motion.li>
  )
}

/** Caps the stagger so a long list never forces the user to wait for its last row. */
export function StaggerList({ children, className, delay = 0, interval = 0.04, ...props }: StaggerListProps) {
  const reduced = useStaticEntrance()
  return (
    <ul {...props} data-eu-motion={reduced ? 'reduced' : undefined} className={['eu-stagger-list', className].filter(Boolean).join(' ')}>
      {Children.toArray(children).map((child, index) => (
        <StaggerItem key={typeof child === 'object' && child && 'key' in child ? child.key : index}
          reduced={reduced} delay={Math.max(0, delay) + Math.min(0.24, index * Math.max(0, interval))}>
          {child}
        </StaggerItem>
      ))}
    </ul>
  )
}
