'use client'

import { createContext, useContext, useSyncExternalStore, type ReactNode } from 'react'
import { MotionConfig } from 'motion/react'
import { useTheme } from '../theme.js'

const ReducedContext = createContext(false)
const query = '(prefers-reduced-motion: reduce)'
const listeners = new Set<() => void>()
let preference: MediaQueryList | undefined
const notifyListeners = () => { for (const notify of listeners) notify() }
function subscribe(notify: () => void) {
  listeners.add(notify)
  if (!preference) {
    preference = window.matchMedia?.(query)
    preference?.addEventListener('change', notifyListeners)
  }
  return () => {
    listeners.delete(notify)
    if (!listeners.size) {
      preference?.removeEventListener('change', notifyListeners)
      preference = undefined
    }
  }
}
const snapshot = () => preference?.matches ?? window.matchMedia?.(query).matches ?? false
const serverSnapshot = () => false

/** Reads system changes live and also honours the application's Theme setting. */
export function useReducedMotionPreference() {
  const inherited = useContext(ReducedContext)
  const app = useTheme()
  const system = useSyncExternalStore(subscribe, snapshot, serverSnapshot)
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
