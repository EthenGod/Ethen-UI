import { useCallback, useInsertionEffect, useRef, useSyncExternalStore, type Ref, type RefCallback } from 'react'

const noop = () => () => {}
const client = () => false
const server = () => true

/** True on the server and during the matching hydration render only. */
export function useIsSSR() {
  return useSyncExternalStore(noop, client, server)
}

/** Use the last committed handler, even while a concurrent render is pending.
 * These handlers are used by input events as well as layout effects. */
export function useEvent<Args extends unknown[], Result>(fn: ((...args: Args) => Result) | undefined) {
  const committed = useRef(fn)
  useInsertionEffect(() => { committed.current = fn }, [fn])
  return useCallback((...args: Args) => committed.current?.(...args), [])
}

/** React 19 supports per-attachment cleanup. A callback that supplies one
 * must not also receive a null detach for that same attachment. */
export function mergeRefs<T>(...refs: (Ref<T> | undefined)[]): RefCallback<T> {
  return node => {
    const releases: (() => void)[] = []
    for (const ref of refs) {
      if (typeof ref === 'function') {
        const release = ref(node)
        if (node != null) releases.push(typeof release === 'function' ? release : () => { ref(null) })
      } else if (ref) {
        ref.current = node
        if (node != null) releases.push(() => { if (ref.current === node) ref.current = null })
      }
    }
    if (node != null) return () => { for (const release of releases) release() }
  }
}
