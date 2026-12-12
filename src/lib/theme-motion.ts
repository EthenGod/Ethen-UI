import { createContext, useContext } from 'react'
import { useSystemReducedMotion } from './media.js'

// Only the motion preference crosses theme boundaries. Colors, density and
// portal roots still belong to each theme, including nested themes of one kind.
export const ThemeMotionContext = createContext(false)

export function useThemeReducedMotion(requested: boolean) {
  const inherited = useContext(ThemeMotionContext)
  const system = useSystemReducedMotion(!requested && !inherited)
  return requested || inherited || system
}
