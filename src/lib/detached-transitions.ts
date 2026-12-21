import { runAfterTransition } from '@react-aria/utils'

// React Aria observes only the first cancelled transition on a removed
// node. Ask its public helper to prune disconnected targets next frame.
// A page swap can retire many controls together. No DOM reference needed.
const noop = () => {}
let queued = false

export function releaseDetachedTransitions() {
  if (queued || typeof window === 'undefined' || typeof window.requestAnimationFrame !== 'function') return
  queued = true
  queueMicrotask(() => {
    queued = false
    runAfterTransition(noop)
  })
}
