'use client'

/*! Adapted from Motion Primitives transition-panel.tsx, MIT, Copyright (c) 2024 ibelick.
 * Upstream revision 120f64f6ca60348e251f929e9c81f11ccbe45eda; see SOURCES.md. */
import { forwardRef, type ReactNode } from 'react'
import { AnimatePresence, motion, useIsPresent } from 'motion/react'
import { useReducedMotionPreference } from './provider.js'

export interface ContentTransitionProps {
  stateKey: string | number
  children: ReactNode
  className?: string
}

const Panel = forwardRef<HTMLDivElement, { children: ReactNode; reduced: boolean }>(function Panel({ children, reduced }, ref) {
  const present = useIsPresent()
  return (
    <motion.div ref={ref} inert={!present} aria-hidden={present ? undefined : true}
      initial={reduced ? false : { opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }} exit={reduced ? { opacity: 1 } : { opacity: 0, y: -4 }}
      transition={{ duration: reduced ? 0 : 0.18, ease: 'easeOut' }}>
      {children}
    </motion.div>
  )
})

/** The latest state mounts immediately; an exiting state cannot receive input. */
export function ContentTransition({ stateKey, children, className }: ContentTransitionProps) {
  const reduced = useReducedMotionPreference()
  return (
    <div className={['eu-content-transition', className].filter(Boolean).join(' ')}>
      <AnimatePresence initial={false} mode="popLayout">
        <Panel key={stateKey} reduced={reduced}>{children}</Panel>
      </AnimatePresence>
    </div>
  )
}
