import { runAfterTransition } from '@react-aria/utils'

// React Aria observes only the first cancelled transition on a removed
// node. Ask its public helper to prune disconnected targets next frame.
// Share the callback so pending transitions never retain the old subtree.
const noop = () => {}

export function releaseDetachedTransitions(target: Element) {
  if (typeof window.requestAnimationFrame === 'function') queueMicrotask(() => {
    if (!target.isConnected) runAfterTransition(noop)
  })
}
