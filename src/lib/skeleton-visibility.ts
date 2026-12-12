import { useEffect } from 'react'

const parts = '.skeleton--shimmer, .skeleton--pulse, .eu-glass-skeleton[data-shimmer]'
const names = new Set(['skeleton', 'pulse', 'eu-glass-skeleton-sweep', 'eu-skeleton-shared-sweep'])
const theme = '.eu-theme, .eu-glass-theme'
const group = (part: Element) => part.closest('[data-eu-skeleton-sweep]') ?? part

type Sweep = { visible: boolean; loops: Set<Animation> }

// Keep HeroUI's component and ref intact. One observer per active theme watches
// individual skeletons and whole rows, including clipped pseudo-elements.
export function useSkeletonVisibility(root: HTMLElement | null, reduced: boolean) {
  useEffect(() => {
    if (!root || reduced || !root.getAnimations) return
    const doc = root.ownerDocument
    const win = doc.defaultView
    if (!win?.IntersectionObserver) return

    const sweeps = new Map<Element, Sweep>()
    const known = new WeakMap<Element, Animation>()
    const paused = new Map<Animation, number>()
    let observer: IntersectionObserver | undefined
    const resume = (loop: Animation) => {
      const rate = paused.get(loop)
      if (rate === undefined) return
      paused.delete(loop)
      if (loop.playbackRate === 0) loop.playbackRate = rate
    }
    // Calling CSSAnimation.pause()/play() would permanently take control of
    // animation-play-state from the consumer's styles. Freeze time instead.
    const update = (sweep: Sweep) => {
      if (sweep.visible && !doc.hidden) sweep.loops.forEach(resume)
      else for (const loop of sweep.loops) {
        if (loop.playbackRate === 0) continue
        paused.set(loop, loop.playbackRate)
        loop.playbackRate = 0
        // The first intersection after a media change can precede WebKit's
        // animation start time. Keep that new sweep on its first frame.
        const t = loop.currentTime
        if (typeof t === 'number' && t < 0) loop.currentTime = 0
      }
    }
    const refresh = () => sweeps.forEach(update)
    const intersect = (entries: IntersectionObserverEntry[]) => {
      for (const entry of entries) {
        const sweep = sweeps.get(entry.target)
        if (!sweep) continue
        sweep.visible = entry.isIntersecting
        update(sweep)
      }
    }

    const track = (part: Element, loop: Animation) => {
      if (known.get(part) === loop) return
      const node = group(part)
      let sweep = sweeps.get(node)
      if (!sweep) {
        if (node.closest(theme) !== root) return
        if (!observer) {
          observer = new win.IntersectionObserver(intersect)
          doc.addEventListener('visibilitychange', refresh)
        }
        sweep = { visible: true, loops: new Set() }
        sweeps.set(node, sweep)
        observer.observe(node)
      }
      known.set(part, loop)
      const sibling = sweep.loops.values().next().value
      if (sibling && sibling.currentTime !== loop.currentTime) loop.currentTime = sibling.currentTime
      sweep.loops.add(loop)
      if (!sweep.visible || doc.hidden) update(sweep)

      // Removing even a paused, offscreen node cancels its CSS animations.
      const release = () => {
        if (known.get(part) === loop) known.delete(part)
        paused.delete(loop)
        if (!sweep.loops.delete(loop) || sweep.loops.size || !sweeps.delete(node)) return
        observer?.unobserve(node)
        if (!sweeps.size) {
          observer?.disconnect()
          observer = undefined
          doc.removeEventListener('visibilitychange', refresh)
        }
      }
      loop.finished.then(release, release)
    }
    // The first start event discovers a whole newly mounted list in one pass.
    const discover = () => {
      for (const loop of root.getAnimations({ subtree: true })) {
        if (!('animationName' in loop) || !names.has(String(loop.animationName))) continue
        const part = (loop.effect as KeyframeEffect | null)?.target
        if (part instanceof win.Element && part.matches(parts)) track(part, loop)
      }
    }
    const start = (event: AnimationEvent) => {
      if (!names.has(event.animationName) || !(event.target instanceof win.Element)) return
      const el = event.target
      if (el.matches(parts) && !known.has(el) && el.closest(theme) === root) discover()
    }
    root.addEventListener('animationstart', start, true)
    if (root.querySelector(parts)) discover()
    return () => {
      root.removeEventListener('animationstart', start, true)
      doc.removeEventListener('visibilitychange', refresh)
      observer?.disconnect()
      sweeps.clear()
      for (const loop of paused.keys()) resume(loop)
    }
  }, [root, reduced])
}
