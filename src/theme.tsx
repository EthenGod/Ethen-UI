import { createContext, useContext, useMemo, useState, useSyncExternalStore, type HTMLAttributes } from 'react'
import { UNSAFE_PortalProvider } from 'react-aria'
import { cn } from './lib/cn.js'

export type ColorMode = 'system' | 'light' | 'dark'
export type Density = 'comfortable' | 'compact'
export type Accent = 'blue' | 'indigo' | 'teal' | 'rose'
export type MotionPreference = 'system' | 'reduced'

function subscribeMedia(query: string, notify: () => void) {
  const media = window.matchMedia?.(query)
  media?.addEventListener('change', notify)
  return () => media?.removeEventListener('change', notify)
}
const subscribeDark = (notify: () => void) => subscribeMedia('(prefers-color-scheme: dark)', notify)
const subscribeMotion = (notify: () => void) => subscribeMedia('(prefers-reduced-motion: reduce)', notify)
const getDark = () => window.matchMedia?.('(prefers-color-scheme: dark)').matches ?? false
const getMotion = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false
const serverFalse = () => false

type ThemeContextValue = {
  mode: ColorMode
  resolvedMode: 'light' | 'dark'
  density: Density
  accent: Accent
  motion: MotionPreference
  reducedMotion: boolean
  portalContainer: HTMLDivElement | null
}

const ThemeContext = createContext<ThemeContextValue>({ mode: 'system', resolvedMode: 'light', density: 'comfortable', accent: 'blue', motion: 'system', reducedMotion: false, portalContainer: null })

export interface ThemeProps extends HTMLAttributes<HTMLDivElement> {
  mode?: ColorMode
  density?: Density
  accent?: Accent
  motion?: MotionPreference
}

/** Scoped theme. Overlays portal into the same root so nested themes stay independent. */
export function Theme({ mode = 'system', density = 'comfortable', accent = 'blue', motion = 'system', className, children, ...props }: ThemeProps) {
  const systemDark = useSyncExternalStore(subscribeDark, getDark, serverFalse)
  const systemReduced = useSyncExternalStore(subscribeMotion, getMotion, serverFalse)
  const [portalContainer, setContainer] = useState<HTMLDivElement | null>(null)
  const resolvedMode = mode === 'system' ? (systemDark ? 'dark' : 'light') : mode
  const reducedMotion = motion === 'reduced' || systemReduced
  const value = useMemo(() => ({ mode, resolvedMode, density, accent, motion, reducedMotion, portalContainer }), [mode, resolvedMode, density, accent, motion, reducedMotion, portalContainer])
  const getContainer = useMemo(() => () => portalContainer ?? (typeof document === 'undefined' ? null : document.body), [portalContainer])

  return (
    <ThemeContext.Provider value={value}>
      <div {...props} ref={setContainer} className={cn('eu-theme', resolvedMode, className)} data-theme={resolvedMode} data-eu-mode={resolvedMode} data-eu-density={density} data-eu-accent={accent} data-reduce-motion={reducedMotion ? 'true' : undefined}>
        <UNSAFE_PortalProvider getContainer={getContainer}>{children}</UNSAFE_PortalProvider>
      </div>
    </ThemeContext.Provider>
  )
}

export function useTheme() { return useContext(ThemeContext) }
export function useThemeContainer() { return useTheme().portalContainer }
