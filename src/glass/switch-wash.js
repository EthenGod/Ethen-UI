// The wash is a foreground canvas. Remove its tint only over the area a
// switch lens can occupy, using the track's layout instead of the animated knob.
const trackSelector = '.dk-switch'
const boundarySelector = 'dialog[open],[role=dialog]'
const capsule = `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg"
  viewBox="0 0 64 34" preserveAspectRatio="none"><defs><filter id="feather" x="-20%" y="-20%" width="140%" height="140%">
  <feGaussianBlur stdDeviation="1"/></filter></defs>
  <rect x="3" y="3" width="58" height="28" rx="14" filter="url(#feather)"/></svg>`)}")`

export function mountSwitchWash(root, wash, size, owns, queue) {
  const { CSS, Element, IntersectionObserver, ResizeObserver } = root.ownerDocument.defaultView
  if (!CSS?.supports('mask-composite: exclude') || !IntersectionObserver || !ResizeObserver) return
  const tracks = new Map()
  const visible = new Set()
  let bounds = [], dirty = true, maskCount = 0, sizes = '', positions = ''
  let paintedBoundary = null

  function invalidate() {
    dirty = true
    if (tracks.size || maskCount) queue()
  }
  const layout = new ResizeObserver(invalidate)
  const intersection = new IntersectionObserver(entries => {
    for (const entry of entries) {
      if (!tracks.has(entry.target)) continue
      if (entry.isIntersecting && entry.intersectionRatio >= .98) visible.add(entry.target)
      else visible.delete(entry.target)
    }
    invalidate()
  }, { threshold: [.98] })

  function remove(track) {
    const layoutHost = tracks.get(track)
    if (!layoutHost) return
    tracks.delete(track)
    visible.delete(track)
    intersection.unobserve(track)
    if (layoutHost !== root && ![...tracks.values()].includes(layoutHost)) layout.unobserve(layoutHost)
    if (!tracks.size) layout.unobserve(root)
  }
  function add(track) {
    if (!owns(track)) return
    const layoutHost = track.closest('[data-eu-glass-host],.dk-dialog') ?? root
    if (tracks.get(track) === layoutHost) return
    remove(track)
    if (!tracks.size) layout.observe(root)
    tracks.set(track, layoutHost)
    layout.observe(layoutHost)
    intersection.observe(track)
  }
  function visit(node, callback) {
    if (!(node instanceof Element)) return
    if (node.matches(trackSelector)) callback(node)
    node.querySelectorAll(trackSelector).forEach(callback)
  }
  visit(root, add)
  function update(records) {
    for (const record of records) {
      for (const node of record.addedNodes) visit(node, add)
      for (const node of record.removedNodes) visit(node, track => {
        if (!owns(track) || !track.isConnected) remove(track)
      })
    }
    if (tracks.size || bounds.length) invalidate()
  }

  function measure(boundary) {
    dirty = false
    paintedBoundary = boundary
    bounds = []
    for (const track of visible) {
      if (track.closest(boundarySelector) !== boundary || track.closest('[inert],[hidden],[aria-hidden=true]')) continue
      const rect = track.getBoundingClientRect()
      if (!rect.width || !rect.height) continue
      bounds.push({
        x: rect.x + rect.width / 2, y: rect.y + rect.height / 2,
        // Cover the 44 x 22 track, including the 1.39x lens and endpoint
        // overpull, with a short feather beyond the full swept area.
        width: rect.width * (64 / 44), height: rect.height * (34 / 22),
      })
    }
  }

  function paint(point, boundary) {
    if (dirty || paintedBoundary !== boundary) measure(boundary)
    const half = size / 2
    const nearby = bounds.filter(box => Math.hypot(box.x - point.x, box.y - point.y) <= half + Math.max(box.width, box.height) / 2)
    if (nearby.length !== maskCount) {
      maskCount = nearby.length
      wash.style.maskImage = maskCount ? ['linear-gradient(#000, #000)', ...nearby.map(() => capsule)].join(', ') : ''
      wash.style.maskComposite = maskCount ? ['exclude', ...nearby.map(() => 'add')].join(', ') : ''
      wash.style.maskRepeat = maskCount ? 'no-repeat' : ''
    }
    const nextSizes = maskCount ? ['auto', ...nearby.map(box => box.width + 'px ' + box.height + 'px')].join(', ') : ''
    const nextPositions = maskCount ? ['0 0', ...nearby.map(box =>
      (half + box.x - point.x - box.width / 2) + 'px ' + (half + box.y - point.y - box.height / 2) + 'px')].join(', ') : ''
    if (nextSizes !== sizes) {
      sizes = nextSizes
      wash.style.maskSize = sizes
    }
    if (nextPositions !== positions) {
      positions = nextPositions
      wash.style.maskPosition = positions
    }
  }

  return {
    paint,
    update,
    invalidate,
    refresh: target => {
      if ([...visible].some(track => target?.contains(track))) invalidate()
    },
    dispose: () => {
      intersection.disconnect()
      layout.disconnect()
    },
  }
}
