// React Aria waits for the original group of animation promises. A
// cancellation rejects that group, even when a new transition has taken
// over. Follow replacements only while this particular exit is current.
export async function followReplacements(active: Animation[], read: () => Animation[], current: () => boolean) {
  let interrupted = false
  while (active.length) {
    const results = await Promise.allSettled(active.map(animation => {
      // A host can leave a decoration looping or frozen at its current
      // frame. Both can report "running" without ever settling.
      if (animation.playbackRate === 0 || animation.effect?.getComputedTiming?.().endTime === Infinity) {
        interrupted = true
        return
      }
      return animation.finished
    }))
    if (!current()) return false
    if (!results.some(result => result.status === 'rejected')) break
    interrupted = true
    active = read()
  }
  return interrupted
}

// A scroll-driven decoration can remain "running" at the same progress
// forever. Wait only for the surface's own clock in its owning document.
// Some engines expose a pending transition before its timeline is available.
export function surfaceAnimations(surface: HTMLElement, includePending = false) {
  const Timeline = surface.ownerDocument.defaultView?.DocumentTimeline
  return surface.getAnimations?.().filter(animation => {
    if (Timeline && animation.timeline !== undefined && !(animation.timeline instanceof Timeline)) return false
    return animation.playState === 'running' ||
      (includePending && (animation.pending || String(animation.playState) === 'pending'))
  }) ?? []
}

export async function finishInterruptedExit(node: HTMLElement, current: () => boolean, release: () => void, panel?: HTMLElement | null) {
  // A modal and its backdrop share the scroll lock. Nested controls have
  // independent animations and must not keep the page inert.
  const surfaces = panel ? [node, panel] : [node]
  const running = () => surfaces.flatMap(surface => surfaceAnimations(surface))
  // The ref/token identifies ownership. An external portal can lose its
  // DOM connection before React unmounts the owner and releases the lock.
  const exiting = () => current() && node.hasAttribute('data-exiting')
  if (await followReplacements(running(), running, exiting) && exiting()) release()
}
