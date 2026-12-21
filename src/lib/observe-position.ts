/** Watch for a resting box to move without polling layout on pointer moves.
 * A transformed box can report 0.9999996 even when fully inside its margin.
 * Lower crossings also catch a box partly clipped by an ancestor. */
export function observePosition(node: HTMLElement, box: DOMRectReadOnly,
  moved: (next: DOMRectReadOnly, current: IntersectionObserver) => void) {
  const Observer = node.ownerDocument.defaultView?.IntersectionObserver
  if (!Observer) return
  const root = node.ownerDocument.documentElement
  // A temporarily hidden control needs a notification when it returns.
  const rootMargin = !box.width || !box.height ? '0px' :
    [box.top, root.clientWidth - box.right, root.clientHeight - box.bottom, box.left]
      .map(distance => (1 - Math.floor(distance)) + 'px').join(' ')
  const observer = new Observer((entries, current) => {
    const next = entries[entries.length - 1].boundingClientRect
    if (!node.isConnected || Math.abs(box.left - next.left) > .5 || Math.abs(box.top - next.top) > .5 ||
        Math.abs(box.width - next.width) > .5 || Math.abs(box.height - next.height) > .5) {
      moved(next, current)
    }
  }, { rootMargin, threshold: [0, .5, .999] })
  observer.observe(node)
  return observer
}
