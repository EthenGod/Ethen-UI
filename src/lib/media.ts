import { useSyncExternalStore } from 'react'

const noSubscription = () => () => {}
const falseSnapshot = () => false

/** A gallery can have many independent theme roots in a single document. */
function mediaPreference(query: string) {
  const listeners = new Set<() => void>()
  let media: MediaQueryList | undefined
  // A render can read .matches before Chromium delivers a pending change.
  // Keep that read off the list responsible for waking the other roots.
  let changes: MediaQueryList | undefined
  const getSnapshot = () => (media ??= window.matchMedia?.(query))?.matches ?? false
  const notify = () => { for (const listener of listeners) listener() }
  const subscribe = (listener: () => void) => {
    if (!listeners.size) {
      changes = window.matchMedia?.(query)
      changes?.addEventListener('change', notify)
    }
    listeners.add(listener)
    return () => {
      listeners.delete(listener)
      if (!listeners.size) {
        changes?.removeEventListener('change', notify)
        changes = undefined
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
