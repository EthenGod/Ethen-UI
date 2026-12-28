import { createContext, useContext, useMemo, useState, type HTMLAttributes } from 'react'
import { PortalHost } from './lib/portal-host.js'
import { useTouchHoverGuard } from './lib/touch-hover.js'
import { useSystemDark } from './lib/media.js'
import { ThemeMotionContext, useFinishTransitions, useThemeReducedMotion } from './lib/theme-motion.js'
import { useLoadingVisibility } from './lib/loading-visibility.js'
import { cn } from './lib/cn.js'

export type ColorMode = 'system' | 'light' | 'dark'
export type Density = 'comfortable' | 'compact'
export type Accent = 'blue' | 'indigo' | 'teal' | 'rose'
export type MotionPreference = 'system' | 'reduced'

type ThemeContextValue = {
  mode: ColorMode
  resolvedMode: 'light' | 'dark'
  density: Density
  accent: Accent
  motion: MotionPreference
  reducedMotion: boolean
  portalContainer: HTMLDivElement | null
}

const ThemeContext = createContext<ThemeContextValue>({ mode: 'dark', resolvedMode: 'dark', density: 'comfortable', accent: 'blue', motion: 'system', reducedMotion: false, portalContainer: null })

export interface ThemeProps extends HTMLAttributes<HTMLDivElement> {
  mode?: ColorMode
  density?: Density
  accent?: Accent
  motion?: MotionPreference
}

/** Scoped theme. Overlays portal into the same root so nested themes stay independent. */
export function Theme({ mode = 'dark', density = 'comfortable', accent = 'blue', motion = 'system', className, children, ...props }: ThemeProps) {
  const systemDark = useSystemDark(mode === 'system')
  const reducedMotion = useThemeReducedMotion(motion === 'reduced')
  const [portalContainer, setContainer] = useState<HTMLDivElement | null>(null)
  const resolvedMode = mode === 'system' ? (systemDark ? 'dark' : 'light') : mode
  useTouchHoverGuard(portalContainer)
  useLoadingVisibility(portalContainer, reducedMotion)
  useFinishTransitions(portalContainer, reducedMotion, '[data-slot], .popover, .tooltip, [class^="eu-"], [class*=" eu-"]')
  const value = useMemo(() => ({ mode, resolvedMode, density, accent, motion, reducedMotion, portalContainer }), [mode, resolvedMode, density, accent, motion, reducedMotion, portalContainer])

  return (
    <ThemeContext.Provider value={value}>
      <div {...props} ref={setContainer} className={cn('eu-theme', resolvedMode, className)} data-theme={resolvedMode} data-eu-mode={resolvedMode} data-eu-density={density} data-eu-accent={accent} data-reduce-motion={reducedMotion ? 'true' : undefined}>
        <ThemeMotionContext.Provider value={reducedMotion}>
          <PortalHost dir={props.dir} container={portalContainer}>{children}</PortalHost>
        </ThemeMotionContext.Provider>
      </div>
    </ThemeContext.Provider>
  )
}

export function useTheme() { return useContext(ThemeContext) }
export function useThemeContainer() { return useTheme().portalContainer }
