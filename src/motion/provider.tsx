'use client'

import { createContext, useContext, type ReactNode } from 'react'
import { MotionConfig } from '../vendor/motion/index.js'
import { useThemeReducedMotion } from '../lib/theme-motion.js'

const ReducedContext = createContext(false)

/** Read system changes live and respect the active theme and provider. */
export function useReducedMotionPreference() {
  return useThemeReducedMotion(useContext(ReducedContext))
}

export interface MotionProviderProps {
  reducedMotion?: 'user' | 'always'
  children: ReactNode
}

export function MotionProvider({ reducedMotion = 'user', children }: MotionProviderProps) {
  const inherited = useReducedMotionPreference()
  const reduced = inherited || reducedMotion === 'always'
  return (
    <ReducedContext.Provider value={reduced}>
      <MotionConfig reducedMotion={reduced ? 'always' : 'user'}>
        {children}
      </MotionConfig>
    </ReducedContext.Provider>
  )
}
