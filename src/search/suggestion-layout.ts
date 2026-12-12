type Bounds = Pick<DOMRectReadOnly, 'left' | 'right' | 'top' | 'bottom'>

const gutter = 12
const padding = 10

/** The panel is a child of the field. Work in viewport pixels until the
 * last step so a scaled column doesn't apply the same offset twice. */
export function placeSuggestions(menu: HTMLElement, list: HTMLElement, field: DOMRectReadOnly,
  results: DOMRectReadOnly | undefined, view: Bounds) {
  const css = getComputedStyle(menu)
  let box = menu.getBoundingClientRect()
  const scale = box.width / parseFloat(css.width) || 1
  const gap = parseFloat(css.getPropertyValue('--eu-suggestion-gap')) * scale
  const max = parseFloat(css.getPropertyValue('--eu-suggestion-max')) * scale
  function set(property: string, value: number) {
    const before = parseFloat(menu.style.getPropertyValue(property))
    if (Math.abs(before - value) < .1) return false
    menu.style.setProperty(property, value + 'px')
    return true
  }
  const left = view.left + gutter, right = view.right - gutter
  if (set('--eu-suggestion-limit', Math.max(1, (right - left) / scale))) box = menu.getBoundingClientRect()
  const rtl = css.direction === 'rtl'
  const end = rtl ? field.left : field.right - box.width
  const target = Math.max(left, Math.min(end, right - box.width))
  const below = view.bottom - field.bottom - gap - padding
  const above = field.top - view.top - gap - padding
  // Count rows hidden inside a previously clipped scrollport. A short list
  // can stay below, but it must still flip when more results arrive.
  const top = results ? results.bottom <= field.top
    : above > below && max > below && box.height + (list.scrollHeight - list.clientHeight) * scale > below
  const side = top ? 'top' : 'bottom'
  const flipped = menu.dataset.side !== side
  if (flipped) menu.dataset.side = side
  const resized = set('--eu-suggestion-room', Math.max(0, top ? above : Math.min(max, below)) / scale)
  const shifted = set('--eu-suggestion-inset', (target - end) / (rtl ? scale : -scale))
  return flipped || resized || shifted ? menu.getBoundingClientRect() : box
}

/** An inserted sibling can move a region without resizing it or scrolling.
 * Watch its resting box and reuse the veil's frame during movement. */
export function watchPosition(node: HTMLElement, queue: () => void) {
  const root = node.ownerDocument.documentElement
  const Observer = node.ownerDocument.defaultView?.IntersectionObserver
  let watch: IntersectionObserver | undefined
  let last: DOMRectReadOnly | undefined
  function disconnect() {
    watch?.disconnect()
    watch = undefined
  }
  function track(box: DOMRectReadOnly) {
    if (!Observer) return
    const changed = (other: DOMRectReadOnly) => Math.abs(box.top - other.top) > .5 || Math.abs(box.left - other.left) > .5
    const moving = last && changed(last)
    if (last && (moving || last.width !== box.width || last.height !== box.height)) disconnect()
    last = box
    if (moving) { queue(); return }
    if (watch || !box.width || !box.height) return
    const rootMargin = [box.top, root.clientWidth - box.right, root.clientHeight - box.bottom, box.left]
      .map(distance => (1 - Math.floor(distance)) + 'px').join(' ')
    watch = new Observer(([entry], current) => {
      if (watch === current && changed(entry.boundingClientRect)) { disconnect(); queue() }
    }, { rootMargin, threshold: 1 })
    watch.observe(node)
  }
  function measure() {
    const box = node.getBoundingClientRect()
    track(box)
    return box
  }
  return { measure, disconnect }
}
