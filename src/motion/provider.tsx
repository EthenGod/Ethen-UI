'use client'

import { createContext, useContext, type ReactNode } from 'react'
import { MotionConfig } from 'motion/react'
import { useTheme } from '../theme.js'
import { GlassMotionContext } from '../glass/motion-context.js'
import { useSystemReducedMotion } from '../lib/media.js'

const ReducedContext = createContext(false)

/** Read system changes live and respect the active theme and provider. */
export function useReducedMotionPreference() {
  const inherited = useContext(ReducedContext)
  const glass = useContext(GlassMotionContext)
  const app = useTheme()
  const reduced = inherited || glass || app.reducedMotion
  const system = useSystemReducedMotion(!reduced)
  return reduced || system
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
