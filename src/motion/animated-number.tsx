'use client'

/*! Adapted from Motion Primitives animated-number.tsx, MIT, Copyright (c) 2024 ibelick.
 * Upstream revision 120f64f6ca60348e251f929e9c81f11ccbe45eda; see SOURCES.md. */
import { useEffect, useMemo, type ComponentPropsWithoutRef } from 'react'
import type { SpringOptions } from 'framer-motion'
import { motion, useSpring, useTransform } from '../vendor/motion/index.js'
import { useReducedMotionPreference } from './provider.js'

export interface AnimatedNumberProps extends Omit<ComponentPropsWithoutRef<'span'>, 'children'> {
  value: number
  springOptions?: SpringOptions
  locales?: Intl.LocalesArgument
  format?: Intl.NumberFormatOptions
}

export function AnimatedNumber({ value, className, springOptions, locales, format, ...props }: AnimatedNumberProps) {
  const reduced = useReducedMotionPreference()
  const formatter = useMemo(() => new Intl.NumberFormat(locales, format ?? { maximumFractionDigits: 0 }), [locales, format])
  const spring = useSpring(value, springOptions ?? { stiffness: 170, damping: 26 })
  const finalDisplay = formatter.format(value)
  const display = useTransform(spring, current => Object.is(current, value) ? finalDisplay : formatter.format(current))
  useEffect(() => {
    if (reduced) spring.jump(value)
    else spring.set(value)
  }, [spring, value, reduced])
  return (
    <span {...props} className={['eu-animated-number', className].filter(Boolean).join(' ')}>
      <span className="eu-motion-sr-only">{finalDisplay}</span>
      {reduced
        ? <span aria-hidden="true">{finalDisplay}</span>
        : <motion.span aria-hidden="true">{display}</motion.span>}
    </span>
  )
}
