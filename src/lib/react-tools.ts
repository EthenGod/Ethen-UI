import { useCallback, useInsertionEffect, useRef, useSyncExternalStore, type Ref, type RefCallback } from 'react'

const subscribe = () => () => {}
const browser = () => false
const server = () => true

/** The server and the first hydration render share the same snapshot. */
export function useIsSSR() {
  return useSyncExternalStore(subscribe, browser, server)
}

/** Stable DOM callbacks must only see handlers from a committed render. */
export function useEvent<Args extends unknown[], Result>(handler: ((...args: Args) => Result) | undefined) {
  const latest = useRef<typeof handler>(undefined)
  useInsertionEffect(() => { latest.current = handler }, [handler])
  return useCallback((...args: Args) => {
    const run = latest.current
    return run?.(...args)
  }, [])
}

type Target<T> = Ref<T> | undefined

function write<T>(target: Target<T>, node: T | null) {
  if (typeof target === 'function') return target(node)
  if (target) target.current = node
}

/** Compose the internal and host refs. Preserve React's null detach when
 * no ref registers a cleanup, including in a chain of merged refs. */
export function mergeRefs<T>(...targets: [Target<T>, Target<T>, ...Target<T>[]]): RefCallback<T> {
  return node => {
    let releases: Array<(() => void) | undefined> | undefined
    for (let index = 0; index < targets.length; index++) {
      const release = write(targets[index], node)
      if (typeof release === 'function') (releases ??= [])[index] = release
    }
    if (!releases) return
    return () => targets.forEach((target, index) => {
      const release = releases[index]
      if (release) release()
      else write(target, null)
    })
  }
}
