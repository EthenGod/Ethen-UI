// Each scope owns the positions of its controls, relative to its own
// moving origin. Do not animate a control and its wrapper twice.
const groups = [
  ['.eu-suite-card', [
    '.eu-suite-stage > :not(.eu-lg-stage)', '.eu-lg-content > *',
  ].join(',')],
  ['.eu-show-foundation, .eu-lg-button-stack, .eu-show-navigation, .eu-show-skeleton',
    '.eu-show-button-line > *, .eu-lg-button-stack > div > *, .eu-show-navigation small > *, .eu-show-skeleton-actions > *'],
  ['.eu-reading-controls', '.eu-reading-actions > button'],
  ['.eu-suite-toolbar', '.eu-suite-search-wrap'],
  ['.eu-suite-footer, .eu-proof-footer', ':scope > *'],
] as const

type Position = { x: number; y: number }
type Scope = { selector: string; width: number; viewport: number; children: Map<HTMLElement, Position> }

export function observeLocalReflow(root: HTMLElement, blocked: () => boolean) {
  if (typeof ResizeObserver === 'undefined' || !root.animate) return
  const scopes = new Map<HTMLElement, Scope>()
  const moves = new Map<HTMLElement, Animation>()
  function stop() {
    for (const animation of moves.values()) animation.cancel()
    moves.clear()
  }
  const observer = new ResizeObserver(entries => {
    const disabled = blocked()
    if (disabled) stop()
    const transfers: Array<Position & { node: HTMLElement; duration: number }> = []
    for (const entry of entries) {
      const container = entry.target as HTMLElement
      const scope = scopes.get(container)
      if (!scope) continue
      const frame = container.getBoundingClientRect()
      const previous = scope.children
      const delta = Math.abs(scope.width - frame.width)
      const resizing = scope.viewport !== innerWidth ||
        !!container.closest('[data-eu-repacking]') || delta > 48
      scope.width = frame.width
      scope.viewport = innerWidth
      scope.children = new Map()
      if (disabled || !frame.width) continue
      // A scroll into view need not trigger another resize. Retain small
      // controls' local positions even before their first visible crossing.
      const visible = frame.bottom > 0 && frame.top < innerHeight
      for (const node of container.querySelectorAll<HTMLElement>(scope.selector)) {
        const rect = node.getBoundingClientRect()
        if (!rect.width) continue
        const active = moves.get(node)
        const [dx, dy] = active ? getComputedStyle(node).translate.split(' ').map(parseFloat) : []
        const x = rect.left - frame.left, y = rect.top - frame.top
        const to = { x: x - (dx || 0), y: y - (dy || 0) }
        scope.children.set(node, to)
        const from = previous.get(node)
        if (!visible || !resizing || !from || node.matches(':active') || container.closest('[data-filter-exit],[data-filter-reveal]')) continue
        // Continuous flex sizing already tracks the user's hand. Animate
        // the discrete steps (row wraps and jumps between column widths).
        if (Math.abs(from.y - to.y) < 3 && Math.abs(from.x - to.x) < Math.max(5, delta + 2)) continue
        const duration = container.closest('.eu-suite-card') ? 155 : 190
        transfers.push({ node, x: from.x - to.x + (dx || 0), y: from.y - to.y + (dy || 0), duration })
      }
    }
    for (const { node, x, y, duration } of transfers) {
      moves.get(node)?.cancel()
      const animation = node.animate({ translate: [x + 'px ' + y + 'px', '0px 0px'] },
        { duration, easing: 'cubic-bezier(.22,.66,.28,1)' })
      animation.id = 'eu-responsive-control'
      moves.set(node, animation)
      animation.onfinish = animation.oncancel = () => { if (moves.get(node) === animation) moves.delete(node) }
    }
  })
  function refresh() {
    for (const node of scopes.keys()) if (!root.contains(node)) {
      observer.unobserve(node)
      scopes.delete(node)
    }
    for (const [selector, children] of groups) {
      for (const node of root.querySelectorAll<HTMLElement>(selector)) {
        if (scopes.has(node)) continue
        scopes.set(node, { selector: children, width: 0, viewport: innerWidth, children: new Map() })
        observer.observe(node)
      }
    }
  }
  refresh()
  const grid = root.querySelector('.eu-suite-grid')
  const membership = new MutationObserver(refresh)
  if (grid) membership.observe(grid, { childList: true })
  return { stop, dispose() { membership.disconnect(); observer.disconnect(); stop() } }
}
