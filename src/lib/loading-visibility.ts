import { useEffect } from 'react'

const skeletons = '.skeleton--shimmer, .skeleton--pulse, .eu-glass-skeleton[data-shimmer]'
const spinner = '.spinner[data-slot="spinner"]'
const wait = 'button[data-pending] > svg[data-eu-icon-state="pending"]'
const progress = '.progress-bar:not([aria-valuenow]) .progress-bar__fill'
const parts = [skeletons, spinner, wait, progress].join(', ')
// Pair the animation with its component. Generic names such as spin and
// pulse are also used by applications for unrelated effects.
const targets = new Map([
  ['skeleton', skeletons], ['pulse', skeletons],
  ['eu-glass-skeleton-sweep', skeletons], ['eu-skeleton-shared-sweep', skeletons],
  ['spin', spinner], ['eu-icon-wait', wait], ['eu-progress-travel', progress],
])
const theme = '.eu-theme, .eu-glass-theme'

function anchor(part: Element, target: string) {
  // The fill leaves its clip on every turn. Observing it could pause the
  // loop outside its track and prevent the next turn from starting.
  if (target === progress) return part.closest('.progress-bar__track') ?? part
  if (target === skeletons) return part.closest('[data-eu-skeleton-sweep]') ?? part
  return part
}

type Sweep = { visible: boolean; loops: Set<Animation> }

// Changing animation-iteration-count can reuse a CSSAnimation without firing
// another animationstart. Keep offscreen one-shots able to reach animationend.
function watchTiming(win: Window & typeof globalThis, update: (loop: Animation) => void) {
  const hidden = new Map<Animation, Element>()
  const refresh = () => hidden.forEach((_, loop) => update(loop))
  let observer: MutationObserver | undefined
  let watched = new WeakSet<Element>()
  const changed = (changes: MutationRecord[]) => {
    // A new stylesheet or many edits in one commit can affect the whole list.
    if (changes.length > 4 || changes.some(c => c.type !== 'attributes')) return refresh()
    for (const [loop, part] of hidden) {
      if (changes.some(c => c.target.contains(part))) update(loop)
    }
  }
  const clear = () => {
    observer?.disconnect()
    observer = undefined
    hidden.clear()
    watched = new WeakSet()
    win.removeEventListener('resize', refresh)
  }
  return {
    add(loop: Animation) {
      if (hidden.has(loop)) return
      const part = (loop.effect as KeyframeEffect | null)?.target
      if (!(part instanceof win.Element)) return
      hidden.set(loop, part)
      if (!observer) {
        observer = new win.MutationObserver(changed)
        observer.observe(win.document.head, { childList: true, characterData: true, subtree: true })
        win.addEventListener('resize', refresh)
      }
      // Watch the actual indicator and its ancestors, never a theme subtree.
      for (let node: Element | null = part; node && !watched.has(node); node = node.parentElement) {
        watched.add(node)
        observer.observe(node, { attributes: true })
      }
    },
    remove(loop: Animation) {
      if (hidden.delete(loop) && !hidden.size) clear()
    },
    clear,
  }
}

// Keep the component and ref intact. One intersection observer per theme watches
// loading indicators and whole skeleton rows, including pseudo-elements.
export function useLoadingVisibility(root: HTMLElement | null, reduced: boolean) {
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
    const suspend = (loop: Animation) => {
      if (loop.effect?.getTiming().iterations !== Infinity) return resume(loop)
      if (loop.playbackRate === 0 || paused.has(loop)) return
      paused.set(loop, loop.playbackRate)
      loop.playbackRate = 0
      // The first intersection after a media change can precede WebKit's
      // animation start time. Keep that new sweep on its first frame.
      const t = loop.currentTime
      if (typeof t === 'number' && t < 0) loop.currentTime = 0
    }
    const timing = watchTiming(win, suspend)
    const update = (sweep: Sweep) => {
      for (const loop of sweep.loops) {
        if (sweep.visible && !doc.hidden) {
          timing.remove(loop)
          resume(loop)
        } else {
          timing.add(loop)
          suspend(loop)
        }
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

    const track = (part: Element, loop: Animation, target: string) => {
      if (known.get(part) === loop) return
      const node = anchor(part, target)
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
        timing.remove(loop)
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
    // Scan the initial tree once. Without AnimationEvent.animation a
    // streamed indicator only needs its own row, including pseudo-elements.
    const discover = (scope: Element) => {
      for (const loop of scope.getAnimations({ subtree: true })) {
        if (!('animationName' in loop)) continue
        const target = targets.get(String(loop.animationName))
        if (!target || loop.effect?.getTiming().iterations !== Infinity) continue
        const part = (loop.effect as KeyframeEffect | null)?.target
        if (part instanceof win.Element && part.matches(target)) track(part, loop, target)
      }
    }
    const start = (event: AnimationEvent) => {
      const target = targets.get(event.animationName)
      if (!target || !(event.target instanceof win.Element)) return
      const el = event.target
      if (!el.matches(target) || el.closest(theme) !== root) return
      // A streamed row can join hundreds of existing, paused loops. Use
      // the actual CSS animation, including ::after, without asking the
      // browser to flush and enumerate the entire theme for each insert.
      const loop = (event as AnimationEvent & { animation?: CSSAnimation | null }).animation
      if (loop?.animationName === event.animationName && (loop.effect as KeyframeEffect | null)?.target === el) {
        if (loop.effect?.getTiming().iterations === Infinity && loop.playState !== 'idle') track(el, loop, target)
      } else if (!known.has(el)) discover(anchor(el, target))
    }
    root.addEventListener('animationstart', start, true)
    if (root.querySelector(parts)) discover(root)
    return () => {
      root.removeEventListener('animationstart', start, true)
      doc.removeEventListener('visibilitychange', refresh)
      observer?.disconnect()
      sweeps.clear()
      timing.clear()
      for (const loop of paused.keys()) resume(loop)
    }
  }, [root, reduced])
}
