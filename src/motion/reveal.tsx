'use client'

import { Children, type ReactNode } from 'react'
import { motion, type HTMLMotionProps } from 'motion/react'
import { useReducedMotionPreference } from './provider.js'

export interface RevealProps extends Omit<HTMLMotionProps<'div'>, 'initial' | 'animate' | 'whileInView' | 'transition' | 'viewport'> {
  delay?: number
  distance?: number
  once?: boolean
}

/** A short entrance for optional presentation content; never gate app actions on it. */
export function Reveal({ children, className, delay = 0, distance = 12, once = true, ...props }: RevealProps) {
  const reduced = useReducedMotionPreference()
  return (
    <motion.div {...props} className={['eu-reveal', className].filter(Boolean).join(' ')}
      initial={reduced ? false : { opacity: 0, y: distance }}
      animate={reduced ? { opacity: 1, y: 0 } : undefined}
      whileInView={{ opacity: 1, y: 0 }} viewport={{ once, amount: 0.08 }}
      transition={{ duration: reduced ? 0 : 0.25, delay: reduced ? 0 : Math.max(0, delay), ease: [0.22, 1, 0.36, 1] }}>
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

/** Caps the stagger so a long list never forces the user to wait for its last row. */
export function StaggerList({ children, className, delay = 0, interval = 0.04, ...props }: StaggerListProps) {
  const reduced = useReducedMotionPreference()
  return (
    <ul {...props} data-eu-motion={reduced ? 'reduced' : undefined} className={['eu-stagger-list', className].filter(Boolean).join(' ')}>
      {Children.toArray(children).map((child, index) => (
        <motion.li key={typeof child === 'object' && child && 'key' in child ? child.key : index}
          layout={reduced ? false : 'position'}
          initial={reduced ? false : { opacity: 0, y: 8 }}
          animate={reduced ? { opacity: 1, y: 0 } : undefined}
          whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true, amount: 0.08 }}
          transition={{ duration: reduced ? 0 : 0.2, delay: reduced ? 0 : Math.max(0, delay) + Math.min(0.24, index * Math.max(0, interval)), ease: 'easeOut',
            layout: { duration: reduced ? 0 : 0.18, ease: 'easeOut' } }}>
          {child}
        </motion.li>
      ))}
    </ul>
  )
}
