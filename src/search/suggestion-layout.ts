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

/** Listen only while the search is active. A resized sibling or a transformed
 * column can move the input without resizing the input itself. */
export function watchSuggestionLayout(field: HTMLElement, menu: HTMLElement | null, list: HTMLElement | null,
  results: HTMLElement | null | undefined, queue: () => void) {
  const doc = field.ownerDocument
  const fallback = !doc.defaultView?.IntersectionObserver
  const moving = [menu, results]
  const SizeObserver = doc.defaultView?.ResizeObserver
  const resize = SizeObserver && new SizeObserver(queue)
  for (const node of [field, menu, list?.firstElementChild, results]) if (node) resize?.observe(node)
  // A notice inserted above an active field can grow again as it loads.
  const changes = new MutationObserver(fallback && resize ? records => {
    for (const { addedNodes, removedNodes } of records) {
      for (const node of removedNodes) if (node instanceof Element) resize.unobserve(node)
      for (const node of addedNodes) if (node instanceof Element && node.nextElementSibling) resize.observe(node)
    }
    queue()
  } : queue)
  const attributeFilter = ['dir', 'style', 'class', 'data-dk-mode', 'data-eu-mode', 'data-theme']
  // Without intersection events, include each column and its immediately
  // preceding sibling, even when the column has a fixed height.
  for (const start of [field, fallback ? results?.parentElement : null]) {
    for (let node = start; node; node = node.parentElement) {
      if (fallback && moving.includes(node)) break
      changes.observe(node, { attributeFilter, childList: fallback })
      if (!fallback) continue
      moving.push(node)
      resize?.observe(node)
      if (node.previousElementSibling) resize?.observe(node.previousElementSibling)
    }
  }
  if (results) changes.observe(results, { attributeFilter: ['dir', 'style', 'class'] })
  if (!resize && list) changes.observe(list, { childList: true, characterData: true, subtree: true })
  // Engines without getAnimations still report CSS completion and reversal.
  const events = ['transitionend', 'transitioncancel', 'animationend', 'animationcancel']
  let settling = false
  function finish(event: Event) {
    if (!moving.includes(event.target as HTMLElement)) return
    // WebKit can report animationend for steps() one frame before the
    // last transform reaches the measured box. Check it once after paint.
    settling = true
    queue()
  }
  if (fallback) for (const event of events) doc.addEventListener(event, finish, true)
  return {
    needsNextFrame() {
      if (settling) { settling = false; return true }
      return moving.some(node => node?.getAnimations?.().some(animation =>
        animation.playState === 'running' && animation.playbackRate !== 0 &&
        animation.effect?.getComputedTiming().endTime !== Infinity))
    },
    disconnect() {
      resize?.disconnect()
      changes.disconnect()
      if (fallback) for (const event of events) doc.removeEventListener(event, finish, true)
    },
  }
}
