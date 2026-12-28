import { useLayoutEffect, useRef, useState, type CSSProperties } from 'react'
import type { LibraryStyle } from './cards.js'
import type { ShowcaseItem } from './types.js'

const travel = { duration: 160, easing: 'ease-out' }
const empty = new Map<string, CSSProperties>()
const key = (node: HTMLElement) => node.dataset.component ?? node.dataset.filterExit ?? 'empty'
const overlap = (a: DOMRect, b: DOMRect) => a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top
const path = (a: DOMRect, b: DOMRect) => {
  const left = Math.min(a.left, b.left), top = Math.min(a.top, b.top)
  return new DOMRect(left, top, Math.max(a.right, b.right) - left, Math.max(a.bottom, b.bottom) - top)
}

export function useFilterMotion(visible: ShowcaseItem[], library: LibraryStyle, reduced: boolean) {
  const grid = useRef<HTMLDivElement>(null)
  const painted = useRef<Map<string, { rect: DOMRect; strength: number }> | null>(null)
  const [exits, setExits] = useState(empty)
  const order = visible.map(item => item.id).join(' ')

  function capture(next: ShowcaseItem[]) {
    const host = grid.current
    if (!host?.animate || reduced || next.map(item => item.id).join(' ') === order) return
    const bounds = host.getBoundingClientRect()
    const remaining = new Set(next.map(item => item.id))
    const before = new Map<string, { rect: DOMRect; strength: number }>()
    const departing = new Map<string, CSSProperties>()
    for (const node of host.children as HTMLCollectionOf<HTMLElement>) {
      const id = key(node), rect = node.getBoundingClientRect()
      const fading = node.hasAttribute('data-filter-exit') || node.hasAttribute('data-filter-reveal')
      const strength = fading ? Number(getComputedStyle(node).getPropertyValue('--eu-gallery-card-strength')) : 1
      before.set(id, { rect, strength })
      // Keep only departing cards that can actually be seen. They keep their
      // original DOM and lose hit testing, focus and semantics immediately.
      if (id !== 'empty' && !remaining.has(id) && rect.bottom > 0 && rect.top < innerHeight) {
        departing.set(id, { position: 'absolute', left: rect.left - bounds.left, top: rect.top - bounds.top,
          width: rect.width, height: rect.height, pointerEvents: 'none' })
      }
    }
    painted.current = before
    setExits(departing.size ? departing : empty)
  }

  useLayoutEffect(() => {
    const before = painted.current
    painted.current = null
    const host = grid.current
    if (!before || reduced || !host) { setExits(empty); return }
    const top = Math.max(0, host.closest('.eu-suite-shell')?.querySelector('.eu-suite-header')?.getBoundingClientRect().bottom ?? 0)
    const width = document.documentElement.clientWidth
    const inView = (r: DOMRect) => r.bottom > top && r.top < innerHeight && r.right > 0 && r.left < width
    const slots = Array.from(host.children as HTMLCollectionOf<HTMLElement>, node => ({ node, rect: node.getBoundingClientRect() }))
    const active = slots.filter(({ node }) => !node.hasAttribute('data-filter-exit'))
    const sectionEnd = host.parentElement!.getBoundingClientRect().bottom
    const animations: Animation[] = []
    const leaving: Animation[] = []
    const revealing: HTMLElement[] = []
    let current = true
    for (const { node, rect } of slots) {
      const prior = before.get(key(node)), old = prior?.rect
      const strength = prior?.strength ?? 1
      if (node.hasAttribute('data-filter-exit')) {
        // Never leave a ghost over a newly occupied lane, the empty panel or the footer.
        if (!inView(rect) || rect.bottom > sectionEnd || active.some(slot => overlap(rect, slot.rect))) {
          node.style.visibility = 'hidden'
          continue
        }
        const animation = node.animate([{ '--eu-gallery-card-strength': strength }, { '--eu-gallery-card-strength': 0 }], {
          duration: 130, easing: 'ease-in', fill: 'forwards',
        })
        animations.push(animation)
        leaving.push(animation)
        continue
      }
      node.style.removeProperty('visibility')
      if (!inView(rect)) continue
      // A quick clear can return an exiting card to exactly the same slot.
      // Resume its painted strength even when no position change is needed.
      if (strength < 1) {
        node.setAttribute('data-filter-reveal', '')
        const resume = node.animate([{ '--eu-gallery-card-strength': strength }, { '--eu-gallery-card-strength': 1 }], {
          duration: 130, easing: 'ease-out',
        })
        resume.onfinish = resume.oncancel = () => { if (current) node.removeAttribute('data-filter-reveal') }
        revealing.push(node)
        animations.push(resume)
      }
      let dx = 0, dy = 6
      if (old) {
        dx = old.left - rect.left; dy = old.top - rect.top
        const distance = Math.hypot(dx, dy)
        if (distance < 1) continue
        const nearby = inView(old) && old.top >= top && rect.top >= top &&
          Math.abs(dx) <= width / 2 && Math.abs(dy) <= (innerHeight - top) / 2
        const corridor = path(old, rect)
        if (!nearby || active.some(slot => slot.node !== node && overlap(corridor, slot.rect))) {
          const limit = Math.min(1, 16 / distance)
          dx *= limit; dy *= limit
        }
      }
      // Glass uses the host transform for pointer physics. Its portals live in
      // the stable scene host; compositor translation can settle independently.
      const frames = library === 'glass' ? [{ transform: 'translate(' + dx + 'px,' + dy + 'px)' }, { transform: 'none' }]
        : [{ translate: dx + 'px ' + dy + 'px' }, { translate: 'none' }]
      animations.push(node.animate(frames, travel))
    }
    void Promise.allSettled(leaving.map(animation => animation.finished)).then(() => { if (current) setExits(empty) })
    return () => {
      current = false
      for (const animation of animations) animation.cancel()
      for (const node of revealing) node.removeAttribute('data-filter-reveal')
    }
  }, [order, library, reduced])
  return { grid, exits, capture }
}
