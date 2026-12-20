import { useSyncExternalStore } from 'react'

const noSubscription = () => () => {}
const falseSnapshot = () => false

/** A gallery can have many independent theme roots in a single document. */
function mediaPreference(query: string) {
  const listeners = new Set<() => void>()
  let media: MediaQueryList | undefined
  const getMedia = () => media ??= window.matchMedia?.(query)
  const getSnapshot = () => getMedia()?.matches ?? false
  const notify = () => { for (const listener of listeners) listener() }
  const subscribe = (listener: () => void) => {
    if (!listeners.size) {
      getMedia()?.addEventListener('change', notify)
    }
    listeners.add(listener)
    return () => {
      listeners.delete(listener)
      if (!listeners.size) {
        media?.removeEventListener('change', notify)
        media = undefined
      }
    }
  }
  return function usePreference(enabled = true) {
    return useSyncExternalStore(enabled ? subscribe : noSubscription, enabled ? getSnapshot : falseSnapshot, falseSnapshot)
  }
}

export const useSystemDark = mediaPreference('(prefers-color-scheme: dark)')
export const useSystemReducedMotion = mediaPreference('(prefers-reduced-motion: reduce)')
export const staticMotionQuery = '(prefers-reduced-motion: reduce), (forced-colors: active)'
export const useSystemStaticMotion = mediaPreference(staticMotionQuery)
