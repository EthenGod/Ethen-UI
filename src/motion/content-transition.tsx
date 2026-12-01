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

const Panel = forwardRef<HTMLDivElement, { children: ReactNode }>(function Panel({ children }, ref) {
  const present = useIsPresent()
  return (
    <motion.div ref={ref} inert={!present} aria-hidden={present ? undefined : true}
      initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -4 }}
      transition={{ duration: 0.18, ease: 'easeOut' }}>
      {children}
    </motion.div>
  )
})

/** The latest state mounts immediately; an exiting state cannot receive input. */
export function ContentTransition({ stateKey, children, className }: ContentTransitionProps) {
  const reduced = useReducedMotionPreference()
  return (
    <div className={['eu-content-transition', className].filter(Boolean).join(' ')}>
      {reduced ? <div key={stateKey}>{children}</div> : <AnimatePresence initial={false} mode="popLayout">
        <Panel key={stateKey}>{children}</Panel>
      </AnimatePresence>}
    </div>
  )
}
