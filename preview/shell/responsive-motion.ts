import { useLayoutEffect } from 'react'

type Group = { breaks: number[]; targets: string; collection?: string; defaultOnly?: boolean }
const gallery: Group[] = [
  { breaks: [720], targets: '.eu-suite-header-inner > .eu-suite-libraries', defaultOnly: true },
  { breaks: [700], targets: '.eu-reading-spread > .eu-reading-proof' },
  { breaks: [600, 1100], targets: '.eu-suite-grid > [data-component]', collection: '.eu-suite-grid' },
]
const album: Group[] = [
  { breaks: [720], targets: '.eu-proof-header-surface > nav', defaultOnly: true },
  { breaks: [720], targets: '.eu-proof-spread > .eu-proof-figure' },
]
const dragged = '[data-dk-glass-contact], [data-dk-glass-dragging], .is-scrubbing'
const dialog = 'dialog[open], [role=dialog]:not([aria-hidden=true])'
const neighborhood = 36
const visible = (rect: DOMRect, y: number, width: number, height: number) =>
  rect.right > 0 && rect.left < width && y + rect.height > 0 && y < height

type Snapshot = { width: number; height: number; scroll: number; rects: Map<HTMLElement, DOMRect> }
type Move = { animation: Animation; x: number; y: number }
type Layout = Group & { nodes?: HTMLElement[]; sample?: Snapshot; observer?: MutationObserver }

/** CSS owns dimensions. Transfer only adjacent, sampled breakpoint layouts. */
export function useResponsiveMotion(root: HTMLElement | null, route: 'gallery' | 'album',
  reduced: boolean, skin: string | null) {
  useLayoutEffect(() => {
    if (!root?.animate || !root.getAnimations || reduced || skin === null) return
    const media = matchMedia('(prefers-reduced-motion: reduce)')
    // The glass segmented track resizes its lens in live layout. Translating the
    // full sticky nav re-rasterizes that nested optic during the next resize.
    const layouts: Layout[] = (route === 'gallery' ? gallery : album)
      .filter(group => skin === 'default' || !group.defaultOnly).map(group => ({ ...group }))
    const moves = new Map<HTMLElement, Move>()
    let width = innerWidth, lastHeight = innerHeight, frame = 0
    const near = (group: Group, size: number) => group.breaks.some(point => Math.abs(size - point) <= neighborhood)
    const crossed = (group: Group, from: number, to: number) =>
      group.breaks.some(point => (from <= point) !== (to <= point))
    const cancel = (node: HTMLElement) => {
      moves.get(node)?.animation.cancel()
      moves.delete(node)
    }
    const invalidate = () => {
      for (const node of moves.keys()) cancel(node)
      for (const layout of layouts) layout.sample = undefined
    }

    const targets = (layout: Layout) => {
      if (layout.nodes) return layout.nodes
      if (layout.collection && !layout.observer) {
        const container = root.querySelector(layout.collection)
        if (!container) return []
        // Only direct card membership invalidates the cached collection.
        layout.observer = new MutationObserver(records => {
          if (!records.some(record => record.type === 'childList' ? record.target === container
            : (record.target as HTMLElement).parentElement === container)) return
          for (const node of layout.nodes ?? []) if (!container.contains(node) || !node.hasAttribute('data-component')) cancel(node)
          layout.nodes = undefined
          layout.sample = undefined
        })
        layout.observer.observe(container, { childList: true, attributes: true, subtree: true, attributeFilter: ['data-component'] })
      }
      return layout.nodes = [...root.querySelectorAll<HTMLElement>(layout.targets)]
    }
    const offset = (node: HTMLElement): [number, number] => {
      const move = moves.get(node)
      const progress = move && move.animation.effect?.getComputedTiming().progress
      return move && progress != null ? [move.x * (1 - progress), move.y * (1 - progress)] : [0, 0]
    }

    const review = (initial: boolean) => {
      const previous = width
      width = innerWidth
      lastHeight = innerHeight
      if (!initial && width === previous) return
      const candidates = layouts.filter(group => near(group, width))
      if (media.matches || document.hidden) {
        invalidate()
        return
      }
      if (!candidates.length) {
        for (const layout of layouts) {
          layout.sample = undefined
          if (crossed(layout, previous, width)) for (const node of layout.nodes ?? []) cancel(node)
        }
        return
      }
      if (document.querySelector(dialog)) {
        invalidate()
        return
      }

      const height = lastHeight, scroll = scrollY
      const selection = getSelection()
      const range = selection && !selection.isCollapsed && selection.rangeCount ? selection.getRangeAt(0) : null
      const obsolete = new Set<HTMLElement>()
      const transfers: { node: HTMLElement; x: number; y: number }[] = []
      // Gather geometry before any animation is written back to the DOM.
      for (const layout of layouts) {
        const before = layout.sample
        const adjacent = before?.width === previous && Math.abs(previous - width) <= 2 * neighborhood
        const crossing = !initial && crossed(layout, previous, width)
        if (!candidates.includes(layout)) {
          layout.sample = undefined
          if (crossing) for (const node of layout.nodes ?? []) obsolete.add(node)
          continue
        }
        const rects = new Map<HTMLElement, DOMRect>()
        for (const node of targets(layout)) {
          const [dx, dy] = offset(node)
          const rect = node.getBoundingClientRect()
          const to = new DOMRect(rect.x - dx, rect.y - dy, rect.width, rect.height)
          rects.set(node, to)
          if (!crossing || !before || !adjacent) {
            if (crossing) obsolete.add(node)
            continue
          }
          const from = before.rects.get(node)
          const priorY = (from?.top ?? 0) + before.scroll - scroll
          obsolete.add(node)
          if (!from || !visible(from, priorY, before.width, before.height) || !visible(to, to.top, width, height) ||
              node.matches(':active') || node.closest(dragged) || node.querySelector(dragged) ||
              range?.intersectsNode(node) || node.getAnimations().some(a => a.id !== 'eu-responsive-reflow' && a.playState === 'running')) continue
          const x = from.x + dx - to.x, y = priorY + dy - to.y
          const distance = Math.hypot(x, y)
          if (distance < 2) continue
          const limit = Math.min(1, 56 / distance)
          const horizontal = Math.max(Math.min(0, -to.left), Math.min(x * limit, Math.max(0, width - to.right)))
          transfers.push({ node, x: horizontal, y: y * limit })
        }
        layout.sample = { width, height, scroll, rects }
      }
      for (const node of obsolete) cancel(node)
      for (const { node, x, y } of transfers) {
        const animation = node.animate({ translate: [`${x}px ${y}px`, '0px 0px'] },
          { duration: 190, easing: 'cubic-bezier(.2,.7,.24,1)' })
        animation.id = 'eu-responsive-reflow'
        moves.set(node, { animation, x, y })
        animation.onfinish = () => { if (moves.get(node)?.animation === animation) moves.delete(node) }
      }
    }

    const resize = () => {
      if (frame) return
      const next = innerWidth
      if (next === width) {
        const height = innerHeight
        if (height !== lastHeight) {
          lastHeight = height
          for (const layout of layouts) layout.sample = undefined
        }
        return
      }
      // Outside the sampled neighborhoods, a hard jump goes straight to CSS.
      if (!moves.size && !layouts.some(layout => near(layout, next))) {
        width = next
        lastHeight = innerHeight
        for (const layout of layouts) layout.sample = undefined
        return
      }
      frame = requestAnimationFrame(() => { frame = 0; review(false) })
    }
    if (layouts.some(layout => near(layout, width))) {
      frame = requestAnimationFrame(() => { frame = 0; review(true) })
    }
    addEventListener('resize', resize, { passive: true })
    media.addEventListener('change', invalidate)
    document.addEventListener('visibilitychange', invalidate)
    return () => {
      removeEventListener('resize', resize)
      media.removeEventListener('change', invalidate)
      document.removeEventListener('visibilitychange', invalidate)
      cancelAnimationFrame(frame)
      for (const layout of layouts) layout.observer?.disconnect()
      invalidate()
    }
  }, [root, route, reduced, skin])
}
