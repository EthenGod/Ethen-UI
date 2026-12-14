import { createContext, useContext, useLayoutEffect, useRef } from 'react'
import { useSystemReducedMotion } from './media.js'

// Only the motion preference crosses theme boundaries. Colors, density and
// portal roots still belong to each theme, including nested themes of one kind.
export const ThemeMotionContext = createContext(false)

export function useThemeReducedMotion(requested: boolean) {
  const inherited = useContext(ThemeMotionContext)
  const system = useSystemReducedMotion(!requested && !inherited)
  return requested || inherited || system
}

// A zero duration stops future transitions. Complete ones already running
// instead of cancelling them, so overlays can release their exit promises.
export function useFinishTransitions(root: HTMLElement | null, reduced: boolean, selector: string) {
  const previous = useRef(reduced)
  useLayoutEffect(() => {
    const changed = reduced && !previous.current
    previous.current = reduced
    if (!changed || !root?.getAnimations) return
    // Leave paused effects, script animations and explicit host timings alone.
    // Read the local styles first, before finishing any transition.
    const pending = root.getAnimations({ subtree: true }).filter(animation => {
      if (!('transitionProperty' in animation) || animation.playState !== 'running' || !animation.playbackRate) return false
      const effect = animation.effect as KeyframeEffect | null
      if (!effect?.target?.matches(selector)) return false
      return getComputedStyle(effect.target, effect.pseudoElement).transitionDuration === '0s'
    })
    for (const animation of pending) animation.finish()
  }, [root, reduced, selector])
}
