import { useLayoutEffect } from 'react'
import { observeLocalReflow } from './local-reflow.js'
import { observeTextReflow } from './text-reflow.js'

type Group = { breaks: number[]; targets: string; collection?: string; defaultOnly?: boolean; centered?: boolean }
const columnBreaks = [600, 1100]
const gallery: Group[] = [
  { breaks: [720], targets: '.eu-suite-header-inner > .eu-suite-libraries', centered: true },
  { breaks: [700, 720], targets: '.eu-reading-spread > :is(.eu-reading-proof,.eu-reading-controls)' },
  { breaks: [700, 720], targets: '.eu-suite-components' },
  { breaks: [600], targets: '.eu-suite-scenes, .eu-reading-spread' },
  { breaks: [720], targets: '.eu-suite-intro' },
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
const atMost = (width: number) => matchMedia('(max-width:' + width + 'px)')
const naturalColumns = (limits: MediaQueryList[]) => limits[0]?.matches ? 1 : limits[1]?.matches ? 2 : 3

// Set the natural grid before measuring the header, including first mount.
// A document-wide CSS breakpoint here causes Blink to recalculate styles
// for every gallery card on each reversal, even outside the viewport.
export function syncGalleryWidth(shell: HTMLElement, limits = columnBreaks.map(atMost)) {
  const columns = naturalColumns(limits)
  const count = columns < 3 ? String(columns) : undefined
  if (shell.dataset.euNarrowColumns === count) return
  if (count) shell.dataset.euNarrowColumns = count
  else shell.removeAttribute('data-eu-narrow-columns')
}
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
    // The album header still delegates its glass lens to the optical runtime.
    const layouts: Layout[] = (route === 'gallery' ? gallery : album)
      .filter(group => skin === 'default' || !group.defaultOnly).map(group => ({ ...group }))
    const cards = layouts.find(layout => layout.collection)
    const grid = cards?.collection ? root.querySelector<HTMLElement>(cards.collection) : null
    const main = grid?.closest<HTMLElement>('.eu-suite-main')
    const header = root.querySelector<HTMLElement>('.eu-suite-header')
    const blocked = () => media.matches || document.hidden || !!document.querySelector(dialog) ||
      !!root.querySelector(dragged) || getSelection()?.isCollapsed === false
    const text = !reduced ? observeTextReflow(root, blocked) : undefined
    const local = !reduced ? observeLocalReflow(root, blocked) : undefined
    const moves = new Map<HTMLElement, Move>()
    let width = innerWidth, frame = 0
    // Media queries keep the sampled and natural counts in agreement at
    // fractional zoom and with space reserved for a native scrollbar.
    const limits = cards ? columnBreaks.map(atMost) : []
    const reading = cards ? atMost(700) : null
    const columnCount = () => naturalColumns(limits)
    const readingStacked = () => reading?.matches ?? false
    const syncGrid = (size: number) => {
      if (!cards) return
      syncGalleryWidth(root, limits)
      if (!main) return
      const sample = main.dataset.euColumns
      if (!sample) return
      // Even with a frame pending, a hard jump must never apply a sample
      // from the other breakpoint to the first paint at the new size.
      const point = columnBreaks[sample.startsWith('wide-') ? 1 : 0]
      if (Math.abs(size - point) > neighborhood) main.removeAttribute('data-eu-columns')
    }
    syncGrid(width)
    const near = (group: Group, size: number) => group.breaks.some(point => Math.abs(size - point) <= neighborhood)
    const crossed = (group: Group, from: number, to: number) =>
      group.breaks.some(point => (from <= point) !== (to <= point))
    const cancel = (node: HTMLElement) => {
      moves.get(node)?.animation.cancel()
      node.removeAttribute('data-eu-repacking')
      moves.delete(node)
    }
    let lastScroll = scrollY
    let anchor: HTMLElement | undefined
    let stacked = readingStacked()
    let columns = columnCount(), releaseFrame = 0
    const invalidate = () => {
      cancelAnimationFrame(releaseFrame)
      main?.removeAttribute('data-eu-columns')
      main?.removeAttribute('data-eu-reading')
      text?.reset()
      local?.stop()
      stacked = readingStacked()
      if (cards) syncGalleryWidth(root, limits)
      columns = columnCount()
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
      const candidates = layouts.filter(group => (animate || group.collection || group.breaks.includes(700)) && near(group, width))
      if (document.hidden) {
        invalidate()
        return
      }
      cancelAnimationFrame(releaseFrame)
      const beforeStack = stacked
      const requestedStack = readingStacked()
      // Crossing this line moves the reading proof by a whole form height.
      // Apply the same reversal buffer as the card grid.
      const holdReading = main && !settled && Math.abs(width - 700) <= 6 &&
        Math.abs(previous - 700) <= neighborhood && requestedStack !== stacked
      if (!holdReading) stacked = requestedStack
      if (main && Math.abs(width - 700) <= neighborhood) {
        const flow = stacked ? 'stack' : 'split'
        if (main.dataset.euReading !== flow) main.dataset.euReading = flow
      } else main?.removeAttribute('data-eu-reading')
      const beforeColumns = columns
      const requested = columnCount()
      const sampled = cards?.sample && cards.sample.width === previous &&
        Math.abs(previous - width) <= 2 * neighborhood
      if (!sampled) anchor = undefined
      // A drag can alternate sides of a breakpoint every frame. Keep
      // CSS fluid, committing the new count once clear or at rest.
      if (holdReading || (!settled && sampled && requested !== columns && inBuffer(width))) {
        // A slow glass frame is not a pause. Require quiet render frames
        // as well as elapsed time before changing the retained layout.
        const start = performance.now()
        let quiet = 0
        const settle = () => {
          if (frame || innerWidth !== width) return
          if (++quiet >= 3 && performance.now() - start >= 96) review(false, true)
          else releaseFrame = requestAnimationFrame(settle)
        }
        releaseFrame = requestAnimationFrame(settle)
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
      const transfers: { node: HTMLElement; x: number; y: number; fromWidth?: number; toWidth?: number }[] = []
      // Gather geometry before any animation is written back to the DOM.
      for (const layout of layouts) {
        const before = layout.sample
        const adjacent = before?.width === previous && Math.abs(previous - width) <= 2 * neighborhood
        const crossing = !initial && animate && (layout === cards ? beforeColumns !== columns
          : layout.breaks.some(point => {
            if (point === 700) return beforeStack !== stacked
            if (point === 600) return beforeColumns !== columns
            return (previous <= point) !== (width <= point)
          }))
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
          const interrupted = layout.centered && crossing && moves.has(node)
          const liveWidth = interrupted ? node.getBoundingClientRect().width : undefined
          if (interrupted) cancel(node)
          const rect = node.getBoundingClientRect()
          const to = interrupted || (!dx && !dy) ? rect : new DOMRect(rect.x - dx, rect.y - dy, rect.width, rect.height)
          rects.set(node, to)
          if (!crossing || !before || !adjacent) {
            if (crossing) obsolete.add(node)
            continue
          }
          const from = before.rects.get(node)
          const priorY = (from?.top ?? 0) + before.scroll - (layout.collection ? lastScroll : scroll)
          obsolete.add(node)
          if (!from) continue
          const wasVisible = visible(from, priorY + dy, before.width, before.height)
          const nowVisible = visible(to, to.top, width, height)
          if (!nowVisible && (!wasVisible || Math.abs(priorY + dy - to.y) > height)) continue
          if (node.matches(':active') || node.closest(dragged) || node.querySelector(dragged) ||
              range?.intersectsNode(node) || node.getAnimations().some(a => a.id !== 'eu-responsive-reflow' && a.playState === 'running')) continue
          // Invert the actual layout change, including the unfinished part
          // of an interrupted transfer. For a card outside the viewport
          // only travel to/from the nearest edge, not through hidden rows.
          // The two header choices spread apart on the second row.
          // Match their common center and the width, not just the left edge.
          const x = from.x + dx - to.x + (layout.centered ? (from.width - to.width) / 2 : 0)
          const origin = wasVisible ? priorY + dy : Math.max(-to.height, Math.min(before.height, priorY + dy))
          const y = origin - to.y
          // Keep the surface and its right-aligned controls together. Width
          // resolves against the live track so subsequent drag ticks remain fluid.
          const fromWidth = layout.centered ? liveWidth ?? from.width
            : layout.collection && wasVisible ? (moves.has(node) ? rect.width : from.width) : undefined
          if (!fromWidth && Math.hypot(x, y) < 1) continue
          transfers.push({ node, x, y, fromWidth, toWidth: layout.centered ? to.width : undefined })
        }
        layout.sample = { width, height, scroll, rects }
      }
      lastScroll = scroll
      for (const node of obsolete) cancel(node)
      for (const { node, x, y, fromWidth, toWidth } of transfers) {
        const frames: PropertyIndexedKeyframes = { translate: [`${x}px ${y}px`, '0px 0px'] }
        if (fromWidth) {
          node.setAttribute('data-eu-repacking', '')
          frames.width = [fromWidth + 'px', toWidth && width > 720 ? toWidth + 'px' : '100%']
        }
        const animation = node.animate(frames,
          { duration: node.hasAttribute('data-component') ? 245 : 190, easing: 'cubic-bezier(.22,.66,.28,1)' })
        animation.id = 'eu-responsive-reflow'
        moves.set(node, { animation, x, y })
        animation.onfinish = animation.oncancel = () => { if (moves.get(node)?.animation === animation) cancel(node) }
      }
    }

    const resize = () => {
      const next = innerWidth
      syncGrid(next)
      if (frame || (next === width && columns === columnCount() && stacked === readingStacked())) return
      // Outside the sampled neighborhoods, a hard jump goes straight to CSS.
      if (!moves.size && !layouts.some(layout => near(layout, next))) {
        cancelAnimationFrame(releaseFrame)
        main?.removeAttribute('data-eu-columns')
        main?.removeAttribute('data-eu-reading')
        stacked = readingStacked()
        columns = columnCount()
        width = next
        anchor = undefined
        for (const layout of layouts) layout.sample = undefined
        return
      }
      // WebKit can paint a new grid before an animation frame requested
      // from resize. Transfer discrete crossings in this resize delivery.
      if ((main && (next <= 720) !== (width <= 720)) ||
          (cards?.sample && columnCount() !== columns && !inBuffer(next)) ||
          (main && readingStacked() !== stacked && Math.abs(next - 700) > 6)) {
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
      text?.stop()
      local?.stop()
      if (!(event.target instanceof Element)) return
      for (const node of moves.keys()) if (node.contains(event.target)) cancel(node)
    }
    root.addEventListener('pointerdown', interrupt, true)
    root.addEventListener('keydown', interrupt, true)
    addEventListener('scroll', rememberScroll, { passive: true })
    addEventListener('resize', resize, { passive: true })
    reading?.addEventListener('change', resize)
    for (const query of limits) query.addEventListener('change', resize)
    media.addEventListener('change', invalidate)
    document.addEventListener('visibilitychange', invalidate)
    return () => {
      reading?.removeEventListener('change', resize)
      for (const query of limits) query.removeEventListener('change', resize)
      root.removeEventListener('pointerdown', interrupt, true)
      root.removeEventListener('keydown', interrupt, true)
      removeEventListener('scroll', rememberScroll)
      removeEventListener('resize', resize)
      media.removeEventListener('change', invalidate)
      document.removeEventListener('visibilitychange', invalidate)
      text?.dispose()
      local?.dispose()
      cancelAnimationFrame(frame)
      for (const layout of layouts) layout.observer?.disconnect()
      invalidate()
    }
  }, [root, route, reduced, skin])
}
