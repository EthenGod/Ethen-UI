import { useLayoutEffect } from 'react'

type Group = { breaks: number[]; targets: string; collection?: string; defaultOnly?: boolean }
const columnBreaks = [600, 1100]
const gallery: Group[] = [
  { breaks: [720], targets: '.eu-suite-header-inner > .eu-suite-libraries', defaultOnly: true },
  { breaks: [700, 720], targets: '.eu-reading-spread > :is(.eu-reading-proof,.eu-reading-controls)' },
  { breaks: [700, 720], targets: '.eu-suite-toolbar' },
  { breaks: columnBreaks, targets: '.eu-suite-grid > [data-component]', collection: '.eu-suite-grid' },
]
const album: Group[] = [
  { breaks: [720], targets: '.eu-proof-header-surface > nav', defaultOnly: true },
  { breaks: [720], targets: '.eu-proof-spread > .eu-proof-figure' },
]
const dragged = '[data-dk-glass-contact], [data-dk-glass-dragging], .is-scrubbing'
const dialog = 'dialog[open], [role=dialog]:not([aria-hidden=true])'
const neighborhood = 52
const inBuffer = (width: number) => columnBreaks.some(point => Math.abs(width - point) <= 6)
const columnCount = (width: number) => 1 + columnBreaks.filter(point => width > point).length
const visible = (rect: DOMRect, y: number, width: number, height: number) =>
  rect.right > 0 && rect.left < width && y + rect.height > 0 && y < height

type Snapshot = { width: number; height: number; scroll: number; rects: Map<HTMLElement, DOMRect> }
type Move = { animation: Animation; x: number; y: number }
type Layout = Group & { nodes?: HTMLElement[]; sample?: Snapshot; observer?: MutationObserver }

/** CSS owns dimensions. Transfer only adjacent, sampled breakpoint layouts. */
export function useResponsiveMotion(root: HTMLElement | null, route: 'gallery' | 'album',
  reduced: boolean, skin: string | null) {
  useLayoutEffect(() => {
    if (!root || skin === null) return
    const media = matchMedia('(prefers-reduced-motion: reduce)')
    // The glass segmented track resizes its lens in live layout. Translating the
    // full sticky nav re-rasterizes that nested optic during the next resize.
    const layouts: Layout[] = (route === 'gallery' ? gallery : album)
      .filter(group => skin === 'default' || !group.defaultOnly).map(group => ({ ...group }))
    const cards = layouts.find(layout => layout.collection)
    const grid = cards?.collection ? root.querySelector<HTMLElement>(cards.collection) : null
    const main = grid?.closest<HTMLElement>('.eu-suite-main')
    const header = root.querySelector<HTMLElement>('.eu-suite-header')
    const moves = new Map<HTMLElement, Move>()
    let width = innerWidth, frame = 0
    const near = (group: Group, size: number) => group.breaks.some(point => Math.abs(size - point) <= neighborhood)
    const crossed = (group: Group, from: number, to: number) =>
      group.breaks.some(point => (from <= point) !== (to <= point))
    const cancel = (node: HTMLElement) => {
      moves.get(node)?.animation.cancel()
      moves.delete(node)
    }
    let lastScroll = scrollY
    let anchor: HTMLElement | undefined
    let columns = columnCount(width), releaseTimer = 0
    const invalidate = () => {
      clearTimeout(releaseTimer)
      main?.removeAttribute('data-eu-columns')
      columns = columnCount(innerWidth)
      anchor = undefined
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
          anchor = undefined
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

    // Use the focused card, otherwise the first readable row below the
    // sticky header. Browser anchoring may have followed a different column.
    function retainRow(sample: Snapshot) {
      if (!lastScroll || !header) return
      // A sticky box can report the scroll correction itself as part of
      // its bottom edge during WebKit layout. Its height is stable.
      const edge = header.offsetHeight
      let first: HTMLElement | undefined
      let focused: HTMLElement | undefined
      let retained = false
      for (const [node, rect] of sample.rects) {
        const top = rect.top + sample.scroll - lastScroll
        if (top + rect.height <= edge || top >= sample.height) continue
        if (node.contains(document.activeElement)) focused = node
        if (node === anchor) retained = true
        if (!first && top >= edge - rect.height * .45 && top < edge + 160) first = node
      }
      anchor = focused ?? (retained ? anchor : first)
      if (!anchor) return
      const old = sample.rects.get(anchor)!
      const [, dy] = offset(anchor)
      const shift = anchor.getBoundingClientRect().top - dy - (old.top + sample.scroll - lastScroll)
      if (Math.abs(shift) >= 2) window.scrollBy({ top: Math.round(shift), behavior: 'instant' })
    }

    const review = (initial: boolean, settled = false) => {
      const previous = width
      width = innerWidth
      const animate = !reduced && !media.matches && !!root.animate && !!root.getAnimations
      const candidates = layouts.filter(group => (animate || group.collection) && near(group, width))
      if (document.hidden) {
        invalidate()
        return
      }
      clearTimeout(releaseTimer)
      const beforeColumns = columns
      const requested = columnCount(width)
      const sampled = cards?.sample && cards.sample.width === previous &&
        Math.abs(previous - width) <= 2 * neighborhood
      if (!sampled) anchor = undefined
      // A drag can alternate sides of a breakpoint every frame. Keep
      // CSS fluid, committing the new count once clear or at rest.
      if (!settled && sampled && requested !== columns && inBuffer(width)) {
        releaseTimer = window.setTimeout(() => review(false, true), 96)
      } else columns = requested
      if (main && cards && candidates.includes(cards)) {
        // Never carry the two-column sample across an unsampled jump
        // from one breakpoint neighbourhood to the other.
        const sample = width >= columnBreaks[1] - neighborhood ? 'wide-' + columns : String(columns)
        if (main.dataset.euColumns !== sample) main.dataset.euColumns = sample
      } else {
        main?.removeAttribute('data-eu-columns')
        anchor = undefined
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

      const height = innerHeight
      const selection = getSelection()
      const range = selection && !selection.isCollapsed && selection.rangeCount ? selection.getRangeAt(0) : null
      const snapshot = cards?.sample
      if (cards && grid && snapshot && sampled && candidates.includes(cards) &&
          (columns !== beforeColumns || columns !== requested || crossed(cards, previous, width))) {
        if (!range && !grid.querySelector(dragged + ',:active,[data-filter-exit],[data-filter-reveal]')) retainRow(snapshot)
      }
      const scroll = scrollY
      const obsolete = new Set<HTMLElement>()
      const transfers: { node: HTMLElement; x: number; y: number }[] = []
      // Gather geometry before any animation is written back to the DOM.
      for (const layout of layouts) {
        const before = layout.sample
        const adjacent = before?.width === previous && Math.abs(previous - width) <= 2 * neighborhood
        const crossing = !initial && animate && (layout === cards ? beforeColumns !== columns
          : crossed(layout, previous, width))
        if (!candidates.includes(layout)) {
          layout.sample = undefined
          if (crossing) for (const node of layout.nodes ?? []) obsolete.add(node)
          continue
        }
        if (!crossing && layout.collection && grid) {
          const bounds = grid.getBoundingClientRect()
          if (bounds.top >= height || bounds.bottom <= 0) {
            layout.sample = undefined
            continue
          }
        }
        const rects = new Map<HTMLElement, DOMRect>()
        for (const node of targets(layout)) {
          const [dx, dy] = offset(node)
          const rect = node.getBoundingClientRect()
          const to = !dx && !dy ? rect : new DOMRect(rect.x - dx, rect.y - dy, rect.width, rect.height)
          rects.set(node, to)
          if (!crossing || !before || !adjacent) {
            if (crossing) obsolete.add(node)
            continue
          }
          const from = before.rects.get(node)
          const priorY = (from?.top ?? 0) + before.scroll - (layout.collection ? lastScroll : scroll)
          obsolete.add(node)
          if (!from || !visible(from, priorY, before.width, before.height) || !visible(to, to.top, width, height) ||
              node.matches(':active') || node.closest(dragged) || node.querySelector(dragged) ||
              range?.intersectsNode(node) || node.getAnimations().some(a => a.id !== 'eu-responsive-reflow' && a.playState === 'running')) continue
          // Follow the centre of a resizing card, including the first
          // column whose left edge may not move at all. Keep adjacent
          // controls apart and never stretch their text or glass.
          const x = from.x + dx - to.x + (layout.collection ? (from.width - to.width) / 2 : 0)
          const y = priorY + dy - to.y
          const distance = Math.hypot(x, y)
          if (distance < 2) continue
          const limit = Math.min(1, (layout.collection ? 10 : 28) / distance)
          const horizontal = Math.max(Math.min(0, -to.left), Math.min(x * limit, Math.max(0, width - to.right)))
          transfers.push({ node, x: horizontal, y: y * limit })
        }
        layout.sample = { width, height, scroll, rects }
      }
      lastScroll = scroll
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
      if (next === width) return
      // Outside the sampled neighborhoods, a hard jump goes straight to CSS.
      if (!moves.size && !layouts.some(layout => near(layout, next))) {
        clearTimeout(releaseTimer)
        main?.removeAttribute('data-eu-columns')
        columns = columnCount(next)
        width = next
        anchor = undefined
        for (const layout of layouts) layout.sample = undefined
        return
      }
      // WebKit can paint a new grid before an animation frame requested
      // from resize. Apply just the column crossing in this resize delivery.
      if (cards?.sample && columnCount(next) !== columns && !inBuffer(next)) {
        review(false)
      } else frame = requestAnimationFrame(() => { frame = 0; review(false) })
    }
    if (layouts.some(layout => near(layout, width))) {
      frame = requestAnimationFrame(() => { frame = 0; review(true) })
    }
    const rememberScroll = () => {
      if (frame || width !== innerWidth) return
      if (Math.abs(lastScroll - scrollY) > 1) anchor = undefined
      lastScroll = scrollY
    }
    const interrupt = (event: Event) => {
      if (!(event.target instanceof Element)) return
      for (const node of moves.keys()) if (node.contains(event.target)) cancel(node)
    }
    root.addEventListener('pointerdown', interrupt, true)
    root.addEventListener('keydown', interrupt, true)
    addEventListener('scroll', rememberScroll, { passive: true })
    addEventListener('resize', resize, { passive: true })
    media.addEventListener('change', invalidate)
    document.addEventListener('visibilitychange', invalidate)
    return () => {
      root.removeEventListener('pointerdown', interrupt, true)
      root.removeEventListener('keydown', interrupt, true)
      removeEventListener('scroll', rememberScroll)
      removeEventListener('resize', resize)
      media.removeEventListener('change', invalidate)
      document.removeEventListener('visibilitychange', invalidate)
      cancelAnimationFrame(frame)
      for (const layout of layouts) layout.observer?.disconnect()
      invalidate()
    }
  }, [root, route, reduced, skin])
}
