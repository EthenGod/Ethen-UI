// The wash paints above the scene. Exclude only the painted lens, not the
// empty space its knob could travel through. The hole has no outer feather.
const trackSelector = '.dk-switch'
const boundarySelector = 'dialog[open],[role=dialog]'
const capsule = `url("data:image/svg+xml,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 22 16" preserveAspectRatio="none"><rect width="22" height="16" rx="8"/></svg>')}")`
const poseTransition = /^--eu-switch-(?:offset|lift|elastic-scale|strain)$/

export function mountSwitchWash(root, wash, size, owns, queue) {
  const { CSS, Element, IntersectionObserver, ResizeObserver, MutationObserver } = root.ownerDocument.defaultView
  if (!CSS?.supports('mask-composite: exclude') || !IntersectionObserver || !ResizeObserver) return
  const tracks = new Map()
  const visible = new Set()
  const hostCounts = new Map()
  const bounds = []
  let dirty = true, maskCount = 0, sizes = '', positions = ''
  let paintedBoundary = null
  let layout, intersection

  function invalidate() {
    // A keyboard dismissal can stop the light without another paint.
    // Release any cached dialog and detached lenses on invalidation.
    paintedBoundary = null
    bounds.length = 0
    dirty = true
    if (tracks.size || maskCount) queue()
  }
  function visibility(entries) {
    for (const entry of entries) {
      if (!tracks.has(entry.target)) continue
      if (entry.isIntersecting && entry.intersectionRatio >= .98) visible.add(entry.target)
      else visible.delete(entry.target)
    }
    invalidate()
  }
  const events = ['transitionrun','transitionend','transitioncancel']
  function disconnect() {
    if (!layout) return
    for (const type of events) root.removeEventListener(type, transition)
    intersection.disconnect()
    layout.disconnect()
  }

  function remove(track) {
    const entry = tracks.get(track)
    if (!entry) return
    entry.motion.disconnect()
    tracks.delete(track)
    visible.delete(track)
    intersection.unobserve(track)
    if (entry.direction) layout.unobserve(entry.direction)
    if (entry.host !== root) {
      const count = hostCounts.get(entry.host) - 1
      if (count) hostCounts.set(entry.host, count)
      else { hostCounts.delete(entry.host); layout.unobserve(entry.host) }
    }
    if (!tracks.size) disconnect()
  }
  function add(track) {
    if (!owns(track)) return
    const host = track.closest('[data-eu-glass-host],.dk-dialog') ?? root
    const lens = track.querySelector('.dk-thumb')
    const direction = track.querySelector('.eu-glass-direction')
    const existing = tracks.get(track)
    if (!lens) { remove(track); return }
    if (existing?.host === host && existing.lens === lens && existing.direction === direction) return
    remove(track)
    // These attributes change for one interacting switch. Transitions do not
    // mutate style every frame; the events below keep just that lens sampled.
    const entry = { host, lens, direction, rect: null, running: new Set(), motion: new MutationObserver(() => {
      entry.rect = null
      if (visible.has(track)) queue()
    }) }
    entry.motion.observe(track, { attributes: true, attributeFilter: ['style','data-checked','data-eu-switch-moving','data-eu-switch-dragging'] })
    if (track.parentElement) entry.motion.observe(track.parentElement, { attributes: true, attributeFilter: ['data-pressed'] })
    // Many independent themes never mount a switch. Install the geometry
    // observers and transition listeners only while a lens can use them.
    if (!tracks.size) {
      layout ??= new ResizeObserver(invalidate)
      intersection ??= new IntersectionObserver(visibility, { threshold: [.98] })
      layout.observe(root)
      for (const type of events) root.addEventListener(type, transition)
    }
    if (direction) layout.observe(direction)
    tracks.set(track, entry)
    if (host !== root) {
      const count = hostCounts.get(host) ?? 0
      if (!count) layout.observe(host)
      hostCounts.set(host, count + 1)
    }
    intersection.observe(track)
  }
  function transition(event) {
    const entry = tracks.get(event.target)
    if (!entry || !poseTransition.test(event.propertyName)) return
    if (event.type === 'transitionrun') entry.running.add(event.propertyName)
    else entry.running.delete(event.propertyName)
    entry.rect = null
    if (visible.has(event.target)) queue()
  }
  function visit(node, callback) {
    if (!(node instanceof Element)) return
    if (node.matches(trackSelector)) callback(node)
    if (node.childElementCount) node.querySelectorAll(trackSelector).forEach(callback)
  }
  visit(root, add)
  function update(records) {
    for (const record of records) {
      if (record.target instanceof Element && record.target.matches(trackSelector)) add(record.target)
      for (const node of record.addedNodes) visit(node, add)
      for (const node of record.removedNodes) visit(node, track => {
        if (!owns(track) || !track.isConnected) remove(track)
      })
    }
    invalidate()
  }

  function measure(boundary) {
    dirty = false
    paintedBoundary = boundary
    bounds.length = 0
    for (const track of visible) {
      if (track.closest(boundarySelector) !== boundary || track.closest('[inert],[hidden],[aria-hidden=true]')) continue
      const rect = track.getBoundingClientRect()
      if (!rect.width || !rect.height) continue
      const entry = tracks.get(track)
      entry.rect = null
      bounds.push({ entry, x: rect.x + rect.width / 2, y: rect.y + rect.height / 2, radius: rect.width })
    }
  }

  function paint(point, boundary) {
    if (!visible.size && !maskCount) return
    if (dirty || paintedBoundary !== boundary) measure(boundary)
    const half = size / 2
    const nearby = []
    for (const { entry, x, y, radius } of bounds) {
      if (Math.hypot(x - point.x, y - point.y) > half + radius) continue
      if (!entry.rect || entry.running.size) entry.rect = entry.lens.getBoundingClientRect()
      nearby.push(entry.rect)
      if (entry.running.size) queue()
    }
    if (nearby.length !== maskCount) {
      maskCount = nearby.length
      wash.style.maskImage = maskCount ? ['linear-gradient(#000, #000)', ...nearby.map(() => capsule)].join(', ') : ''
      wash.style.maskComposite = maskCount ? ['exclude', ...nearby.map(() => 'add')].join(', ') : ''
      wash.style.maskRepeat = maskCount ? 'no-repeat' : ''
    }
    const nextSizes = maskCount ? ['auto', ...nearby.map(box => box.width + 'px ' + box.height + 'px')].join(', ') : ''
    const nextPositions = maskCount ? ['0 0', ...nearby.map(box =>
      (half + box.left - point.x) + 'px ' + (half + box.top - point.y) + 'px')].join(', ') : ''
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
      for (const track of visible) if (target?.contains(track)) { invalidate(); break }
    },
    dispose: () => {
      disconnect()
      for (const entry of tracks.values()) entry.motion.disconnect()
    },
  }
}
