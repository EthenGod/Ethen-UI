'use client'

import { createContext, useContext, type ReactNode } from 'react'
import { MotionConfig } from 'motion/react'
import { useTheme } from '../theme.js'
import { useSystemReducedMotion } from '../lib/media.js'

const ReducedContext = createContext(false)

/** Reads system changes live and also honours the application's Theme setting. */
export function useReducedMotionPreference() {
  const inherited = useContext(ReducedContext)
  const app = useTheme()
  const system = useSystemReducedMotion(!inherited && !app.reducedMotion)
  return inherited || app.reducedMotion || system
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
